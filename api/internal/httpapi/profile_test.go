package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"personal-accounting/api/internal/auth"
	"personal-accounting/api/internal/ratelimit"
)

func emailChangeBody(email, password string) string {
	return `{"email":` + strconv.Quote(email) + `,"password":` + strconv.Quote(password) + `}`
}

func passwordChangeBody(current, next string) string {
	return `{"currentPassword":` + strconv.Quote(current) + `,"newPassword":` + strconv.Quote(next) + `}`
}

func passwordBody(password string) string { return `{"password":` + strconv.Quote(password) + `}` }

func (e authEnv) confirmEmailChange(token string, opts ...reqOption) *httptest.ResponseRecorder {
	return e.send(http.MethodPost, "/api/v1/auth/confirm-email", tokenBody(token), opts...)
}

func (e authEnv) login(email, password string) *httptest.ResponseRecorder {
	return e.send(http.MethodPost, "/api/v1/auth/login", loginBody(email, password))
}

// meUser — поле user из GET /me.
func (e authEnv) meUser(t *testing.T, cookie *http.Cookie) map[string]any {
	t.Helper()
	rec := e.me(cookie)
	if rec.Code != http.StatusOK {
		t.Fatalf("/me: %d %s", rec.Code, rec.Body)
	}
	return decodeJSON(t, rec)["user"].(map[string]any)
}

func TestUpdateMe(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)

	rec := e.as(u, http.MethodPatch, "/me", `{"name":"  Пётр  ","timezone":"Asia/Yekaterinburg"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("PATCH /me: %d %s", rec.Code, rec.Body)
	}
	got := decodeJSON(t, rec)["user"].(map[string]any)
	if got["name"] != "Пётр" || got["timezone"] != "Asia/Yekaterinburg" {
		t.Fatalf("ответ: %v", got)
	}

	// Только одно поле — другое не меняется; пустое тело — ничего не меняет.
	if rec := e.as(u, http.MethodPatch, "/me", `{"timezone":"Europe/Moscow"}`); rec.Code != http.StatusOK {
		t.Fatalf("только пояс: %d %s", rec.Code, rec.Body)
	}
	if rec := e.as(u, http.MethodPatch, "/me", `{}`); rec.Code != http.StatusOK {
		t.Fatalf("пустое тело: %d %s", rec.Code, rec.Body)
	}
	got = e.meUser(t, u.cookie)
	if got["name"] != "Пётр" || got["timezone"] != "Europe/Moscow" {
		t.Fatalf("после правки: %v", got)
	}

	wantFieldErr(t, e.as(u, http.MethodPatch, "/me", `{"name":"   ","timezone":"Mars/Olympus"}`),
		"name:required", "timezone:invalid_value")
	wantFieldErr(t, e.as(u, http.MethodPatch, "/me", `{"name":"a\u0007b","timezone":"Local"}`),
		"name:invalid_format", "timezone:invalid_value")
	wantFieldErr(t, e.as(u, http.MethodPatch, "/me", `{"email":"x@example.com"}`), "email:unknown_field")
	if got := e.meUser(t, u.cookie); got["name"] != "Пётр" {
		t.Fatalf("ошибочный запрос изменил профиль: %v", got)
	}

	// Без входа — 401.
	decodeProblem(t, e.send(http.MethodPatch, "/api/v1/me", `{"name":"X"}`), http.StatusUnauthorized, "unauthorized")
}

func TestEmailChangeFlow(t *testing.T) {
	e := newAuthEnv(t, Options{AppBaseURL: "https://app.example.com"})
	oldEmail, newEmail := uniqueEmail(), uniqueEmail()
	cookie, _ := e.register(t, oldEmail)
	_, verifyToken := e.lastLink(t, oldEmail) // письмо подтверждения при регистрации
	// Прежний адрес подтверждён — в уведомлении на него будет новый адрес
	// (на неподтверждённый — нет, см. TestLettersWithoutUserText).
	if rec := e.verifyEmail(verifyToken); rec.Code != http.StatusNoContent {
		t.Fatalf("подтверждение: %d %s", rec.Code, rec.Body)
	}

	// Адрес — в любом регистре, хранится в нижнем.
	rec := e.send(http.MethodPost, "/api/v1/me/email", emailChangeBody(strings.ToUpper(newEmail), testPassword), withCookie(cookie))
	if rec.Code != http.StatusAccepted {
		t.Fatalf("запрос смены: %d %s", rec.Code, rec.Body)
	}

	// Письмо со ссылкой — на новый адрес, уведомление с новым адресом — на старый.
	page, token := e.lastLink(t, newEmail)
	if page != "https://app.example.com/confirm-email" {
		t.Fatalf("ссылка ведёт на %s", page)
	}
	old := e.mailsTo(t, oldEmail)
	notice := old[len(old)-1]
	if !strings.Contains(notice.Text, newEmail) || strings.Contains(notice.Text, token) {
		t.Fatalf("уведомление на старый адрес: %s", notice.Text)
	}

	// До подтверждения адрес прежний.
	if got := e.meUser(t, cookie); got["email"] != oldEmail {
		t.Fatalf("адрес до подтверждения: %v", got["email"])
	}

	// Подтверждение — без сессии (ссылку открыли в другом браузере).
	if rec := e.confirmEmailChange(token); rec.Code != http.StatusNoContent {
		t.Fatalf("подтверждение: %d %s", rec.Code, rec.Body)
	} else if rec.Body.Len() != 0 || sessionCookie(rec) != nil {
		t.Fatalf("подтверждение не должно ничего выдавать: %s %q", rec.Body, rec.Header().Values("Set-Cookie"))
	}
	got := e.meUser(t, cookie)
	if got["email"] != newEmail || got["emailVerified"] != true {
		t.Fatalf("после подтверждения: %v", got)
	}

	// Вход — по новому адресу, по старому — нет.
	if rec := e.login(newEmail, testPassword); rec.Code != http.StatusOK {
		t.Fatalf("вход по новому адресу: %d %s", rec.Code, rec.Body)
	}
	decodeProblem(t, e.login(oldEmail, testPassword), http.StatusUnauthorized, "invalid_credentials")

	// Повторно токен не работает, прежние токены пользователя погашены.
	expectInvalidToken(t, e.confirmEmailChange(token))
	expectInvalidToken(t, e.verifyEmail(verifyToken))
	if n := queryInt(t, e.pool, `SELECT count(*) FROM email_tokens t JOIN users u ON u.id = t.user_id WHERE u.email = $1`, newEmail); n != 0 {
		t.Fatalf("после смены осталось токенов: %d", n)
	}
	// Токен смены — не токен подтверждения и не сброса пароля (и наоборот).
	expectInvalidToken(t, e.confirmEmailChange("garbage"))
}

func TestEmailChangeTokenRules(t *testing.T) {
	e := newAuthEnv(t, Options{})
	email := uniqueEmail()
	cookie, _ := e.register(t, email)
	_, verifyToken := e.lastLink(t, email)
	// Токен подтверждения регистрации не подходит для смены адреса.
	expectInvalidToken(t, e.confirmEmailChange(verifyToken))

	first, second := uniqueEmail(), uniqueEmail()
	for _, to := range []string{first, second} {
		if rec := e.send(http.MethodPost, "/api/v1/me/email", emailChangeBody(to, testPassword), withCookie(cookie)); rec.Code != http.StatusAccepted {
			t.Fatalf("запрос смены на %s: %d %s", to, rec.Code, rec.Body)
		}
	}
	_, firstToken := e.lastLink(t, first)
	_, secondToken := e.lastLink(t, second)
	// Новый запрос гасит прежний.
	expectInvalidToken(t, e.confirmEmailChange(firstToken))
	// Токен смены не подтверждает регистрацию.
	expectInvalidToken(t, e.verifyEmail(secondToken))
	// Пока не истёк, подтверждение регистрации по-прежнему действует.
	if rec := e.verifyEmail(verifyToken); rec.Code != http.StatusNoContent {
		t.Fatalf("подтверждение регистрации: %d %s", rec.Code, rec.Body)
	}

	// Срок — 24 часа.
	e.clock.Advance(changeEmailTokenTTL + time.Second)
	expectInvalidToken(t, e.confirmEmailChange(secondToken))
	if got := e.meUser(t, cookie); got["email"] != email {
		t.Fatalf("адрес сменился по просроченному токену: %v", got["email"])
	}
}

// Смену e-mail начал злоумышленник с сессией и паролем; владелец по совету
// из уведомления меняет или сбрасывает пароль — ссылка смены гаснет.
func TestPasswordChangeCancelsEmailChange(t *testing.T) {
	e := newAuthEnv(t, Options{})
	start := func() (email string, cookie *http.Cookie, token string) {
		t.Helper()
		email = uniqueEmail()
		cookie, _ = e.register(t, email)
		attacker := uniqueEmail()
		if rec := e.send(http.MethodPost, "/api/v1/me/email", emailChangeBody(attacker, testPassword), withCookie(cookie)); rec.Code != http.StatusAccepted {
			t.Fatalf("запрос смены: %d %s", rec.Code, rec.Body)
		}
		_, token = e.lastLink(t, attacker)
		return email, cookie, token
	}

	t.Run("смена пароля", func(t *testing.T) {
		email, cookie, token := start()
		if rec := e.send(http.MethodPost, "/api/v1/me/password", passwordChangeBody(testPassword, "new password 1"), withCookie(cookie)); rec.Code != http.StatusNoContent {
			t.Fatalf("смена пароля: %d %s", rec.Code, rec.Body)
		}
		expectInvalidToken(t, e.confirmEmailChange(token))
		if got := e.meUser(t, cookie); got["email"] != email {
			t.Fatalf("адрес: %v", got["email"])
		}
	})

	t.Run("сброс пароля", func(t *testing.T) {
		email, _, token := start()
		if rec := e.requestReset(email); rec.Code != http.StatusAccepted {
			t.Fatalf("запрос сброса: %d", rec.Code)
		}
		_, resetToken := e.lastLink(t, email)
		if rec := e.confirmReset(resetToken, "new password 1"); rec.Code != http.StatusOK {
			t.Fatalf("сброс: %d %s", rec.Code, rec.Body)
		}
		expectInvalidToken(t, e.confirmEmailChange(token))
		if n := queryInt(t, e.pool, `SELECT count(*) FROM users WHERE email = $1`, email); n != 1 {
			t.Fatal("адрес сменился")
		}
	})
}

// Гонка №54: запрос смены e-mail по украденной сессии прошёл проверку
// сессии и пароля, а владелец в этот момент сменил пароль (остальные
// сессии и токены смены удалены). Токен после этого выдан быть не должен.
//
// Смену пароля здесь изображает транзакция теста теми же запросами, что
// ChangePassword: она держит блокировку строки пользователя, пока запрос
// смены e-mail не встанет её ждать, — так порядок «проверка сессии → смена
// пароля → выдача токена» получается детерминированно, без sleep.
func TestEmailChangeRacesPasswordChange(t *testing.T) {
	e := newAuthEnv(t, Options{})
	ctx := context.Background()
	u := e.newUser(t)
	email := e.meUser(t, u.cookie)["email"].(string)
	attacker := e.login(email, testPassword) // вторая сессия — «украденная»
	if attacker.Code != http.StatusOK {
		t.Fatalf("вход: %d %s", attacker.Code, attacker.Body)
	}
	attackerCookie := mustSessionCookie(t, attacker)

	tx, err := e.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT id FROM users WHERE id = $1 FOR UPDATE`, u.id); err != nil {
		t.Fatal(err)
	}

	target := uniqueEmail()
	done := make(chan *httptest.ResponseRecorder, 1)
	go func() {
		done <- e.send(http.MethodPost, "/api/v1/me/email", emailChangeBody(target, testPassword), withCookie(attackerCookie))
	}()

	// Ждём, пока запрос встанет в очередь за блокировкой строки пользователя:
	// сессию и пароль он к этому моменту уже проверил.
	deadline := time.Now().Add(5 * time.Second)
	for queryInt(t, e.pool, `SELECT count(*) FROM pg_stat_activity
		WHERE datname = current_database() AND wait_event_type = 'Lock'
		  AND query LIKE '%FROM users%FOR UPDATE%'`) == 0 {
		select {
		case rec := <-done:
			t.Fatalf("запрос не ждал блокировку: %d %s", rec.Code, rec.Body)
		default:
		}
		if time.Now().After(deadline) {
			t.Fatal("запрос смены e-mail не дошёл до блокировки")
		}
		time.Sleep(5 * time.Millisecond)
	}

	// «Смена пароля» владельцем: остальные сессии и ожидающая смена e-mail удаляются.
	if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2`,
		u.id, auth.HashToken(u.cookie.Value)); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec(ctx, `DELETE FROM email_tokens WHERE user_id = $1 AND purpose = 'change_email'`, u.id); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(ctx); err != nil {
		t.Fatal(err)
	}

	rec := <-done
	decodeProblem(t, rec, http.StatusUnauthorized, "unauthorized")
	if n := queryInt(t, e.pool, `SELECT count(*) FROM email_tokens WHERE user_id = $1 AND purpose = 'change_email'`, u.id); n != 0 {
		t.Fatalf("токен смены e-mail выдан после смены пароля: %d", n)
	}
	if n := len(e.mailsTo(t, target)); n != 0 {
		t.Fatalf("письмо на адрес злоумышленника: %d", n)
	}
}

func TestEmailChangeErrors(t *testing.T) {
	e := newAuthEnv(t, Options{})
	email := uniqueEmail()
	cookie, _ := e.register(t, email)
	taken := uniqueEmail()
	e.register(t, taken)
	req := func(to, password string) *httptest.ResponseRecorder {
		return e.send(http.MethodPost, "/api/v1/me/email", emailChangeBody(to, password), withCookie(cookie))
	}

	wantFieldErr(t, req(uniqueEmail(), "wrong password"), "password:invalid_password")
	wantFieldErr(t, req(strings.ToUpper(email), testPassword), "email:same_email")
	wantFieldErr(t, req(taken, testPassword), "email:email_taken")
	wantFieldErr(t, req("not-an-email", testPassword), "email:invalid_format")
	if n := len(e.mailsTo(t, email)); n != 1 { // только письмо регистрации
		t.Fatalf("писем на старый адрес: %d", n)
	}

	// Адрес заняли, пока письмо шло: при подтверждении — email_taken,
	// адрес не меняется.
	later := uniqueEmail()
	if rec := req(later, testPassword); rec.Code != http.StatusAccepted {
		t.Fatalf("запрос смены: %d %s", rec.Code, rec.Body)
	}
	_, token := e.lastLink(t, later)
	e.register(t, later)
	wantFieldErr(t, e.confirmEmailChange(token), "token:email_taken")
	if got := e.meUser(t, cookie); got["email"] != email {
		t.Fatalf("адрес: %v", got["email"])
	}
}

func TestProfileRateLimits(t *testing.T) {
	e := newAuthEnv(t, Options{Limits: Limits{EmailTokenPerIP: ratelimit.Rule{Limit: 2, Window: time.Minute}}})

	t.Run("письма смены e-mail — 3 в час", func(t *testing.T) {
		u := e.newUser(t)
		for i := range 3 {
			if rec := e.as(u, http.MethodPost, "/me/email", emailChangeBody(uniqueEmail(), testPassword)); rec.Code != http.StatusAccepted {
				t.Fatalf("запрос %d: %d %s", i+1, rec.Code, rec.Body)
			}
		}
		rec := e.as(u, http.MethodPost, "/me/email", emailChangeBody(uniqueEmail(), testPassword))
		decodeProblem(t, rec, http.StatusTooManyRequests, "too_many_requests")
		if rec.Header().Get("Retry-After") == "" {
			t.Fatal("нет Retry-After")
		}
		// Лимит — на пользователя: другой пользователь не затронут.
		other := e.newUser(t)
		if rec := e.as(other, http.MethodPost, "/me/email", emailChangeBody(uniqueEmail(), testPassword)); rec.Code != http.StatusAccepted {
			t.Fatalf("другой пользователь: %d %s", rec.Code, rec.Body)
		}
		e.clock.Advance(time.Hour)
		if rec := e.as(u, http.MethodPost, "/me/email", emailChangeBody(uniqueEmail(), testPassword)); rec.Code != http.StatusAccepted {
			t.Fatalf("через час: %d %s", rec.Code, rec.Body)
		}
	})

	t.Run("неверный пароль — 5 за 15 минут на все операции", func(t *testing.T) {
		u := e.newUser(t)
		// Успешная проверка сбрасывает счёт.
		for range 4 {
			wantFieldErr(t, e.as(u, http.MethodPost, "/me/password", passwordChangeBody("wrong", "new password 1")), "currentPassword:invalid_password")
		}
		if rec := e.as(u, http.MethodPost, "/me/password", passwordChangeBody(testPassword, testPassword)); rec.Code != http.StatusNoContent {
			t.Fatalf("верный пароль: %d %s", rec.Code, rec.Body)
		}
		wantFieldErr(t, e.as(u, http.MethodPost, "/me/password", passwordChangeBody("wrong", "new password 1")), "currentPassword:invalid_password")
		wantFieldErr(t, e.as(u, http.MethodPost, "/me/email", emailChangeBody(uniqueEmail(), "wrong")), "password:invalid_password")
		for range 3 {
			wantFieldErr(t, e.send(http.MethodDelete, "/api/v1/me", passwordBody("wrong"), withCookie(u.cookie)), "password:invalid_password")
		}
		// Шестая попытка — 429, даже с верным паролем.
		decodeProblem(t, e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(u.cookie)),
			http.StatusTooManyRequests, "too_many_requests")
		// Другой пользователь не затронут.
		other := e.newUser(t)
		wantFieldErr(t, e.as(other, http.MethodPost, "/me/password", passwordChangeBody("wrong", "new password 1")), "currentPassword:invalid_password")

		e.clock.Advance(15*time.Minute + time.Second)
		if rec := e.as(u, http.MethodPost, "/me/password", passwordChangeBody(testPassword, testPassword)); rec.Code != http.StatusNoContent {
			t.Fatalf("через 15 минут: %d %s", rec.Code, rec.Body)
		}
	})

	t.Run("подтверждение смены e-mail — по IP", func(t *testing.T) {
		ip := withRemote("198.51.100.7:1234")
		for range 2 {
			expectInvalidToken(t, e.confirmEmailChange("garbage", ip))
		}
		decodeProblem(t, e.confirmEmailChange("garbage", ip), http.StatusTooManyRequests, "too_many_requests")
		expectInvalidToken(t, e.confirmEmailChange("garbage", withRemote("198.51.100.8:1234")))
	})
}

// Проверка пароля в профиле — в общем лимите по IP с регистрацией и входом:
// верный пароль сбрасывает лимит по пользователю, а по IP — нет.
func TestProfilePasswordChecksLimitedByIP(t *testing.T) {
	e := newAuthEnv(t, Options{Limits: Limits{AuthPerIP: ratelimit.Rule{Limit: 4, Window: time.Minute}}})
	ip := withRemote("203.0.113.9:1234")
	rec := e.send(http.MethodPost, "/api/v1/auth/register", registerBody(uniqueEmail(), testPassword), ip) // 1
	cookie := mustSessionCookie(t, rec)
	same := passwordChangeBody(testPassword, testPassword)
	for i, r := range []struct{ method, path, body string }{
		{http.MethodPost, "/api/v1/me/password", same},                                      // 2
		{http.MethodPost, "/api/v1/me/email", emailChangeBody(uniqueEmail(), testPassword)}, // 3
		{http.MethodPost, "/api/v1/me/password", same},                                      // 4
	} {
		if rec := e.send(r.method, r.path, r.body, withCookie(cookie), ip); rec.Code >= 300 {
			t.Fatalf("запрос %d: %d %s", i+2, rec.Code, rec.Body)
		}
	}
	decodeProblem(t, e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(cookie), ip),
		http.StatusTooManyRequests, "too_many_requests")
	// С другого адреса — можно.
	if rec := e.send(http.MethodPost, "/api/v1/me/password", same, withCookie(cookie), withRemote("203.0.113.10:1234")); rec.Code != http.StatusNoContent {
		t.Fatalf("другой IP: %d %s", rec.Code, rec.Body)
	}
}

func TestChangePassword(t *testing.T) {
	e := newAuthEnv(t, Options{})
	email := uniqueEmail()
	current, _ := e.register(t, email)
	rec := e.login(email, testPassword)
	if rec.Code != http.StatusOK {
		t.Fatalf("вход: %d %s", rec.Code, rec.Body)
	}
	other := mustSessionCookie(t, rec)

	wantFieldErr(t, e.send(http.MethodPost, "/api/v1/me/password", passwordChangeBody("wrong", "new password 1"), withCookie(current)),
		"currentPassword:invalid_password")
	wantFieldErr(t, e.send(http.MethodPost, "/api/v1/me/password", passwordChangeBody(testPassword, "short"), withCookie(current)),
		"newPassword:too_short")
	// Ошибки не трогают сессии.
	if rec := e.me(other); rec.Code != http.StatusOK {
		t.Fatalf("вторая сессия после ошибок: %d", rec.Code)
	}

	const newPassword = "new correct horse"
	if rec := e.send(http.MethodPost, "/api/v1/me/password", passwordChangeBody(testPassword, newPassword), withCookie(current)); rec.Code != http.StatusNoContent {
		t.Fatalf("смена пароля: %d %s", rec.Code, rec.Body)
	}
	if rec := e.me(current); rec.Code != http.StatusOK {
		t.Fatalf("текущая сессия после смены: %d %s", rec.Code, rec.Body)
	}
	decodeProblem(t, e.me(other), http.StatusUnauthorized, "unauthorized")
	decodeProblem(t, e.login(email, testPassword), http.StatusUnauthorized, "invalid_credentials")
	if rec := e.login(email, newPassword); rec.Code != http.StatusOK {
		t.Fatalf("вход с новым паролем: %d %s", rec.Code, rec.Body)
	}
}

func TestDeleteMeSingleMember(t *testing.T) {
	e := newAuthEnv(t, Options{})
	email := uniqueEmail()
	cookie, body := e.register(t, email)
	u := accUser{cookie: cookie, id: body["user"].(map[string]any)["id"].(string), familyID: body["family"].(map[string]any)["id"].(string)}
	shared := e.createAccount(t, u, accountBody("Общий", "shared", 100))["id"].(string)
	private := e.createAccount(t, u, accountBody("Личный", "private", 0))["id"].(string)
	e.createTx(t, u, transferReq(private, shared, 50, day1))
	e.createTx(t, u, expenseReq(shared, e.catID(t, u.familyID, "expense", "Продукты"), 30, day1))

	// Посторонняя семья — для проверки изоляции.
	stranger := e.newUser(t)
	strangerAcc := e.createAccount(t, stranger, accountBody("Чужой", "shared", 0))["id"].(string)
	e.createTx(t, stranger, expenseReq(strangerAcc, e.catID(t, stranger.familyID, "expense", "Продукты"), 10, day1))

	wantFieldErr(t, e.send(http.MethodDelete, "/api/v1/me", passwordBody("wrong"), withCookie(cookie)), "password:invalid_password")
	wantFieldErr(t, e.send(http.MethodDelete, "/api/v1/me", "{}", withCookie(cookie)), "password:required")

	rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(cookie))
	if rec.Code != http.StatusNoContent {
		t.Fatalf("удаление: %d %s", rec.Code, rec.Body)
	}
	if c := sessionCookie(rec); c == nil || c.MaxAge >= 0 {
		t.Fatalf("cookie не стёрта: %q", rec.Header().Values("Set-Cookie"))
	}
	decodeProblem(t, e.me(cookie), http.StatusUnauthorized, "unauthorized")
	decodeProblem(t, e.login(email, testPassword), http.StatusUnauthorized, "invalid_credentials")

	for _, table := range []string{"accounts", "categories", "transactions", "audit_log", "family_members"} {
		if n := queryInt(t, e.pool, `SELECT count(*) FROM `+table+` WHERE family_id = $1`, u.familyID); n != 0 {
			t.Fatalf("%s семьи: осталось %d строк", table, n)
		}
	}
	for _, q := range []string{
		`SELECT count(*) FROM families WHERE id = $1`,
	} {
		if n := queryInt(t, e.pool, q, u.familyID); n != 0 {
			t.Fatalf("%s: %d", q, n)
		}
	}
	for _, q := range []string{
		`SELECT count(*) FROM users WHERE id = $1`,
		`SELECT count(*) FROM sessions WHERE user_id = $1`,
		`SELECT count(*) FROM email_tokens WHERE user_id = $1`,
	} {
		if n := queryInt(t, e.pool, q, u.id); n != 0 {
			t.Fatalf("%s: %d", q, n)
		}
	}
	// Чужая семья не затронута.
	if n := queryInt(t, e.pool, `SELECT count(*) FROM transactions WHERE family_id = $1`, stranger.familyID); n != 1 {
		t.Fatalf("операций чужой семьи: %d", n)
	}
	if rec := e.me(stranger.cookie); rec.Code != http.StatusOK {
		t.Fatalf("чужая сессия: %d", rec.Code)
	}
}

func TestDeleteMeOwnerMustTransfer(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	acc := e.createAccount(t, owner, accountBody("Общий", "shared", 0))["id"].(string)

	rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(owner.cookie))
	decodeProblem(t, rec, http.StatusConflict, "owner_must_transfer")
	if rec := e.me(owner.cookie); rec.Code != http.StatusOK {
		t.Fatalf("владелец после отказа: %d", rec.Code)
	}
	if e.findAccount(t, member, acc) == nil {
		t.Fatal("счёт семьи пропал после отказа")
	}

	// Второй владелец — тогда первый может уйти; семья остаётся у второго.
	if _, err := e.pool.Exec(context.Background(), `UPDATE family_members SET role = 'owner' WHERE user_id = $1`, member.id); err != nil {
		t.Fatal(err)
	}
	if rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(owner.cookie)); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление при втором владельце: %d %s", rec.Code, rec.Body)
	}
	if e.findAccount(t, member, acc) == nil {
		t.Fatal("общий счёт пропал")
	}
	me := decodeJSON(t, e.me(member.cookie))["family"].(map[string]any)
	if me["memberCount"] != float64(1) || me["role"] != "owner" {
		t.Fatalf("семья после ухода: %v", me)
	}
}

func TestDeleteMeMemberConvertsTransfers(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	fam := owner.familyID

	shared := e.createAccount(t, owner, accountBody("Общий", "shared", 10000))["id"].(string)
	sharedUSD := e.createAccount(t, owner, usdAccountBody("Общий USD", "shared"))["id"].(string)
	ownerPrivate := e.createAccount(t, owner, accountBody("Личный владельца", "private", 0))["id"].(string)
	private := e.createAccount(t, member, accountBody("Личный", "private", 5000))["id"].(string)
	privateUSD := e.createAccount(t, member, usdAccountBody("Личный USD", "private"))["id"].(string)

	// Архивная расходная «Перевод участнику» уже есть — она и используется.
	var archivedOut string
	if err := e.pool.QueryRow(context.Background(), `
		INSERT INTO categories (family_id, kind, name, sort_order, archived_at)
		VALUES ($1, 'expense', 'Перевод участнику', 99, now()) RETURNING id`, fam).Scan(&archivedOut); err != nil {
		t.Fatal(err)
	}

	in := transferReq(private, shared, 1000, day1)
	in.Comment = "на продукты"
	inID := e.createTxID(t, member, in)                                       // личный → общий
	outID := e.createTxID(t, member, transferReq(shared, private, 300, day2)) // общий → личный
	fx := transferReq(privateUSD, shared, 10_00, day2)                        // обмен: 10 $ → 900 ₽
	fx.ToAmount = 900_00
	fxID := e.createTxID(t, member, fx)
	fxOut := transferReq(sharedUSD, privateUSD, 5_00, day3) // общий USD → личный USD
	fxOutID := e.createTxID(t, member, fxOut)
	deletedID := e.createTxID(t, member, transferReq(private, shared, 500, day3)) // будет удалён
	if rec := e.as(member, http.MethodDelete, "/transactions/"+deletedID, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление операции: %d %s", rec.Code, rec.Body)
	}
	foodID := e.catID(t, fam, "expense", "Продукты")
	sharedExpense := e.createTxID(t, member, expenseReq(shared, foodID, 200, day1)) // его операция на общем
	privateExpense := e.createTxID(t, member, expenseReq(private, foodID, 100, day1))
	internalReq := transferReq(private, privateUSD, 100, day1) // личный → личный
	internalReq.ToAmount = 1
	internal := e.createTxID(t, member, internalReq)
	ownerTransfer := e.createTxID(t, owner, transferReq(ownerPrivate, shared, 700, day1))

	// Посторонняя семья.
	stranger := e.newUser(t)
	strangerAcc := e.createAccount(t, stranger, accountBody("Чужой", "shared", 0))["id"].(string)
	strangerTx := e.createTxID(t, stranger, expenseReq(strangerAcc, e.catID(t, stranger.familyID, "expense", "Продукты"), 10, day1))

	balances := func() (int64, int64) {
		return e.balanceOf(t, owner, shared), e.balanceOf(t, owner, sharedUSD)
	}
	rubBefore, usdBefore := balances()
	ownerPrivateBefore := e.balanceOf(t, owner, ownerPrivate)

	if rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(member.cookie)); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление участника: %d %s", rec.Code, rec.Body)
	}

	// Остатки общих счетов не изменились ни на копейку.
	if rub, usd := balances(); rub != rubBefore || usd != usdBefore {
		t.Fatalf("остатки общих счетов: %d/%d, были %d/%d", rub, usd, rubBefore, usdBefore)
	}
	if got := e.balanceOf(t, owner, ownerPrivate); got != ownerPrivateBefore {
		t.Fatalf("личный счёт владельца: %d, был %d", got, ownerPrivateBefore)
	}

	inCat := e.catID(t, fam, "income", "Перевод от участника")
	if n := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE family_id = $1 AND name = 'Перевод участнику'`, fam); n != 1 {
		t.Fatalf("категорий «Перевод участнику»: %d", n)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE id = $1 AND archived_at IS NOT NULL`, archivedOut); n != 1 {
		t.Fatal("архивная категория вернулась из архива")
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE id = $1 AND parent_id IS NULL AND archived_at IS NULL`, inCat); n != 1 {
		t.Fatal("«Перевод от участника» — не активная категория верхнего уровня")
	}

	get := func(id string) map[string]any {
		t.Helper()
		rec := e.as(owner, http.MethodGet, "/transactions/"+id, "")
		if rec.Code != http.StatusOK {
			t.Fatalf("операция %s: %d %s", id, rec.Code, rec.Body)
		}
		return decodeJSON(t, rec)
	}
	check := func(id, kind, account string, amount float64, category, comment, date string) {
		t.Helper()
		tx := get(id)
		if tx["kind"] != kind || tx["accountId"] != account || tx["amount"] != amount ||
			tx["categoryId"] != category || tx["comment"] != comment || tx["date"] != date ||
			tx["toAccountId"] != nil || tx["counterparty"] != nil || tx["author"] != nil || tx["editable"] != true {
			t.Fatalf("операция %s после удаления участника: %v", id, tx)
		}
	}
	check(inID, "income", shared, 1000, inCat, "на продукты", day1)
	check(outID, "expense", shared, 300, archivedOut, "Перевод: Иван", day2)
	check(fxID, "income", shared, 900_00, inCat, "Перевод: Иван", day2)
	check(fxOutID, "expense", sharedUSD, 5_00, archivedOut, "Перевод: Иван", day3)

	// Удалённый перевод тоже преобразован и остался удалённым.
	if n := queryInt(t, e.pool, `
		SELECT count(*) FROM transactions WHERE id = $1 AND kind = 'income' AND account_id = $2
		  AND amount = 500 AND category_id = $3 AND to_account_id IS NULL AND deleted_at IS NOT NULL AND created_by IS NULL`,
		deletedID, shared, inCat); n != 1 {
		t.Fatal("удалённый перевод не преобразован")
	}
	if rec := e.as(owner, http.MethodPost, "/transactions/"+deletedID+"/restore", ""); rec.Code != http.StatusOK {
		t.Fatalf("восстановление преобразованного: %d %s", rec.Code, rec.Body)
	}

	// Его операция на общем счёте осталась, без автора.
	if tx := get(sharedExpense); tx["author"] != nil || tx["amount"] != float64(200) {
		t.Fatalf("операция участника на общем счёте: %v", tx)
	}

	// Журнал: update по каждому преобразованному переводу, автор — NULL.
	for _, id := range []string{inID, outID, fxID, fxOutID, deletedID} {
		if n := queryInt(t, e.pool, `
			SELECT count(*) FROM audit_log
			WHERE family_id = $1 AND entity_type = 'transaction' AND entity_id = $2 AND action = 'update'
			  AND actor_user_id IS NULL AND before->>'kind' = 'transfer' AND after->>'kind' IN ('income', 'expense')
			  AND after->>'toAccountId' IS NULL`, fam, id); n != 1 {
			t.Fatalf("журнал перевода %s: записей update — %d", id, n)
		}
	}

	// Личные данные исчезли: счета, операции по ним, их журнал, пользователь.
	for _, id := range []string{privateExpense, internal} {
		if n := queryInt(t, e.pool, `SELECT count(*) FROM transactions WHERE id = $1`, id); n != 0 {
			t.Fatalf("личная операция %s осталась", id)
		}
		if n := queryInt(t, e.pool, `SELECT count(*) FROM audit_log WHERE entity_id = $1`, id); n != 0 {
			t.Fatalf("журнал личной операции %s остался", id)
		}
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM accounts WHERE id = ANY($1::uuid[])`, []string{private, privateUSD}); n != 0 {
		t.Fatalf("личных счетов осталось: %d", n)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM users WHERE id = $1`, member.id); n != 0 {
		t.Fatal("пользователь не удалён")
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM sessions WHERE user_id = $1`, member.id); n != 0 {
		t.Fatal("сессии не удалены")
	}
	decodeProblem(t, e.me(member.cookie), http.StatusUnauthorized, "unauthorized")

	// Перевод владельца со своего личного счёта не тронут.
	if tx := get(ownerTransfer); tx["kind"] != "transfer" || tx["accountId"] != ownerPrivate || tx["author"] == nil {
		t.Fatalf("перевод владельца: %v", tx)
	}
	// Семья и посторонние не затронуты.
	if me := decodeJSON(t, e.me(owner.cookie))["family"].(map[string]any); me["memberCount"] != float64(1) {
		t.Fatalf("семья после удаления: %v", me)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM transactions WHERE id = $1 AND created_by = $2`, strangerTx, stranger.id); n != 1 {
		t.Fatal("операция посторонней семьи изменилась")
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE family_id = $1 AND name IN ('Перевод от участника', 'Перевод участнику')`, stranger.familyID); n != 0 {
		t.Fatal("категории созданы в чужой семье")
	}
}

// Владелец A удаляет аккаунт, а второй владелец B одновременно понижает себя:
// оба проверяют «останется ли владелец» под одной блокировкой состава семьи,
// поэтому проходит ровно один запрос и семья не остаётся без владельца.
func TestDeleteMeOwnershipRace(t *testing.T) {
	e := newAuthEnv(t, Options{})
	for range 5 {
		a := e.newUser(t)
		b := e.addOwner(t, a)
		e.addMember(t, a)
		codes := make([]int, 2)
		var wg sync.WaitGroup
		wg.Go(func() {
			codes[0] = e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(a.cookie)).Code
		})
		wg.Go(func() {
			codes[1] = e.as(b, http.MethodPut, "/family/members/"+b.id+"/role", roleBody("member")).Code
		})
		wg.Wait()
		owners := queryInt(t, e.pool, `SELECT count(*) FROM family_members WHERE family_id = $1 AND role = 'owner'`, a.familyID)
		ok := 0
		for _, c := range codes {
			if c < 300 {
				ok++
			} else if c != http.StatusConflict {
				t.Fatalf("неожиданный статус: %v", codes)
			}
		}
		if ok != 1 || owners != 1 {
			t.Fatalf("удаление ∥ понижение: %v, владельцев %d", codes, owners)
		}
	}
}

// Удаление аккаунта одновременно с корректировкой и удалением операции на
// его личном счёте (из другой сессии): без общей первой блокировки категорий
// это была взаимоблокировка (500). Теперь — без 500: корректировка либо
// успевает до удаления, либо получает 404/401.
func TestDeleteMeConcurrentPersonalWrites(t *testing.T) {
	e := newAuthEnv(t, Options{})
	for range 5 {
		owner := e.newUser(t)
		member := e.addMember(t, owner)
		private := e.createAccount(t, member, accountBody("Личный", "private", 1000))["id"].(string)
		txID := e.createTxID(t, member, expenseReq(private, e.catID(t, owner.familyID, "expense", "Продукты"), 100, day1))

		codes := make([]int, 3)
		var wg sync.WaitGroup
		wg.Go(func() {
			codes[0] = e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(member.cookie)).Code
		})
		wg.Go(func() {
			codes[1] = e.as(member, http.MethodPost, "/accounts/"+private+"/adjust-balance", `{"balance":5000}`).Code
		})
		wg.Go(func() {
			codes[2] = e.as(member, http.MethodDelete, "/transactions/"+txID, "").Code
		})
		wg.Wait()
		if codes[0] != http.StatusNoContent {
			t.Fatalf("удаление аккаунта: %v", codes)
		}
		for _, c := range codes[1:] {
			if c >= 500 {
				t.Fatalf("запись на личном счёте: %v", codes)
			}
		}
		if n := queryInt(t, e.pool, `SELECT count(*) FROM accounts WHERE id = $1`, private); n != 0 {
			t.Fatalf("личный счёт остался: %v", codes)
		}
	}
}

// Действующие приглашения удаляемого отзываются; чужие и использованные — нет.
func TestDeleteMeRevokesInvites(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	invite := func(by string, used bool) string {
		t.Helper()
		var id string
		var usedAt any
		if used {
			usedAt = time.Now()
		}
		if err := e.pool.QueryRow(context.Background(), `
			INSERT INTO family_invites (family_id, token_hash, created_by, expires_at, used_at)
			VALUES ($1, sha256(uuidv7()::text::bytea), $2, now() + interval '7 days', $3) RETURNING id`,
			owner.familyID, by, usedAt).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	active, used, owners := invite(member.id, false), invite(member.id, true), invite(owner.id, false)

	if rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(member.cookie)); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление: %d %s", rec.Code, rec.Body)
	}
	revoked := func(id string) bool {
		return queryInt(t, e.pool, `SELECT count(*) FROM family_invites WHERE id = $1 AND revoked_at IS NOT NULL`, id) == 1
	}
	if !revoked(active) || revoked(used) || revoked(owners) {
		t.Fatalf("отозваны: его действующее %v, использованное %v, владельца %v", revoked(active), revoked(used), revoked(owners))
	}
}

// Участник без переводов: категории «Перевод …» не создаются.
func TestDeleteMeMemberWithoutTransfers(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	private := e.createAccount(t, member, accountBody("Личный", "private", 0))["id"].(string)
	e.createTx(t, member, expenseReq(private, e.catID(t, owner.familyID, "expense", "Продукты"), 100, day1))

	if rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(member.cookie)); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление: %d %s", rec.Code, rec.Body)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE family_id = $1 AND name LIKE 'Перевод%'`, owner.familyID); n != 0 {
		t.Fatalf("созданы лишние категории: %d", n)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM accounts WHERE family_id = $1`, owner.familyID); n != 0 {
		t.Fatalf("счетов осталось: %d", n)
	}
}

// Пользователь ушёл из семьи A (личные счета остались там в архиве) и живёт
// в своей семье B. Удаление аккаунта разбирается и с его счетами в A.
func TestDeleteMeAfterLeavingFamily(t *testing.T) {
	e := newAuthEnv(t, Options{})
	owner := e.newUser(t)
	member := e.addMember(t, owner)
	famA := owner.familyID

	shared := e.createAccount(t, owner, accountBody("Общий", "shared", 10000))["id"].(string)
	private := e.createAccount(t, member, accountBody("Личный", "private", 5000))["id"].(string)
	inID := e.createTxID(t, member, transferReq(private, shared, 1000, day1))
	outID := e.createTxID(t, member, transferReq(shared, private, 400, day2))
	privateExpense := e.createTxID(t, member, expenseReq(private, e.catID(t, famA, "expense", "Продукты"), 100, day1))

	// Выход из семьи — как в feat/api-family: членства в A больше нет, личные
	// счета остаются в A в архиве, у пользователя своя семья B.
	ctx := context.Background()
	var famB string
	if err := e.pool.QueryRow(ctx, `INSERT INTO families (name) VALUES ('Семья') RETURNING id`).Scan(&famB); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`UPDATE family_members SET family_id = $2, role = 'owner' WHERE user_id = $1`,
		`UPDATE accounts SET archived_at = now() WHERE owner_user_id = $1 AND family_id <> $2`,
	} {
		if _, err := e.pool.Exec(ctx, q, member.id, famB); err != nil {
			t.Fatal(err)
		}
	}
	balanceBefore := e.balanceOf(t, owner, shared)

	if rec := e.send(http.MethodDelete, "/api/v1/me", passwordBody(testPassword), withCookie(member.cookie)); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление: %d %s", rec.Code, rec.Body)
	}

	if got := e.balanceOf(t, owner, shared); got != balanceBefore {
		t.Fatalf("остаток общего счёта A: %d, был %d", got, balanceBefore)
	}
	inCat := e.catID(t, famA, "income", "Перевод от участника")
	outCat := e.catID(t, famA, "expense", "Перевод участнику")
	for _, c := range []struct{ id, kind, cat string }{{inID, "income", inCat}, {outID, "expense", outCat}} {
		if n := queryInt(t, e.pool, `
			SELECT count(*) FROM transactions
			WHERE id = $1 AND family_id = $2 AND kind = $3::transaction_kind AND account_id = $4
			  AND category_id = $5 AND to_account_id IS NULL AND created_by IS NULL`,
			c.id, famA, c.kind, shared, c.cat); n != 1 {
			t.Fatalf("перевод %s не стал операцией %s общего счёта", c.id, c.kind)
		}
	}
	for _, q := range []struct{ sql, arg string }{
		{`SELECT count(*) FROM accounts WHERE id = $1`, private},
		{`SELECT count(*) FROM transactions WHERE id = $1`, privateExpense},
		{`SELECT count(*) FROM families WHERE id = $1`, famB},
		{`SELECT count(*) FROM users WHERE id = $1`, member.id},
	} {
		if n := queryInt(t, e.pool, q.sql, q.arg); n != 0 {
			t.Fatalf("%s (%s): осталось %d", q.sql, q.arg, n)
		}
	}
	if rec := e.me(owner.cookie); rec.Code != http.StatusOK {
		t.Fatalf("владелец семьи A: %d", rec.Code)
	}
}
