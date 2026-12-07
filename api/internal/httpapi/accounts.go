package httpapi

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"personal-accounting/api/internal/db/dbgen"
	"personal-accounting/api/internal/oapi"
	"personal-accounting/api/internal/problem"
)

// foreignKeyViolation — SQLSTATE нарушения внешнего ключа.
const foreignKeyViolation = "23503"

const (
	// maxBalance — предел остатка счёта по модулю в минимальных единицах,
	// как у схемы MoneyAmount (±10^15). Инвариант: после любой записи остаток
	// каждого затронутого счёта в пределах ±maxBalance (checkBalances).
	// Так остаток и его сумма по всем счетам семьи (≤ 500 × 10^15) не
	// переполняют int64 (~9,2·10^18), а в JS остаётся точным (< 2^53).
	maxBalance int64 = 1_000_000_000_000_000
	// maxFamilyAccounts — потолок счетов в семье, включая архивные и личные
	// других участников (аудит этапа 6, п. 1.6). Реальной семье хватает
	// десятков; потолок защищает от раздувания данных и ответов.
	maxFamilyAccounts = 500
)

// Значения видимости. Свои константы, а не сгенерированные: oapi-codegen
// называет значения enum коротко (oapi.Private), пока имена не совпали с
// другим enum, а при совпадении добавляет префикс — имя может поменяться
// от правки чужой схемы.
const (
	visibilityShared  = oapi.AccountVisibility("shared")
	visibilityPrivate = oapi.AccountVisibility("private")
)

// errAccountNotFound — ответ на любой невидимый счёт: чужой семьи, чужой
// личный или несуществующий. Причина не уточняется, чтобы не раскрывать,
// что такой счёт есть.
func errAccountNotFound() *problem.Problem { return problem.NotFound("Счёт не найден.") }

func (s *server) ListAccounts(ctx context.Context, _ oapi.ListAccountsRequestObject) (oapi.ListAccountsResponseObject, error) {
	p := currentUser(ctx)
	// «Сегодня» пользователя — дата курса для baseBalance.
	today, err := s.userToday(ctx, p.UserID)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListAccounts(ctx, dbgen.ListAccountsParams{FamilyID: p.FamilyID, UserID: p.UserID, Today: today})
	if err != nil {
		return nil, fmt.Errorf("list accounts: %w", err)
	}
	items := make([]oapi.Account, 0, len(rows))
	for _, row := range rows {
		items = append(items, accountFromRow(row))
	}
	return oapi.ListAccounts200JSONResponse{Items: items}, nil
}

func (s *server) CreateAccount(ctx context.Context, req oapi.CreateAccountRequestObject) (oapi.CreateAccountResponseObject, error) {
	p := currentUser(ctx)
	b := req.Body
	name, err := accountName(b.Name)
	if err != nil {
		return nil, err
	}

	var owner *uuid.UUID
	if b.Visibility == visibilityPrivate {
		owner = &p.UserID
	}
	includeInTotal := true
	if b.IncludeInTotal != nil {
		includeInTotal = *b.IncludeInTotal
	}
	var initialBalance int64
	if b.InitialBalance != nil {
		initialBalance = *b.InitialBalance
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)
	// Подсчёт и вставка — под блокировкой счетов семьи: иначе параллельные
	// запросы увидели бы 499 счетов одновременно и превысили потолок.
	if err := q.LockFamilyAccounts(ctx, p.FamilyID); err != nil {
		return nil, fmt.Errorf("lock family accounts: %w", err)
	}
	n, err := q.CountFamilyAccounts(ctx, p.FamilyID)
	if err != nil {
		return nil, fmt.Errorf("count family accounts: %w", err)
	}
	if n >= maxFamilyAccounts {
		return nil, problem.Conflict(problem.CodeLimitReached,
			fmt.Sprintf("В семье уже %d счетов — это максимум. Удалите ненужные счета.", maxFamilyAccounts))
	}
	// Остаток нового счёта — initialBalance, его предел (±10^15) уже
	// проверил контракт (MoneyAmount).
	id, err := q.CreateAccount(ctx, dbgen.CreateAccountParams{
		FamilyID:       p.FamilyID,
		OwnerUserID:    owner,
		Name:           name,
		Type:           dbgen.AccountType(b.Type),
		InitialBalance: initialBalance,
		IncludeInTotal: includeInTotal,
		Color:          colorToDB(b.Color),
		Now:            s.now(),
		CurrencyCode:   b.Currency,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		// INSERT ... SELECT не вставил строку: валюты нет или она не активна.
		return nil, problem.Validation(problem.FieldError{
			Field: "currency", Code: "invalid_value", Message: "Валюта недоступна для новых счетов.",
		})
	}
	if err != nil {
		return nil, fmt.Errorf("create account: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit create account: %w", err)
	}
	acc, err := s.getAccountNow(ctx, p, id)
	if err != nil {
		return nil, err
	}
	return oapi.CreateAccount201JSONResponse(acc), nil
}

func (s *server) UpdateAccount(ctx context.Context, req oapi.UpdateAccountRequestObject) (oapi.UpdateAccountResponseObject, error) {
	p := currentUser(ctx)
	b := req.Body
	name, err := accountName(b.Name)
	if err != nil {
		return nil, err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)
	// Начальный остаток входит в остаток счёта, поэтому правка проверяет
	// инвариант — под блокировкой счёта, как запись операций: иначе
	// параллельная операция сдвинула бы остаток между проверкой и коммитом.
	// Сам UPDATE берёт FOR NO KEY UPDATE, который со вставкой операций
	// (FOR KEY SHARE внешнего ключа) не конфликтует, — нужен явный FOR UPDATE.
	_, err = q.LockAccount(ctx, dbgen.LockAccountParams{ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID})
	if err := accountErr(err, "lock account"); err != nil {
		return nil, err
	}
	id, err := q.UpdateAccount(ctx, dbgen.UpdateAccountParams{
		Name:           name,
		Type:           dbgen.AccountType(b.Type),
		InitialBalance: b.InitialBalance,
		IncludeInTotal: b.IncludeInTotal,
		Color:          colorToDB(b.Color),
		Now:            s.now(),
		ID:             req.AccountId,
		FamilyID:       p.FamilyID,
		UserID:         p.UserID,
	})
	if err := accountErr(err, "update account"); err != nil {
		return nil, err
	}
	if err := checkBalances(ctx, q, p.FamilyID, id); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit update account: %w", err)
	}
	acc, err := s.getAccountNow(ctx, p, id)
	if err != nil {
		return nil, err
	}
	return oapi.UpdateAccount200JSONResponse(acc), nil
}

func (s *server) ArchiveAccount(ctx context.Context, req oapi.ArchiveAccountRequestObject) (oapi.ArchiveAccountResponseObject, error) {
	p := currentUser(ctx)
	id, err := s.q.ArchiveAccount(ctx, dbgen.ArchiveAccountParams{
		Now: s.now(), ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID,
	})
	if err := accountErr(err, "archive account"); err != nil {
		return nil, err
	}
	acc, err := s.getAccountNow(ctx, p, id)
	if err != nil {
		return nil, err
	}
	return oapi.ArchiveAccount200JSONResponse(acc), nil
}

func (s *server) UnarchiveAccount(ctx context.Context, req oapi.UnarchiveAccountRequestObject) (oapi.UnarchiveAccountResponseObject, error) {
	p := currentUser(ctx)
	id, err := s.q.UnarchiveAccount(ctx, dbgen.UnarchiveAccountParams{
		Now: s.now(), ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID,
	})
	if err := accountErr(err, "unarchive account"); err != nil {
		return nil, err
	}
	acc, err := s.getAccountNow(ctx, p, id)
	if err != nil {
		return nil, err
	}
	return oapi.UnarchiveAccount200JSONResponse(acc), nil
}

func (s *server) DeleteAccount(ctx context.Context, req oapi.DeleteAccountRequestObject) (oapi.DeleteAccountResponseObject, error) {
	p := currentUser(ctx)
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)

	// Блокировка не даёт добавить операцию по счёту между проверкой и удалением.
	_, err = q.LockAccount(ctx, dbgen.LockAccountParams{ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID})
	if err := accountErr(err, "lock account"); err != nil {
		return nil, err
	}
	has, err := q.AccountHasTransactions(ctx, dbgen.AccountHasTransactionsParams{FamilyID: p.FamilyID, AccountID: req.AccountId})
	if err != nil {
		return nil, fmt.Errorf("account has transactions: %w", err)
	}
	if has {
		return nil, errAccountHasTransactions()
	}
	err = q.DeleteAccount(ctx, dbgen.DeleteAccountParams{ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID})
	// Подстраховка: если операция всё-таки сослалась на счёт, БД не даст удалить
	// его по внешнему ключу — это тот же конфликт, а не 500.
	if isForeignKeyViolation(err) {
		return nil, errAccountHasTransactions()
	}
	if err != nil {
		return nil, fmt.Errorf("delete account: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit delete account: %w", err)
	}
	return oapi.DeleteAccount204Response{}, nil
}

func (s *server) ReorderAccounts(ctx context.Context, req oapi.ReorderAccountsRequestObject) (oapi.ReorderAccountsResponseObject, error) {
	p := currentUser(ctx)
	ids := req.Body.AccountIds // 1–500 элементов проверил валидатор контракта
	// uniqueItems валидатора сравнивает строки, а один UUID можно записать
	// в разном регистре. Повтор дал бы меньше изменённых строк, чем id, и
	// ложный 404 — поэтому сравниваем уже разобранные значения.
	seen := make(map[uuid.UUID]bool, len(ids))
	for _, id := range ids {
		if seen[id] {
			return nil, problem.Validation(problem.FieldError{
				Field: "accountIds", Code: "invalid", Message: "Счета в списке повторяются.",
			})
		}
		seen[id] = true
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	n, err := s.q.WithTx(tx).ReorderAccounts(ctx, dbgen.ReorderAccountsParams{
		Ids: ids, Now: s.now(), FamilyID: p.FamilyID, UserID: p.UserID,
	})
	if err != nil {
		return nil, fmt.Errorf("reorder accounts: %w", err)
	}
	if n != int64(len(ids)) {
		// Какой-то id не найден среди видимых счетов семьи. Какой именно —
		// не сообщаем; defer откатит уже сделанные изменения.
		return nil, errAccountNotFound()
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit reorder accounts: %w", err)
	}
	return oapi.ReorderAccounts204Response{}, nil
}

func (s *server) AdjustAccountBalance(ctx context.Context, req oapi.AdjustAccountBalanceRequestObject) (oapi.AdjustAccountBalanceResponseObject, error) {
	p := currentUser(ctx)
	now := s.now()

	tz, err := s.q.GetUserTimezone(ctx, p.UserID)
	if err != nil {
		return nil, fmt.Errorf("get user timezone: %w", err)
	}
	loc, err := time.LoadLocation(tz)
	if err != nil {
		// Пояс проверяется при регистрации, сюда попасть не должны.
		return nil, fmt.Errorf("load user timezone %q: %w", tz, err)
	}
	// «Сегодня» — до транзакции: внутри неё никаких чтений через пул
	// (см. getAccount). Это и дата корректировки, и дата курса baseBalance.
	today := dateIn(now, loc)

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	q := s.q.WithTx(tx)

	// Разделяемая блокировка категорий — первой, как у всей записи операций.
	// Категорию корректировка не трогает, но удаление аккаунта держит эту
	// блокировку исключительно и лишь потом берёт строку пользователя и его
	// личные счета; корректировка же берёт счёт, а затем (внешний ключ
	// created_by, журнал) — строку пользователя. Без общей первой блокировки
	// порядок был бы обратным — взаимоблокировка.
	if err := q.LockFamilyCategoriesShared(ctx, p.FamilyID); err != nil {
		return nil, fmt.Errorf("lock categories shared: %w", err)
	}
	// Строка семьи — до счёта, как у записи операций (LockFamilyKeyShare).
	if err := lockFamilyRow(ctx, q, p.FamilyID); err != nil {
		return nil, err
	}

	// Блокировка счёта — до чтения остатка: иначе две одновременные
	// корректировки посчитали бы разницу от одного и того же остатка.
	locked, err := q.LockAccount(ctx, dbgen.LockAccountParams{ID: req.AccountId, FamilyID: p.FamilyID, UserID: p.UserID})
	if err := accountErr(err, "lock account"); err != nil {
		return nil, err
	}
	if locked.ArchivedAt != nil {
		return nil, problem.Conflict(problem.CodeAccountArchived, "Счёт в архиве: сначала верните его из архива.")
	}
	acc, err := getAccount(ctx, q, p, req.AccountId, today)
	if err != nil {
		return nil, err
	}

	resp := oapi.AdjustAccountBalance200JSONResponse{Account: acc}
	// Новый остаток — req.Body.Balance, он в пределах ±maxBalance (контракт),
	// поэтому инвариант после корректировки выполнен сам, и ею же можно
	// исправить остаток, записанный до инварианта. Переполниться может
	// только разность: при |остаток| > MaxInt64 − maxBalance (такой остаток
	// мог и не поместиться в int64 — ListAccounts его ограничивает).
	if acc.Balance > math.MaxInt64-maxBalance || acc.Balance < -(math.MaxInt64-maxBalance) {
		return nil, errBalanceOutOfRange()
	}
	diff := req.Body.Balance - acc.Balance
	if diff == 0 {
		return resp, nil // остаток уже такой: операция не нужна
	}
	txID, err := q.CreateAdjustment(ctx, dbgen.CreateAdjustmentParams{
		Now:       now,
		FamilyID:  p.FamilyID,
		AccountID: req.AccountId,
		Amount:    diff,
		OpDate:    today,
		CreatedBy: p.UserID,
	})
	if err != nil {
		return nil, fmt.Errorf("create adjustment: %w", err)
	}
	// Журнал: снимок в формате API операций, как у остальных операций.
	created, err := getTxRow(ctx, q, p, txID)
	if err != nil {
		return nil, err
	}
	if err := s.writeTransactionAudit(ctx, q, p, dbgen.AuditActionCreate, nil, &created); err != nil {
		return nil, err
	}
	// Остаток перечитываем внутри транзакции: так ответ точно совпадает с тем,
	// что увидит следующий GET /accounts.
	if resp.Account, err = getAccount(ctx, q, p, req.AccountId, today); err != nil {
		return nil, err
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit adjustment: %w", err)
	}
	resp.TransactionId = &txID
	return resp, nil
}

// getAccountNow читает видимый счёт вне транзакции: «сегодня» пользователя
// (дата курса для baseBalance) считает сам.
func (s *server) getAccountNow(ctx context.Context, p Principal, id uuid.UUID) (oapi.Account, error) {
	today, err := s.userToday(ctx, p.UserID)
	if err != nil {
		return oapi.Account{}, err
	}
	return getAccount(ctx, s.q, p, id, today)
}

// getAccount читает один видимый счёт с остатком. q — s.q или запросы
// внутри транзакции; today — «сегодня» пользователя (дата курса для
// baseBalance). today передаётся готовым, а не читается здесь: внутри
// транзакции чтение через пул (s.q) ждало бы второе соединение, держа
// первое, — при занятом пуле одновременные запросы зависли бы навсегда.
func getAccount(ctx context.Context, q *dbgen.Queries, p Principal, id uuid.UUID, today time.Time) (oapi.Account, error) {
	rows, err := q.ListAccounts(ctx, dbgen.ListAccountsParams{FamilyID: p.FamilyID, UserID: p.UserID, OnlyID: &id, Today: today})
	if err != nil {
		return oapi.Account{}, fmt.Errorf("get account: %w", err)
	}
	if len(rows) == 0 {
		return oapi.Account{}, errAccountNotFound()
	}
	return accountFromRow(rows[0]), nil
}

func accountFromRow(r dbgen.ListAccountsRow) oapi.Account {
	visibility := visibilityShared
	if r.OwnerUserID != nil {
		// Невидимые чужие личные счета сюда не попадают (фильтр в SQL),
		// поэтому личный — значит, личный текущего пользователя.
		visibility = visibilityPrivate
	}
	var color *oapi.AccountColor
	if r.Color != nil {
		c := oapi.AccountColor(*r.Color)
		color = &c
	}
	var baseBalance *int64 // null — у валюты счёта нет ни одного курса
	if r.HasBaseBalance {
		baseBalance = &r.BaseBalance
	}
	return oapi.Account{
		BaseBalance:     baseBalance,
		Id:              r.ID,
		Name:            r.Name,
		Type:            oapi.AccountType(r.Type),
		Currency:        r.CurrencyCode,
		Visibility:      visibility,
		InitialBalance:  r.InitialBalance,
		Balance:         r.Balance,
		IncludeInTotal:  r.IncludeInTotal,
		Color:           color,
		SortOrder:       r.SortOrder,
		ArchivedAt:      r.ArchivedAt,
		HasTransactions: r.HasTransactions,
	}
}

// accountName обрезает пробелы по краям и проверяет то, что схемой не выразить.
// Длину (1–100) проверил валидатор контракта — до обрезки.
func accountName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	switch {
	case name == "":
		return "", problem.Validation(problem.FieldError{Field: "name", Code: "required", Message: "Укажите название счёта."})
	case hasControlChars(name):
		return "", problem.Validation(problem.FieldError{Field: "name", Code: "invalid_format", Message: "Название содержит недопустимые символы."})
	}
	return name, nil
}

func colorToDB(c *oapi.AccountColor) *string {
	if c == nil {
		return nil
	}
	s := string(*c)
	return &s
}

// accountErr превращает «нет строк» (счёт не виден пользователю) в 404,
// остальные ошибки — в 500 с контекстом для лога.
func accountErr(err error, op string) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return errAccountNotFound()
	}
	if err != nil {
		return fmt.Errorf("%s: %w", op, err)
	}
	return nil
}

// checkBalances проверяет инвариант остатка: у каждого из счетов ids
// остаток в пределах ±maxBalance. Вызывается в транзакции после записи,
// пока счета заблокированы FOR UPDATE; нарушение — 409, транзакция
// откатывается (defer tx.Rollback).
func checkBalances(ctx context.Context, q *dbgen.Queries, familyID uuid.UUID, ids ...uuid.UUID) error {
	out, err := q.AccountBalancesOutOfRange(ctx, dbgen.AccountBalancesOutOfRangeParams{
		FamilyID: familyID, Ids: ids, MaxBalance: maxBalance,
	})
	if err != nil {
		return fmt.Errorf("check balances: %w", err)
	}
	if out {
		return errBalanceOutOfRange()
	}
	return nil
}

func errBalanceOutOfRange() *problem.Problem {
	return problem.Conflict(problem.CodeBalanceOutOfRange,
		"Остаток счёта вышел бы за допустимый предел (10^15 минимальных единиц).")
}

func errAccountHasTransactions() *problem.Problem {
	return problem.Conflict(problem.CodeAccountHasTransactions,
		"У счёта есть операции: его можно только архивировать.")
}

// dateIn — календарная дата момента t в поясе loc, как полночь UTC
// (так sqlc передаёт колонки date, см. docs/api.md → «Соответствие типов»).
func dateIn(t time.Time, loc *time.Location) time.Time {
	y, m, d := t.In(loc).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

func isForeignKeyViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == foreignKeyViolation
}
