package httpapi

import (
	"context"
	"crypto/sha256"
	"net/http"
	"net/http/httptest"
	"net/url"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"personal-accounting/api/internal/ratelimit"
)

// verify отмечает e-mail пользователя подтверждённым (создавать приглашения
// можно только с подтверждённым адресом).
func (e authEnv) verify(t *testing.T, u accUser) {
	t.Helper()
	if _, err := e.pool.Exec(context.Background(),
		`UPDATE users SET email_verified_at = now() WHERE id = $1`, u.id); err != nil {
		t.Fatal(err)
	}
}

// verifiedOwner — новый пользователь с подтверждённым e-mail (owner своей семьи).
func (e authEnv) verifiedOwner(t *testing.T) accUser {
	t.Helper()
	u := e.newUser(t)
	e.verify(t, u)
	return u
}

// invite создаёт приглашение от u и возвращает его id и токен из ссылки.
func (e authEnv) invite(t *testing.T, u accUser) (id, token string) {
	t.Helper()
	rec := e.as(u, http.MethodPost, "/family/invites", "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("создание приглашения: %d %s", rec.Code, rec.Body)
	}
	body := decodeJSON(t, rec)
	link, err := url.Parse(body["url"].(string))
	if err != nil {
		t.Fatal(err)
	}
	// Токен — во фрагменте (#token=…), в query его нет.
	if link.RawQuery != "" {
		t.Fatalf("query в ссылке: %s", link)
	}
	fragment, err := url.ParseQuery(link.Fragment)
	if err != nil {
		t.Fatal(err)
	}
	return body["id"].(string), fragment.Get("token")
}

func (e authEnv) preview(token string) *httptest.ResponseRecorder {
	return e.send(http.MethodPost, "/api/v1/invites/preview", tokenBody(token))
}

func acceptBody(token string, confirm bool) string {
	return `{"token":` + strconv.Quote(token) + `,"confirmDataLoss":` + strconv.FormatBool(confirm) + `}`
}

func (e authEnv) accept(u accUser, token string, confirm bool) *httptest.ResponseRecorder {
	return e.as(u, http.MethodPost, "/invites/accept", acceptBody(token, confirm))
}

func registerInviteBody(email, token string) string {
	return strings.TrimSuffix(registerBody(email, testPassword), "}") + `,"inviteToken":` + strconv.Quote(token) + `}`
}

// registerByInvite регистрирует нового пользователя по приглашению.
func (e authEnv) registerByInvite(t *testing.T, token string) (accUser, map[string]any) {
	t.Helper()
	rec := e.send(http.MethodPost, "/api/v1/auth/register", registerInviteBody(uniqueEmail(), token))
	if rec.Code != http.StatusCreated {
		t.Fatalf("регистрация по приглашению: %d %s", rec.Code, rec.Body)
	}
	body := decodeJSON(t, rec)
	return accUser{
		cookie:   mustSessionCookie(t, rec),
		id:       body["user"].(map[string]any)["id"].(string),
		familyID: body["family"].(map[string]any)["id"].(string),
	}, body
}

// expectInvalidInvite — 422 с invalid_token у поля field.
func expectInvalidInvite(t *testing.T, rec *httptest.ResponseRecorder, field string) {
	t.Helper()
	body := decodeProblem(t, rec, http.StatusUnprocessableEntity, "validation_failed")
	if got := fieldErrors(t, body); !reflect.DeepEqual(got, []string{field + ":invalid_token"}) {
		t.Fatalf("ошибки полей: %v", got)
	}
}

func (e authEnv) inviteIDs(t *testing.T, u accUser) []string {
	t.Helper()
	rec := e.as(u, http.MethodGet, "/family/invites", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("список приглашений: %d %s", rec.Code, rec.Body)
	}
	items := decodeJSON(t, rec)["items"].([]any)
	out := []string{}
	for _, it := range items {
		out = append(out, it.(map[string]any)["id"].(string))
	}
	return out
}

func TestCreateFamilyInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	e.verify(t, member)

	// Неподтверждённый e-mail — 403; не владелец — 403 not_owner.
	decodeProblem(t, e.as(owner, http.MethodPost, "/family/invites", ""), http.StatusForbidden, "email_not_verified")
	decodeProblem(t, e.as(member, http.MethodPost, "/family/invites", ""), http.StatusForbidden, "not_owner")
	decodeProblem(t, e.send(http.MethodPost, "/api/v1/family/invites", ""), http.StatusUnauthorized, "unauthorized")

	e.verify(t, owner)
	rec := e.as(owner, http.MethodPost, "/family/invites", "")
	if rec.Code != http.StatusCreated {
		t.Fatalf("создание: %d %s", rec.Code, rec.Body)
	}
	body := decodeJSON(t, rec)
	if len(body) != 3 {
		t.Fatalf("поля ответа: %v", body)
	}
	link := body["url"].(string)
	const prefix = "http://localhost:5173/invite#token="
	if !strings.HasPrefix(link, prefix) {
		t.Fatalf("ссылка: %s", link)
	}
	token, _ := url.QueryUnescape(strings.TrimPrefix(link, prefix))
	if len(token) < 40 {
		t.Fatalf("короткий токен: %q", token)
	}
	expires, err := time.Parse(time.RFC3339Nano, body["expiresAt"].(string))
	if err != nil || !expires.Equal(e.clock.Now().Add(7*24*time.Hour)) {
		t.Fatalf("срок: %v (%v)", body["expiresAt"], err)
	}
	// В БД — только SHA-256 токена.
	sum := sha256.Sum256([]byte(token))
	if n := queryInt(t, e.pool, `SELECT count(*) FROM family_invites
		WHERE id = $1 AND family_id = $2 AND token_hash = $3 AND created_by = $4`,
		body["id"], owner.familyID, sum[:], owner.id); n != 1 {
		t.Fatal("приглашение не сохранено с хешем токена")
	}

	// Не больше 20 активных: 21-е — 409; после отзыва — снова можно.
	var ids []string
	for range 19 {
		id, _ := e.invite(t, owner)
		ids = append(ids, id)
	}
	decodeProblem(t, e.as(owner, http.MethodPost, "/family/invites", ""), http.StatusConflict, "too_many_invites")
	for _, id := range ids[:10] {
		if rec := e.as(owner, http.MethodDelete, "/family/invites/"+id, ""); rec.Code != http.StatusNoContent {
			t.Fatal(rec.Body)
		}
	}
	// Создано 20; ещё 10 — 30 за сутки, 31-е — 429 (активных при этом 19).
	for range 10 {
		e.invite(t, owner)
	}
	if rec := e.as(owner, http.MethodDelete, "/family/invites/"+ids[10], ""); rec.Code != http.StatusNoContent {
		t.Fatal(rec.Body)
	}
	rec = e.as(owner, http.MethodPost, "/family/invites", "")
	decodeProblem(t, rec, http.StatusTooManyRequests, "too_many_requests")
	if ra, _ := strconv.Atoi(rec.Header().Get("Retry-After")); ra <= 0 || ra > 24*3600 {
		t.Fatalf("Retry-After: %q", rec.Header().Get("Retry-After"))
	}
	// Через сутки окно освобождается.
	e.clock.Advance(24*time.Hour + time.Second)
	e.invite(t, owner)
}

func TestListFamilyInvites(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	member := e.addMember(t, owner)
	stranger := e.verifiedOwner(t)

	revoked, _ := e.invite(t, owner)
	_, usedToken := e.invite(t, owner)
	expired, _ := e.invite(t, owner)
	e.clock.Advance(time.Minute)
	active, _ := e.invite(t, owner)
	if rec := e.as(owner, http.MethodDelete, "/family/invites/"+revoked, ""); rec.Code != http.StatusNoContent {
		t.Fatal(rec.Body)
	}
	e.registerByInvite(t, usedToken)
	if _, err := e.pool.Exec(context.Background(),
		`UPDATE family_invites SET expires_at = $2 WHERE id = $1`, expired, e.clock.Now()); err != nil {
		t.Fatal(err)
	}

	rec := e.as(owner, http.MethodGet, "/family/invites", "")
	if rec.Code != http.StatusOK {
		t.Fatal(rec.Body)
	}
	if strings.Contains(rec.Body.String(), "token") || strings.Contains(rec.Body.String(), "url") {
		t.Fatalf("в списке токен: %s", rec.Body)
	}
	items := decodeJSON(t, rec)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("активные: %s", rec.Body)
	}
	it := items[0].(map[string]any)
	if it["id"] != active || len(it) != 4 || it["createdAt"] == nil || it["expiresAt"] == nil ||
		!reflect.DeepEqual(it["createdBy"], map[string]any{"id": owner.id, "name": "Иван"}) {
		t.Fatalf("приглашение: %v", it)
	}

	decodeProblem(t, e.as(member, http.MethodGet, "/family/invites", ""), http.StatusForbidden, "not_owner")
	// Другая семья видит только свои (пустой список — массив, не null).
	if got := e.inviteIDs(t, stranger); len(got) != 0 {
		t.Fatalf("чужая семья: %v", got)
	}
}

func TestRevokeFamilyInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	member := e.addMember(t, owner)
	stranger := e.verifiedOwner(t)
	id, token := e.invite(t, owner)

	decodeProblem(t, e.as(member, http.MethodDelete, "/family/invites/"+id, ""), http.StatusForbidden, "not_owner")
	// Чужая семья и несуществующее — 404, приглашение не тронуто.
	decodeProblem(t, e.as(stranger, http.MethodDelete, "/family/invites/"+id, ""), http.StatusNotFound, "not_found")
	decodeProblem(t, e.as(owner, http.MethodDelete, "/family/invites/00000000-0000-7000-8000-000000000000", ""),
		http.StatusNotFound, "not_found")
	if rec := e.preview(token); rec.Code != http.StatusOK {
		t.Fatalf("после чужого отзыва: %d %s", rec.Code, rec.Body)
	}

	// Идемпотентно: повторный отзыв — тоже 204, момент отзыва не сдвигается.
	for range 2 {
		if rec := e.as(owner, http.MethodDelete, "/family/invites/"+id, ""); rec.Code != http.StatusNoContent {
			t.Fatalf("отзыв: %d %s", rec.Code, rec.Body)
		}
		e.clock.Advance(time.Minute)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM family_invites WHERE id = $1 AND revoked_at = $2`,
		id, e.clock.Now().Add(-2*time.Minute)); n != 1 {
		t.Fatal("момент отзыва сдвинулся")
	}
	expectInvalidInvite(t, e.preview(token), "token")

	// Использованное приглашение отзыв не меняет.
	usedID, usedToken := e.invite(t, owner)
	e.registerByInvite(t, usedToken)
	if rec := e.as(owner, http.MethodDelete, "/family/invites/"+usedID, ""); rec.Code != http.StatusNoContent {
		t.Fatal(rec.Body)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM family_invites WHERE id = $1 AND revoked_at IS NULL`, usedID); n != 1 {
		t.Fatal("использованное приглашение отозвано")
	}
}

func TestPreviewInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)

	_, token := e.invite(t, owner)
	// Без входа.
	rec := e.preview(token)
	if rec.Code != http.StatusOK {
		t.Fatalf("preview: %d %s", rec.Code, rec.Body)
	}
	body := decodeJSON(t, rec)
	if body["familyName"] != "Семья" || body["invitedBy"] != "Иван" || body["expiresAt"] == nil || len(body) != 3 {
		t.Fatalf("preview: %v", body)
	}

	// Неизвестный, использованный, отозванный, истекший — один и тот же ответ.
	_, usedToken := e.invite(t, owner)
	e.registerByInvite(t, usedToken)
	revokedID, revokedToken := e.invite(t, owner)
	if rec := e.as(owner, http.MethodDelete, "/family/invites/"+revokedID, ""); rec.Code != http.StatusNoContent {
		t.Fatal(rec.Body)
	}
	_, expiredToken := e.invite(t, owner)
	e.clock.Advance(7 * 24 * time.Hour)

	var first string
	for _, tok := range []string{"unknown-token", usedToken, revokedToken, expiredToken} {
		rec := e.preview(tok)
		expectInvalidInvite(t, rec, "token")
		if first == "" {
			first = rec.Body.String()
		} else if rec.Body.String() != first {
			t.Fatalf("ответы различаются:\n%s\n%s", first, rec.Body)
		}
	}
	// Пустой токен отклоняет контракт.
	decodeProblem(t, e.send(http.MethodPost, "/api/v1/invites/preview", tokenBody("")), http.StatusUnprocessableEntity, "validation_failed")
	// GET больше не обслуживается: токен в адресе попал бы в логи прокси.
	decodeProblem(t, e.send(http.MethodGet, "/api/v1/invites/preview?token="+url.QueryEscape(token), ""), http.StatusMethodNotAllowed, "method_not_allowed")
}

func TestInviteTokenRateLimitByIP(t *testing.T) {
	e := newAuthEnv(t, Options{Limits: Limits{InviteTokenPerIP: ratelimit.Rule{Limit: 2, Window: time.Hour}}})
	u := e.newUser(t)
	for range 2 {
		expectInvalidInvite(t, e.preview("x"), "token")
	}
	decodeProblem(t, e.preview("x"), http.StatusTooManyRequests, "too_many_requests")
	// Лимит общий с принятием.
	decodeProblem(t, e.accept(u, "x", false), http.StatusTooManyRequests, "too_many_requests")
}

func TestInviteAcceptRateLimitPerUser(t *testing.T) {
	e := newAuthEnv(t, Options{Limits: Limits{InviteAcceptPerUser: ratelimit.Rule{Limit: 2, Window: time.Hour}}})
	u := e.newUser(t)
	for range 2 {
		expectInvalidInvite(t, e.accept(u, "x", false), "token")
	}
	decodeProblem(t, e.accept(u, "x", false), http.StatusTooManyRequests, "too_many_requests")
	// Другой пользователь с того же IP — не ограничен.
	expectInvalidInvite(t, e.accept(e.newUser(t), "x", false), "token")
}

func TestRegisterByInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	inviteID, token := e.invite(t, owner)
	families := queryInt(t, e.pool, `SELECT count(*) FROM families`)

	// Неверный токен — 422 у inviteToken, пользователь не создан.
	email := uniqueEmail()
	expectInvalidInvite(t, e.send(http.MethodPost, "/api/v1/auth/register", registerInviteBody(email, "bad")), "inviteToken")
	if n := queryInt(t, e.pool, `SELECT count(*) FROM users WHERE email = $1`, email); n != 0 {
		t.Fatal("пользователь создан по неверному приглашению")
	}

	u, body := e.registerByInvite(t, token)
	fam := body["family"].(map[string]any)
	if fam["id"] != owner.familyID || fam["role"] != "member" || fam["memberCount"] != float64(2) {
		t.Fatalf("семья: %v", fam)
	}
	if got := e.members(t, owner); !reflect.DeepEqual(got, []string{owner.id + ":owner", u.id + ":member"}) {
		t.Fatalf("участники: %v", got)
	}
	// Своей семьи (и категорий для неё) не создано.
	if n := queryInt(t, e.pool, `SELECT count(*) FROM families`); n != families {
		t.Fatalf("семей стало %d, было %d", n, families)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM family_invites
		WHERE id = $1 AND used_by = $2 AND used_at IS NOT NULL`, inviteID, u.id); n != 1 {
		t.Fatal("приглашение не отмечено использованным")
	}
	a := e.memberAudit(t, owner.familyID, u.id)
	if len(a) != 1 || a[0].actor != u.id || a[0].action != "create" || a[0].before != nil ||
		!reflect.DeepEqual(a[0].after, map[string]any{"userId": u.id, "role": "member", "inviteId": inviteID}) {
		t.Fatalf("журнал: %+v", a)
	}
	// Остальное — как при обычной регистрации: письмо подтверждения ушло.
	if msgs := e.mailsTo(t, decodeJSON(t, e.me(u.cookie))["user"].(map[string]any)["email"].(string)); len(msgs) != 1 {
		t.Fatalf("писем подтверждения: %d", len(msgs))
	}

	// Повторно тем же токеном — 422.
	expectInvalidInvite(t, e.send(http.MethodPost, "/api/v1/auth/register", registerInviteBody(uniqueEmail(), token)), "inviteToken")
}

func TestAcceptInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	other := e.verifiedOwner(t) // посторонняя семья с данными: её не должно задеть
	otherAcc := e.createAccount(t, other, accountBody("Чужой", "shared", 100))["id"].(string)
	e.createTxID(t, other, expenseReq(otherAcc, e.catID(t, other.familyID, "expense", "Продукты"), 10, "2026-06-01"))
	countOther := func() string {
		var s string
		if err := e.pool.QueryRow(context.Background(), `SELECT
			(SELECT count(*) FROM accounts WHERE family_id = $1) || '/' ||
			(SELECT count(*) FROM transactions WHERE family_id = $1) || '/' ||
			(SELECT count(*) FROM categories WHERE family_id = $1) || '/' ||
			(SELECT count(*) FROM audit_log WHERE family_id = $1)`, other.familyID).Scan(&s); err != nil {
			t.Fatal(err)
		}
		return s
	}
	otherBefore := countOther()

	// Без входа — 401; неверный токен — 422.
	decodeProblem(t, e.send(http.MethodPost, "/api/v1/invites/accept", acceptBody("x", false)), http.StatusUnauthorized, "unauthorized")
	expectInvalidInvite(t, e.accept(owner, "x", false), "token")

	// Пустая семья (только категории по умолчанию) — без подтверждения.
	empty := e.newUser(t)
	_, token := e.invite(t, owner)
	rec := e.accept(empty, token, false)
	if rec.Code != http.StatusOK {
		t.Fatalf("принятие: %d %s", rec.Code, rec.Body)
	}
	fam := decodeJSON(t, rec)["family"].(map[string]any)
	if fam["id"] != owner.familyID || fam["role"] != "member" {
		t.Fatalf("семья: %v", fam)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM families WHERE id = $1`, empty.familyID); n != 0 {
		t.Fatal("прежняя пустая семья не удалена")
	}

	// Уже участник — 409, приглашение не тратится.
	_, token2 := e.invite(t, owner)
	decodeProblem(t, e.accept(empty, token2, false), http.StatusConflict, "already_member")
	decodeProblem(t, e.accept(owner, token2, true), http.StatusConflict, "already_member")

	// Не единственный участник своей семьи — 409 (даже с подтверждением).
	owner3 := e.newUser(t)
	m3 := e.addMember(t, owner3)
	decodeProblem(t, e.accept(m3, token2, true), http.StatusConflict, "not_sole_member")
	decodeProblem(t, e.accept(owner3, token2, true), http.StatusConflict, "not_sole_member")

	// Семья с данными: без подтверждения — 409, с ним — удаляется целиком.
	rich := e.verifiedOwner(t)
	food := e.catID(t, rich.familyID, "expense", "Продукты")
	acc := e.createAccount(t, rich, accountBody("Кошелёк", "private", 500))["id"].(string)
	e.createTxID(t, rich, expenseReq(acc, food, 70, "2026-06-01"))
	e.invite(t, rich) // приглашения старой семьи уходят вместе с ней
	decodeProblem(t, e.accept(rich, token2, false), http.StatusConflict, "family_has_data")
	if rec := e.preview(token2); rec.Code != http.StatusOK {
		t.Fatal("приглашение потрачено отказом")
	}
	rec = e.accept(rich, token2, true)
	if rec.Code != http.StatusOK {
		t.Fatalf("принятие с подтверждением: %d %s", rec.Code, rec.Body)
	}
	for _, table := range []string{"families WHERE id", "family_members WHERE family_id", "accounts WHERE family_id",
		"transactions WHERE family_id", "categories WHERE family_id", "audit_log WHERE family_id", "family_invites WHERE family_id"} {
		if n := queryInt(t, e.pool, `SELECT count(*) FROM `+table+` = $1`, rich.familyID); n != 0 {
			t.Fatalf("после удаления семьи осталось в %s: %d", table, n)
		}
	}
	// В новой семье — счета этой семьи, своих данных нет.
	if got := e.listAccounts(t, rich); len(got) != 0 {
		t.Fatalf("счета: %v", got)
	}
	if got := e.members(t, owner); len(got) != 3 {
		t.Fatalf("участники: %v", got)
	}
	if otherBefore != countOther() {
		t.Fatalf("посторонняя семья изменилась: %s → %s", otherBefore, countOther())
	}
}

// Приглашение используется ровно один раз — и при одновременном принятии,
// и при одновременной регистрации.
func TestInviteSingleUseRace(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)

	_, token := e.invite(t, owner)
	users := []accUser{e.newUser(t), e.newUser(t), e.newUser(t), e.newUser(t)}
	codes := make([]int, len(users))
	var wg sync.WaitGroup
	for i, u := range users {
		wg.Go(func() { codes[i] = e.accept(u, token, false).Code })
	}
	wg.Wait()

	_, token2 := e.invite(t, owner)
	regCodes := make([]int, 4)
	for i := range regCodes {
		wg.Go(func() {
			regCodes[i] = e.send(http.MethodPost, "/api/v1/auth/register", registerInviteBody(uniqueEmail(), token2)).Code
		})
	}
	wg.Wait()

	for name, cs := range map[string][]int{"принятие": codes, "регистрация": regCodes} {
		ok := 0
		for _, c := range cs {
			switch c {
			case http.StatusOK, http.StatusCreated:
				ok++
			case http.StatusUnprocessableEntity:
			default:
				t.Fatalf("%s: статус %d", name, c)
			}
		}
		if ok != 1 {
			t.Fatalf("%s: успешных %d (%v)", name, ok, cs)
		}
	}
	if got := e.members(t, owner); len(got) != 3 {
		t.Fatalf("участники: %v", got)
	}
}

// Встречные принятия: A принимает приглашение в семью B, B — в семью A.
// Блокировки берутся по возрастанию id — взаимной блокировки нет, один
// из запросов успешен, второй — 422 (его семья удалена вместе с приглашением)
// или 409.
func TestCrossAcceptNoDeadlock(t *testing.T) {
	e := newAuthEnv(t, Options{})
	for range 5 {
		a, b := e.verifiedOwner(t), e.verifiedOwner(t)
		_, ta := e.invite(t, a)
		_, tb := e.invite(t, b)
		var ca, cb int
		var wg sync.WaitGroup
		wg.Go(func() { ca = e.accept(a, tb, false).Code })
		wg.Go(func() { cb = e.accept(b, ta, false).Code })
		wg.Wait()
		if (ca == http.StatusOK) == (cb == http.StatusOK) {
			t.Fatalf("встречные принятия: %d и %d", ca, cb)
		}
	}
}

// При уходе, исключении и понижении создателя его активные приглашения
// отзываются; приглашения остальных владельцев не трогаются.
func TestInvitesRevokedWhenCreatorLeavesOrDemoted(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	_, keep := e.invite(t, owner)

	for _, how := range []string{"leave", "remove", "demote"} {
		second := e.addOwner(t, owner)
		e.verify(t, second)
		_, token := e.invite(t, second)
		var rec *httptest.ResponseRecorder
		switch how {
		case "leave":
			rec = e.as(second, http.MethodPost, "/family/leave", "")
		case "remove":
			rec = e.as(owner, http.MethodDelete, "/family/members/"+second.id, "")
		case "demote":
			rec = e.as(owner, http.MethodPut, "/family/members/"+second.id+"/role", roleBody("member"))
		}
		if rec.Code >= 300 {
			t.Fatalf("%s: %d %s", how, rec.Code, rec.Body)
		}
		expectInvalidInvite(t, e.preview(token), "token")
		if how == "demote" {
			// Повышение обратно приглашение не возвращает.
			if rec := e.as(owner, http.MethodPut, "/family/members/"+second.id+"/role", roleBody("owner")); rec.Code != http.StatusOK {
				t.Fatal(rec.Body)
			}
			expectInvalidInvite(t, e.preview(token), "token")
		}
	}
	if rec := e.preview(keep); rec.Code != http.StatusOK {
		t.Fatalf("приглашение оставшегося владельца: %d %s", rec.Code, rec.Body)
	}
}

// Вернувшийся по приглашению в прежнюю семью снова видит свои архивные
// личные счета, переводы «личный ↔ общий» снова редактируемы. Личные счета
// в других прежних семьях при принятии не трогаются.
func TestReturnToSameFamilyByInvite(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	member := e.addMember(t, owner)
	shared := e.createAccount(t, owner, accountBody("Общий", "shared", 1000))["id"].(string)
	private := e.createAccount(t, member, accountBody("Личный", "private", 500))["id"].(string)
	transfer := e.createTxID(t, member, transferReq(private, shared, 100, "2026-06-01"))

	if rec := e.as(member, http.MethodPost, "/family/leave", ""); rec.Code != http.StatusOK {
		t.Fatal(rec.Body)
	}
	_, token := e.invite(t, owner)
	if rec := e.accept(member, token, false); rec.Code != http.StatusOK {
		t.Fatalf("возврат: %d %s", rec.Code, rec.Body)
	}

	var found map[string]any
	for _, a := range e.listAccounts(t, member) {
		if a["id"] == private {
			found = a
		}
	}
	if found == nil || found["archivedAt"] == nil {
		t.Fatalf("личный счёт после возврата: %v", found)
	}
	got := decodeJSON(t, e.as(member, http.MethodGet, "/transactions/"+transfer, ""))
	if got["editable"] != true || got["counterparty"] != nil {
		t.Fatalf("перевод после возврата: %v", got)
	}

	// Ушедший из семьи A принимает приглашение в семью C: счёт в A остаётся.
	stranger := e.verifiedOwner(t)
	if rec := e.as(member, http.MethodPost, "/family/leave", ""); rec.Code != http.StatusOK {
		t.Fatal(rec.Body)
	}
	_, tokenC := e.invite(t, stranger)
	if rec := e.accept(member, tokenC, false); rec.Code != http.StatusOK {
		t.Fatalf("принятие в чужую семью: %d %s", rec.Code, rec.Body)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM accounts WHERE id = $1 AND family_id = $2`, private, owner.familyID); n != 1 {
		t.Fatal("личный счёт в прежней семье удалён")
	}
}

// Запись в семью, которую удаляют, пока запрос ждёт (принятие приглашения
// с confirmDataLoss держит строку families FOR UPDATE и удаляет её): проверка
// внешнего ключа после удаления не проходит — 404, а не 500. Гонка
// воспроизводится напрямую: тест держит FOR UPDATE, дожидается, пока вставка
// повиснет на блокировке, удаляет семью и коммитит.
func TestWriteIntoDeletedFamily(t *testing.T) {
	for _, table := range []string{"accounts", "transactions"} {
		t.Run(table, func(t *testing.T) {
			e := newAuthEnv(t, Options{})
			u := e.newUser(t)
			acc := e.createAccount(t, u, accountBody("Кошелёк", "shared", 0))["id"].(string)
			food := e.catID(t, u.familyID, "expense", "Продукты")

			ctx := context.Background()
			tx, err := e.pool.Begin(ctx)
			if err != nil {
				t.Fatal(err)
			}
			defer tx.Rollback(ctx)
			if _, err := tx.Exec(ctx, `SELECT 1 FROM families WHERE id = $1 FOR UPDATE`, u.familyID); err != nil {
				t.Fatal(err)
			}

			done := make(chan *httptest.ResponseRecorder, 1)
			go func() {
				if table == "accounts" {
					done <- e.as(u, http.MethodPost, "/accounts", accountBody("Новый", "shared", 0))
				} else {
					done <- e.as(u, http.MethodPost, "/transactions", expenseReq(acc, food, 10, "2026-06-01").json())
				}
			}()
			// Ждём, пока запрос повиснет на блокировке строки семьи: вставка
			// счёта — на внешнем ключе, запись операции — раньше, на явной
			// блокировке семьи до счетов (LockFamilyKeyShare).
			waiting := "%INSERT INTO accounts%"
			if table == "transactions" {
				waiting = "%FROM families WHERE id = $1 FOR KEY SHARE%"
			}
			deadline := time.Now().Add(10 * time.Second)
			for queryInt(t, e.pool, `SELECT count(*) FROM pg_stat_activity
				WHERE wait_event_type = 'Lock' AND query LIKE $1`, waiting) == 0 {
				if time.Now().After(deadline) {
					t.Fatal("вставка не дошла до блокировки")
				}
				time.Sleep(10 * time.Millisecond)
			}
			if _, err := tx.Exec(ctx, `DELETE FROM families WHERE id = $1`, u.familyID); err != nil {
				t.Fatal(err)
			}
			if err := tx.Commit(ctx); err != nil {
				t.Fatal(err)
			}
			decodeProblem(t, <-done, http.StatusNotFound, "not_found")
		})
	}
}

// Семья приглашения удалена (её единственный участник удалил аккаунт или
// принял другое приглашение): приглашение уходит с ней каскадом, принятие
// и регистрация — 422 invalid_token, а не 500 на внешнем ключе. Гонку
// «проверка прошла → семью удалили, пока ждали блокировку» закрывает
// погашение под LockFamilyMembers: UPDATE … RETURNING не находит строку.
func TestInviteOfDeletedFamily(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.verifiedOwner(t)
	_, token := e.invite(t, owner)
	if _, err := e.pool.Exec(context.Background(), `DELETE FROM families WHERE id = $1`, owner.familyID); err != nil {
		t.Fatal(err)
	}
	u := e.newUser(t)
	expectInvalidInvite(t, e.accept(u, token, true), "token")
	expectInvalidInvite(t, e.preview(token), "token")
	email := uniqueEmail()
	expectInvalidInvite(t, e.send(http.MethodPost, "/api/v1/auth/register", registerInviteBody(email, token)), "inviteToken")
	if n := queryInt(t, e.pool, `SELECT count(*) FROM users WHERE email = $1`, email); n != 0 {
		t.Fatal("пользователь создан")
	}
	// Принимавший остался в своей семье.
	if n := queryInt(t, e.pool, `SELECT count(*) FROM families WHERE id = $1`, u.familyID); n != 1 {
		t.Fatal("семья принимавшего удалена")
	}
}
