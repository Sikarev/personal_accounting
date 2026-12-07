package httpapi

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"personal-accounting/api/internal/auth"
	"personal-accounting/api/internal/db/dbgen"
	"personal-accounting/api/internal/mail"
	"personal-accounting/api/internal/oapi"
	"personal-accounting/api/internal/problem"
)

// Категории верхнего уровня, в которые попадает общая сторона переводов
// «личный ↔ общий» удалённого участника (docs/data-model.md, «Удаление аккаунта»).
const (
	memberTransferInCategory  = "Перевод от участника" // доход общего счёта
	memberTransferOutCategory = "Перевод участнику"    // расход общего счёта
	// memberTransferComment — комментарий вместо пустого: без него в ленте
	// осталась бы безымянная операция, и не понять, от кого были деньги.
	memberTransferComment = "Перевод: "
)

func (s *server) UpdateMe(ctx context.Context, req oapi.UpdateMeRequestObject) (oapi.UpdateMeResponseObject, error) {
	p := currentUser(ctx)
	b := req.Body

	var errs []problem.FieldError
	var name *string
	if b.Name != nil {
		n := strings.TrimSpace(*b.Name)
		if fe := userNameError(n); fe != nil {
			errs = append(errs, *fe)
		}
		name = &n
	}
	if b.Timezone != nil && !validTimezone(*b.Timezone) {
		errs = append(errs, timezoneError())
	}
	if len(errs) > 0 {
		return nil, problem.Validation(errs...)
	}

	if err := s.q.UpdateUserProfile(ctx, dbgen.UpdateUserProfileParams{
		Name: name, Timezone: b.Timezone, Now: s.now(), UserID: p.UserID,
	}); err != nil {
		return nil, fmt.Errorf("update profile: %w", err)
	}
	me, err := s.me(ctx, p.UserID, p.FamilyID)
	if err != nil {
		return nil, err
	}
	return oapi.UpdateMe200JSONResponse(me), nil
}

// checkCurrentPassword подтверждает действие паролем вошедшего пользователя.
// Неверный пароль — 422 с invalid_password у поля field: это ошибка ввода
// в форме, а не потеря входа (401 клиент понял бы как «сессия кончилась»
// и отправил бы на страницу входа).
//
// Лимит — по пользователю, как попытки входа по «e-mail + IP»: попытка
// учитывается до расчёта хеша (параллельные запросы не проскочат лимит),
// успешная проверка сбрасывает счёт. Так украденная сессия не превращается
// в способ перебирать пароль.
func (s *server) checkCurrentPassword(ctx context.Context, userID uuid.UUID, password, field string) error {
	key := userID.String()
	if retry, ok := s.passwordChecks.Allow(key); !ok {
		return problem.TooManyRequests(retry)
	}
	hash, err := s.q.GetUserPasswordHash(ctx, userID)
	if err != nil {
		return fmt.Errorf("get password hash: %w", err)
	}
	ok := false
	if hash != nil { // в MVP пароль есть у всех; без пароля подтвердить нечем
		if ok, err = s.verifyPassword(ctx, *hash, password); err != nil {
			return fmt.Errorf("verify password of user %s: %w", userID, err)
		}
	}
	if !ok {
		return problem.Validation(problem.FieldError{
			Field: field, Code: "invalid_password", Message: "Неверный пароль.",
		})
	}
	s.passwordChecks.Reset(key)
	return nil
}

func (s *server) RequestEmailChange(ctx context.Context, req oapi.RequestEmailChangeRequestObject) (oapi.RequestEmailChangeResponseObject, error) {
	p := currentUser(ctx)
	email := normalizeEmail(req.Body.Email)

	// Пароль — первым: иначе по чужой открытой сессии можно было бы без
	// пароля проверять, какие адреса зарегистрированы (email_taken).
	if err := s.checkCurrentPassword(ctx, p.UserID, req.Body.Password, "password"); err != nil {
		return nil, err
	}
	u, err := s.q.GetUserForEmail(ctx, p.UserID)
	if err != nil {
		return nil, fmt.Errorf("get user: %w", err)
	}
	if email == u.Email {
		return nil, problem.Validation(problem.FieldError{
			Field: "email", Code: "same_email", Message: "Это ваш текущий e-mail.",
		})
	}
	// Занятость проверяется и здесь (понятная ошибка сразу), и при
	// подтверждении: адрес могут зарегистрировать, пока письмо идёт.
	taken, err := s.q.EmailExists(ctx, email)
	if err != nil {
		return nil, fmt.Errorf("check email: %w", err)
	}
	if taken {
		return nil, problem.Validation(problem.FieldError{
			Field: "email", Code: "email_taken", Message: "Этот e-mail уже зарегистрирован.",
		})
	}
	// Лимит писем учитываем, только когда письмо действительно уйдёт.
	if retry, ok := s.emailChanges.Allow(p.UserID.String()); !ok {
		return nil, problem.TooManyRequests(retry)
	}

	// Токен хранит новый адрес; новый запрос гасит прежний (createEmailToken).
	token, err := s.issueEmailChangeToken(ctx, p.UserID, email)
	if err != nil {
		return nil, err
	}
	attrs := mailLogAttrs(ctx, dbgen.EmailTokenPurposeChangeEmail, p.UserID)
	link := s.emailLink(changeEmailPath, token)
	s.mail.SendFunc(func(context.Context) (mail.Message, error) {
		return mail.ChangeEmail(mail.Letter{Email: email, Link: link})
	}, attrs...)
	// Уведомление на прежний адрес: если смену затеял не владелец (украденная
	// сессия и пароль), он узнает об этом до того, как потеряет адрес входа.
	// Новый адрес (его ввёл пользователь) — только если прежний подтверждён:
	// иначе прежний адрес мог быть чужим (регистрация на чужой адрес), и
	// уведомление стало бы каналом для произвольного текста постороннему.
	notice := mail.Letter{Email: u.Email}
	if u.EmailVerifiedAt != nil {
		notice.NewEmail = email
	}
	s.mail.SendFunc(func(context.Context) (mail.Message, error) {
		return mail.EmailChangeNotice(notice)
	}, attrs...)
	return oapi.RequestEmailChange202Response{}, nil
}

// issueEmailChangeToken выдаёт токен смены e-mail под блокировкой строки
// пользователя, перепроверив, что сессия запроса ещё существует (техдолг №54).
//
// Сессию проверяет authenticate в начале запроса, но до выдачи токена
// проходят проверка пароля (argon2id, десятки мс) и проверка адреса. Если
// за это время владелец сменил пароль (ChangePassword удаляет остальные
// сессии и токены смены e-mail), токен, выданный после его коммита, пережил
// бы смену пароля — и злоумышленник с украденной сессией подтвердил бы свой
// адрес. ChangePassword и сброс пароля берут ту же блокировку строки
// пользователя, поэтому операции упорядочены: либо токен выдан раньше и смена
// пароля его удалит, либо смена пароля раньше — и сессии уже нет (401).
func (s *server) issueEmailChangeToken(ctx context.Context, userID uuid.UUID, email string) (string, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return "", err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)
	now := s.now()

	if err := q.LockUser(ctx, userID); err != nil {
		return "", fmt.Errorf("lock user: %w", err)
	}
	// В READ COMMITTED каждый запрос видит данные, закоммиченные до его
	// начала, поэтому проверка после блокировки видит удаление сессии
	// транзакцией, которая держала блокировку перед нами.
	alive, err := q.SessionExists(ctx, dbgen.SessionExistsParams{
		TokenHash: auth.HashToken(sessionTokenFrom(ctx)), UserID: userID, Now: now,
	})
	if err != nil {
		return "", fmt.Errorf("check session: %w", err)
	}
	if !alive {
		return "", problem.Unauthorized()
	}
	token, err := s.createEmailToken(ctx, q, userID, email, dbgen.EmailTokenPurposeChangeEmail, now)
	if err != nil {
		return "", err
	}
	if err := tx.Commit(ctx); err != nil {
		return "", fmt.Errorf("commit email change token: %w", err)
	}
	return token, nil
}

// ConfirmEmailChange — публичная операция: ссылку из письма могут открыть
// в другом браузере. Ни сессии, ни данных пользователя она не выдаёт: ссылка
// из письма не должна работать как вход (письмо могли переслать, адрес мог
// оказаться чужим), а вошедший клиент и так перечитает GET /me.
func (s *server) ConfirmEmailChange(ctx context.Context, req oapi.ConfirmEmailChangeRequestObject) (oapi.ConfirmEmailChangeResponseObject, error) {
	now := s.now()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)

	tok, err := q.ConsumeChangeEmailToken(ctx, dbgen.ConsumeChangeEmailTokenParams{
		Now: now, TokenHash: auth.HashToken(req.Body.Token),
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, invalidToken()
	}
	if err != nil {
		return nil, fmt.Errorf("consume change email token: %w", err)
	}
	err = q.SetUserEmail(ctx, dbgen.SetUserEmailParams{Email: tok.Email, Now: now, UserID: tok.UserID})
	if isUniqueViolation(err, usersEmailKey) {
		// Адрес заняли, пока письмо шло. Транзакция откатится, токен останется
		// неиспользованным, но толку от него нет: нужен другой адрес.
		return nil, problem.Validation(problem.FieldError{
			Field: "token", Code: "email_taken", Message: "Этот e-mail уже зарегистрирован.",
		})
	}
	if err != nil {
		return nil, fmt.Errorf("set email: %w", err)
	}
	// Ссылки из прежних писем (подтверждение, сброс пароля, другая смена)
	// больше не нужны: адрес сменился.
	if err := q.DeleteAllEmailTokens(ctx, tok.UserID); err != nil {
		return nil, fmt.Errorf("delete email tokens: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit email change: %w", err)
	}
	return oapi.ConfirmEmailChange204Response{}, nil
}

func (s *server) ChangePassword(ctx context.Context, req oapi.ChangePasswordRequestObject) (oapi.ChangePasswordResponseObject, error) {
	p := currentUser(ctx)
	if err := s.checkCurrentPassword(ctx, p.UserID, req.Body.CurrentPassword, "currentPassword"); err != nil {
		return nil, err
	}
	hash, err := s.hashPassword(ctx, req.Body.NewPassword)
	if err != nil {
		return nil, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)
	// Блокировка строки пользователя — первой: выдача токена смены e-mail
	// (issueEmailChangeToken) берёт её же и после нас перепроверит сессию,
	// которую мы сейчас удалим (техдолг №54). UPDATE ниже тоже заблокировал
	// бы строку, но явная блокировка не зависит от порядка запросов.
	if err := q.LockUser(ctx, p.UserID); err != nil {
		return nil, fmt.Errorf("lock user: %w", err)
	}
	if err := q.SetPasswordHash(ctx, dbgen.SetPasswordHashParams{PasswordHash: &hash, Now: s.now(), UserID: p.UserID}); err != nil {
		return nil, fmt.Errorf("set password: %w", err)
	}
	// Остальные сессии (возможно, чужие — пароль часто меняют именно из-за
	// этого) завершаются, текущая остаётся: пользователь не должен входить
	// заново на устройстве, где только что сменил пароль.
	if err := q.DeleteOtherSessions(ctx, dbgen.DeleteOtherSessionsParams{
		UserID: p.UserID, KeepTokenHash: auth.HashToken(sessionTokenFrom(ctx)),
	}); err != nil {
		return nil, fmt.Errorf("delete other sessions: %w", err)
	}
	// Ожидающая смена e-mail отменяется: её мог начать тот, чью сессию мы
	// только что завершили (уведомление на старый адрес советует сменить
	// пароль). Иначе он подтвердил бы свой адрес по ссылке и забрал аккаунт
	// через сброс пароля.
	if err := q.DeleteEmailTokens(ctx, dbgen.DeleteEmailTokensParams{UserID: p.UserID, Purpose: dbgen.EmailTokenPurposeChangeEmail}); err != nil {
		return nil, fmt.Errorf("delete change email tokens: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit password change: %w", err)
	}
	return oapi.ChangePassword204Response{}, nil
}

func (s *server) DeleteMe(ctx context.Context, req oapi.DeleteMeRequestObject) (oapi.DeleteMeResponseObject, error) {
	p := currentUser(ctx)
	if err := s.checkCurrentPassword(ctx, p.UserID, req.Body.Password, "password"); err != nil {
		return nil, err
	}
	if err := s.deleteAccount(ctx, p); err != nil {
		return nil, err
	}
	cookie := s.clearSessionCookie().String()
	return oapi.DeleteMe204Response{Headers: oapi.DeleteMe204ResponseHeaders{SetCookie: &cookie}}, nil
}

// deleteAccount удаляет пользователя в одной транзакции
// (docs/data-model.md, «Удаление аккаунта»).
//
// Личные счета пользователя могут быть не только в текущей семье: после
// выхода или исключения они остаются в архиве старой семьи. С ними
// поступаем так же, как с личными счетами в текущей семье.
//
// Порядок блокировок: состав всех затронутых семей (advisory, по id) →
// их категории (advisory, исключительная: создаём категории и меняем
// операции; запись операций берёт её разделяемой и ждёт; тоже по id) →
// строка пользователя → его личные счета. Advisory — первыми, как и везде
// в API; одинаковый порядок по id не даёт двум удалениям, затрагивающим
// одни и те же семьи, заблокировать друг друга.
func (s *server) deleteAccount(ctx context.Context, p Principal) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)

	// Семьи с его личными счетами читаются до блокировок: блокировки нужно
	// брать по id, а id узнать иначе нельзя. Ниже, под блокировкой строки
	// пользователя, список перечитывается и сверяется.
	other, err := q.ListPersonalAccountFamilies(ctx, p.UserID)
	if err != nil {
		return fmt.Errorf("list personal account families: %w", err)
	}
	families := sortedFamilies(p.FamilyID, other)
	for _, f := range families {
		if err := q.LockFamilyMembers(ctx, f); err != nil {
			return fmt.Errorf("lock family members: %w", err)
		}
	}
	// Членство перечитываем под блокировкой: роль могли сменить, а самого
	// пользователя — перевести в другую семью, пока шёл запрос.
	m, err := q.GetMembership(ctx, p.UserID)
	if errors.Is(err, pgx.ErrNoRows) {
		return problem.Unauthorized()
	}
	if err != nil {
		return fmt.Errorf("get membership: %w", err)
	}
	if m.FamilyID != p.FamilyID {
		return problem.Unauthorized() // как в me(): семья сменилась между проверкой сессии и запросом
	}
	for _, f := range families {
		if err := q.LockFamilyCategories(ctx, f); err != nil {
			return fmt.Errorf("lock categories: %w", err)
		}
	}
	if err := q.LockUser(ctx, p.UserID); err != nil {
		return fmt.Errorf("lock user: %w", err)
	}
	// Личный счёт создаётся только в текущей семье (она уже в списке),
	// а уйти из неё, пока мы держим её блокировку, нельзя. Поэтому новых
	// семей здесь быть не должно; если всё же появилась — откатываемся,
	// а не удаляем пользователя с неразобранными счетами.
	again, err := q.ListPersonalAccountFamilies(ctx, p.UserID)
	if err != nil {
		return fmt.Errorf("list personal account families: %w", err)
	}
	for _, f := range again {
		if !slices.Contains(families, f) {
			return fmt.Errorf("personal accounts appeared in family %s during account deletion", f)
		}
	}
	counts, err := q.CountFamilyMembers(ctx, p.FamilyID)
	if err != nil {
		return fmt.Errorf("count members: %w", err)
	}

	switch {
	case counts.Members == 1:
		// Единственный участник: семья со всеми данными удаляется каскадом.
		// Сначала семья — вместе с ней уходят и его личные счета в ней, на
		// которые ссылается users (accounts.owner_user_id без ON DELETE).
		if err := q.DeleteFamily(ctx, p.FamilyID); err != nil {
			return fmt.Errorf("delete family: %w", err)
		}
	case m.Role == dbgen.FamilyRoleOwner && counts.Owners == 1:
		// Q3: семья не должна остаться без владельца.
		return problem.Conflict(problem.CodeOwnerMustTransfer,
			"Вы единственный владелец семьи: сначала передайте роль владельца другому участнику.")
	default:
		if err := s.detachMemberData(ctx, q, p); err != nil {
			return err
		}
	}
	// Его действующие приглашения отзываются во всех заблокированных семьях
	// (в удалённой семье единственного участника отзывать уже нечего).
	now := s.now()
	for _, f := range families {
		if err := q.RevokeInvitesOfMember(ctx, dbgen.RevokeInvitesOfMemberParams{Now: now, FamilyID: f, UserID: p.UserID}); err != nil {
			return fmt.Errorf("revoke invites: %w", err)
		}
	}
	// Прежние семьи — где он уже не участник, но остались его личные счета.
	for _, f := range again {
		if f == p.FamilyID {
			continue
		}
		if err := s.detachMemberData(ctx, q, Principal{UserID: p.UserID, FamilyID: f}); err != nil {
			return err
		}
	}

	if err := q.DeleteUser(ctx, p.UserID); err != nil {
		return fmt.Errorf("delete user: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit account deletion: %w", err)
	}
	return nil
}

// sortedFamilies — текущая семья и семьи с личными счетами, без повторов,
// по возрастанию id (порядок блокировок).
func sortedFamilies(current uuid.UUID, other []uuid.UUID) []uuid.UUID {
	out := append([]uuid.UUID{current}, other...)
	slices.SortFunc(out, func(a, b uuid.UUID) int { return bytes.Compare(a[:], b[:]) })
	return slices.Compact(out)
}

// detachMemberData готовит удаление пользователя из семьи p.FamilyID, в которой
// остаются другие (текущей или прежней — откуда он ушёл): переводы «личный ↔ общий» превращает в доход или расход общего
// счёта, затем удаляет его личные счета и операции по ним.
func (s *server) detachMemberData(ctx context.Context, q *dbgen.Queries, p Principal) error {
	accounts, err := q.LockPersonalAccounts(ctx, dbgen.LockPersonalAccountsParams{FamilyID: p.FamilyID, UserID: p.UserID})
	if err != nil {
		return fmt.Errorf("lock personal accounts: %w", err)
	}
	if len(accounts) == 0 {
		return nil
	}
	ids, err := q.ListMemberSharedTransfers(ctx, dbgen.ListMemberSharedTransfersParams{FamilyID: p.FamilyID, UserID: p.UserID})
	if err != nil {
		return fmt.Errorf("list shared transfers: %w", err)
	}
	if len(ids) > 0 {
		if err := s.convertSharedTransfers(ctx, q, p, ids); err != nil {
			return err
		}
	}
	if err := q.DeletePersonalTransactions(ctx, dbgen.DeletePersonalTransactionsParams{FamilyID: p.FamilyID, UserID: p.UserID}); err != nil {
		return fmt.Errorf("delete personal transactions: %w", err)
	}
	if err := q.DeletePersonalAccounts(ctx, dbgen.DeletePersonalAccountsParams{FamilyID: p.FamilyID, UserID: p.UserID}); err != nil {
		return fmt.Errorf("delete personal accounts: %w", err)
	}
	return nil
}

// convertSharedTransfers превращает переводы «личный ↔ общий» в операции
// общего счёта: деньги пришли на общий — доход «Перевод от участника»,
// ушли с общего — расход «Перевод участнику». Сумма и знак общей стороны,
// дата, автор и deleted_at не меняются, поэтому остаток общего счёта
// остаётся прежним. Каждая правка пишется в журнал (update).
func (s *server) convertSharedTransfers(ctx context.Context, q *dbgen.Queries, p Principal, ids []uuid.UUID) error {
	u, err := q.GetUserForEmail(ctx, p.UserID)
	if err != nil {
		return fmt.Errorf("get user: %w", err)
	}
	now := s.now()
	inCat, err := ensureTopCategory(ctx, q, p.FamilyID, dbgen.CategoryKindIncome, memberTransferInCategory, now)
	if err != nil {
		return err
	}
	outCat, err := ensureTopCategory(ctx, q, p.FamilyID, dbgen.CategoryKindExpense, memberTransferOutCategory, now)
	if err != nil {
		return err
	}

	for _, id := range ids {
		// p видит обе стороны: одна — его личный счёт, другая — общий.
		before, err := getTxRow(ctx, q, p, id)
		if err != nil {
			return err
		}
		upd := dbgen.UpdateTransactionParams{
			OpDate: before.OpDate, Comment: before.Comment, Now: now, FamilyID: p.FamilyID, ID: id,
		}
		if strings.TrimSpace(upd.Comment) == "" {
			upd.Comment = memberTransferComment + u.Name
		}
		if before.AccountOwnerID != nil {
			// Списание с личного, зачисление на общий: доход общего счёта
			// на сумму зачисления (она в валюте общего счёта).
			upd.Kind, upd.AccountID, upd.Amount, upd.CategoryID =
				dbgen.TransactionKindIncome, *before.ToAccountID, *before.ToAmount, &inCat
		} else {
			// Списание с общего на личный: расход общего счёта, сумма та же
			// (в БД уже отрицательная).
			upd.Kind, upd.AccountID, upd.Amount, upd.CategoryID =
				dbgen.TransactionKindExpense, before.AccountID, before.Amount, &outCat
		}
		if err := q.UpdateTransaction(ctx, upd); err != nil {
			return fmt.Errorf("convert transfer %s: %w", id, err)
		}
		after, err := getTxRow(ctx, q, p, id)
		if err != nil {
			return err
		}
		// Автор записи — удаляемый пользователь: действие сделано по его
		// запросу. После удаления actor_user_id станет NULL (ON DELETE SET NULL).
		if err := s.writeTransactionAudit(ctx, q, p, dbgen.AuditActionUpdate, &before, &after); err != nil {
			return err
		}
	}
	return nil
}

// ensureTopCategory возвращает категорию верхнего уровня с именем name,
// создавая её в конце списка, если такой нет. Архивная с тем же именем
// используется как есть, из архива не возвращается: семья сама убрала её
// из выбора, а операциям архивная категория не мешает (так же ведёт себя
// правка операции с архивной категорией). Создать вторую с тем же именем
// нельзя — categories_name_key учитывает архивные.
func ensureTopCategory(ctx context.Context, q *dbgen.Queries, familyID uuid.UUID, kind dbgen.CategoryKind, name string, now time.Time) (uuid.UUID, error) {
	id, err := q.FindTopCategory(ctx, dbgen.FindTopCategoryParams{FamilyID: familyID, Kind: kind, Name: name})
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, fmt.Errorf("find category %q: %w", name, err)
	}
	order, err := q.NextCategorySortOrder(ctx, dbgen.NextCategorySortOrderParams{FamilyID: familyID, Kind: kind})
	if err != nil {
		return uuid.Nil, fmt.Errorf("next category order: %w", err)
	}
	c, err := q.InsertCategory(ctx, dbgen.InsertCategoryParams{
		FamilyID: familyID, Kind: kind, Name: name, SortOrder: order, Now: now,
	})
	if err != nil {
		return uuid.Nil, fmt.Errorf("create category %q: %w", name, err)
	}
	return c.ID, nil
}
