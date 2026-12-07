package httpapi

import (
	"context"
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// --- Размер и кодировка тела ---------------------------------------------------

// endlessBody — бесконечное тело запроса: `{"email":"aaaa…`. Считает,
// сколько байт из него прочитали, — так тест проверяет, что сервер не
// читает тело в память целиком.
type endlessBody struct {
	mu   sync.Mutex
	read int
}

func (b *endlessBody) Read(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	prefix := `{"email":"`
	for i := range p {
		if b.read+i < len(prefix) {
			p[i] = prefix[b.read+i]
		} else {
			p[i] = 'a'
		}
	}
	b.read += len(p)
	return len(p), nil
}

func (b *endlessBody) readCount() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.read
}

func TestRequestBodyTooLarge(t *testing.T) {
	e := newAuthEnv(t, Options{})

	// Без входа, на /auth/login: тело с известной длиной больше лимита.
	big := `{"email":"a@example.com","password":"` + strings.Repeat("x", maxRequestBody) + `"}`
	decodeProblem(t, e.send(http.MethodPost, "/api/v1/auth/login", big), http.StatusRequestEntityTooLarge, "request_too_large")

	// Длина неизвестна (chunked), тело бесконечное: ответ 413, а прочитано
	// не больше лимита — память не растёт вместе с телом.
	body := &endlessBody{}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/auth/login", body)
	req.ContentLength = -1
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	e.h.ServeHTTP(rec, req)
	decodeProblem(t, rec, http.StatusRequestEntityTooLarge, "request_too_large")
	if n := body.readCount(); n > maxRequestBody+1 {
		t.Fatalf("из тела прочитано %d байт, лимит %d", n, maxRequestBody)
	}

	// Защищённая операция: лимит срабатывает и с сессией.
	u := e.newUser(t)
	name := strings.Repeat("я", maxRequestBody/2)
	decodeProblem(t, e.as(u, http.MethodPost, "/accounts", accountBody(name, "shared", 0)),
		http.StatusRequestEntityTooLarge, "request_too_large")

	// Тело ровно в лимит — обычная проверка по контракту (здесь 422 за длину
	// пароля), а не 413.
	pad := maxRequestBody - len(`{"email":"a@example.com","password":""}`)
	exact := `{"email":"a@example.com","password":"` + strings.Repeat("x", pad) + `"}`
	if len(exact) != maxRequestBody {
		t.Fatalf("длина тела %d", len(exact))
	}
	if rec := e.send(http.MethodPost, "/api/v1/auth/login", exact); rec.Code == http.StatusRequestEntityTooLarge {
		t.Fatalf("тело ровно в лимит отклонено: %s", rec.Body)
	}
}

func TestRequestBodyInvalidUTF8(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)

	// Имя в cp1251 («Счёт»): раньше сохранялось как «����».
	cp1251 := "\xd1\xf7\xb8\xf2"
	decodeProblem(t, e.as(u, http.MethodPost, "/accounts", accountBody(cp1251, "shared", 0)),
		http.StatusBadRequest, "bad_request")
	if got := e.listAccounts(t, u); len(got) != 0 {
		t.Fatalf("счёт создан: %v", got)
	}
	// И без входа.
	decodeProblem(t, e.send(http.MethodPost, "/api/v1/auth/login", `{"email":"a@example.com","password":"`+cp1251+`"}`),
		http.StatusBadRequest, "bad_request")

	// NUL (\u0000 в JSON — валидный UTF-8) по-прежнему отклоняется у поля.
	rec := e.as(u, http.MethodPost, "/accounts", `{"name":"a\u0000b","type":"cash","currency":"RUB","visibility":"shared"}`)
	if got := fieldErrors(t, decodeProblem(t, rec, http.StatusUnprocessableEntity, "validation_failed")); len(got) != 1 || got[0] != "name:invalid_format" {
		t.Fatalf("ошибки: %v", got)
	}
	// Кириллица в UTF-8 — как раньше.
	e.createAccount(t, u, accountBody("Счёт", "shared", 0))
}

// --- Семафор argon2 ------------------------------------------------------------

func TestPasswordHashGateBusy(t *testing.T) {
	gate := newHashGate(1, 50*time.Millisecond)
	e := newAuthEnv(t, Options{hashGate: gate})
	email := uniqueEmail()
	cookie, _ := e.register(t, email)

	gate.slots <- struct{}{} // все места заняты
	for _, c := range []struct{ name, path, body string }{
		{"вход", "/api/v1/auth/login", loginBody(email, testPassword)},
		{"вход с неизвестным e-mail", "/api/v1/auth/login", loginBody(uniqueEmail(), testPassword)},
		{"регистрация", "/api/v1/auth/register", registerBody(uniqueEmail(), testPassword)},
	} {
		rec := e.send(http.MethodPost, c.path, c.body)
		decodeProblem(t, rec, http.StatusServiceUnavailable, "server_busy")
		if rec.Header().Get("Retry-After") != "5" {
			t.Fatalf("%s: Retry-After = %q", c.name, rec.Header().Get("Retry-After"))
		}
	}
	// Проверка текущего пароля в профиле — через тот же семафор.
	rec := e.send(http.MethodPost, "/api/v1/me/password",
		`{"currentPassword":"`+testPassword+`","newPassword":"another password 123"}`, withCookie(cookie))
	decodeProblem(t, rec, http.StatusServiceUnavailable, "server_busy")

	<-gate.slots // место освободилось — вход работает
	if rec := e.send(http.MethodPost, "/api/v1/auth/login", loginBody(email, testPassword)); rec.Code != http.StatusOK {
		t.Fatalf("вход после освобождения: %d %s", rec.Code, rec.Body)
	}
}

func TestHashGateContextCanceled(t *testing.T) {
	gate := newHashGate(1, time.Minute)
	gate.slots <- struct{}{}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := gate.run(ctx, func() { t.Fatal("fn выполнилась без места") }); err != context.Canceled {
		t.Fatalf("ошибка %v, ожидалась context.Canceled", err)
	}
}

// --- Потолки -------------------------------------------------------------------

func TestFamilyAccountLimit(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	member := e.addMember(t, u)
	ctx := context.Background()

	// 490 счетов — прямо в БД; архивные и чужие личные тоже считаются.
	if _, err := e.pool.Exec(ctx, `
		INSERT INTO accounts (family_id, owner_user_id, name, type, currency_code, archived_at)
		SELECT $1, CASE WHEN i % 3 = 0 THEN $2::uuid END, 'Счёт ' || i, 'cash', 'RUB',
		       CASE WHEN i % 2 = 0 THEN now() END
		FROM generate_series(1, 490) i`, u.familyID, member.id); err != nil {
		t.Fatal(err)
	}

	// 20 параллельных созданий: пройти должны ровно 10.
	var wg sync.WaitGroup
	codes := make(chan int, 20)
	for i := range 20 {
		wg.Go(func() {
			codes <- e.as(u, http.MethodPost, "/accounts", accountBody("Новый "+strconv.Itoa(i), "shared", 0)).Code
		})
	}
	wg.Wait()
	close(codes)
	created := 0
	for c := range codes {
		switch c {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
		default:
			t.Fatalf("неожиданный статус %d", c)
		}
	}
	if created != 10 {
		t.Fatalf("создано %d счетов, ожидалось 10", created)
	}
	if n := queryInt(t, e.pool, `SELECT count(*) FROM accounts WHERE family_id = $1`, u.familyID); n != maxFamilyAccounts {
		t.Fatalf("счетов в семье %d", n)
	}
	decodeProblem(t, e.as(u, http.MethodPost, "/accounts", accountBody("Ещё", "private", 0)),
		http.StatusConflict, "limit_reached")
}

func TestFamilyCategoryLimit(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	ctx := context.Background()

	have := queryInt(t, e.pool, `SELECT count(*) FROM categories WHERE family_id = $1`, u.familyID)
	if _, err := e.pool.Exec(ctx, `
		INSERT INTO categories (family_id, kind, name, sort_order, archived_at)
		SELECT $1, 'expense', 'Категория ' || i, 100 + i, CASE WHEN i % 2 = 0 THEN now() END
		FROM generate_series(1, $2::integer) i`, u.familyID, maxFamilyCategories-10-have); err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	codes := make(chan int, 20)
	for i := range 20 {
		wg.Go(func() {
			codes <- e.as(u, http.MethodPost, "/categories", createCatBody("income", nil, "Новая "+strconv.Itoa(i))).Code
		})
	}
	wg.Wait()
	close(codes)
	created := 0
	for c := range codes {
		switch c {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
		default:
			t.Fatalf("неожиданный статус %d", c)
		}
	}
	if created != 10 {
		t.Fatalf("создано %d категорий, ожидалось 10", created)
	}
	decodeProblem(t, e.as(u, http.MethodPost, "/categories", createCatBody("expense", nil, "Ещё")),
		http.StatusConflict, "limit_reached")
}

// --- Переполнение (аудит этапа 6, п. 1.2; техдолг №42) -------------------------

// exactBalance — остаток счёта без потери точности: balanceOf читает числа
// как float64, а 2^63 − 1 в float64 не представимо.
func (e authEnv) exactBalance(t *testing.T, u accUser, id string) int64 {
	t.Helper()
	var body struct {
		Items []struct {
			ID      string `json:"id"`
			Balance int64  `json:"balance"`
		} `json:"items"`
	}
	if err := json.Unmarshal(e.as(u, http.MethodGet, "/accounts", "").Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	for _, a := range body.Items {
		if a.ID == id {
			return a.Balance
		}
	}
	t.Fatalf("счёт %s не найден", id)
	return 0
}

// familyScreensOK проверяет, что экраны семьи отвечают 200: список счетов,
// лента с итогами и все три отчёта.
func (e authEnv) familyScreensOK(t *testing.T, u accUser) {
	t.Helper()
	period := "from=2000-01-01&to=2009-12-31"
	today := e.clock.Now().UTC().Format(time.DateOnly)
	recent := "from=" + e.clock.Now().UTC().AddDate(-9, 0, 0).Format(time.DateOnly) + "&to=" + today
	for _, path := range []string{
		"/accounts",
		"/transactions",
		"/transactions/summary",
		"/reports/categories?kind=income&" + period,
		"/reports/categories?kind=income&" + recent,
		"/reports/monthly?" + period,
		"/reports/monthly?" + recent,
		"/reports/balance?" + period,
		"/reports/balance?" + recent,
	} {
		if rec := e.as(u, http.MethodGet, path, ""); rec.Code != http.StatusOK {
			t.Fatalf("GET %s: %d %s", path, rec.Code, rec.Body)
		}
	}
}

// Сценарий аудита: 130 долларовых счетов по 10^15 центов. В рублях это
// 130 × 10^15 × 90 × 1 ≈ 1,2·10^19 копеек > int64 — раньше 500 на баланс.
func TestOverflowManyUSDAccounts(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	e.setRates(t, "USD", map[string]string{"2000-01-01": "90", today: "90"})

	body := `{"name":"USD","type":"card","currency":"USD","visibility":"shared","initialBalance":1000000000000000}`
	for range 130 {
		e.createAccount(t, u, body)
	}
	e.familyScreensOK(t, u)

	var r balanceReport
	e.report(t, u, "balance", "from="+today+"&to="+today, &r)
	if got := r.Items[len(r.Items)-1].Balance; got != math.MaxInt64 {
		t.Fatalf("баланс %d, ожидалось ограничение %d", got, int64(math.MaxInt64))
	}
	// Каждый счёт в рублях — 9·10^16, без ограничения.
	for _, a := range e.listAccounts(t, u) {
		if a["baseBalance"].(float64) != 9e16 {
			t.Fatalf("baseBalance = %v", a["baseBalance"])
		}
	}
}

// Сценарий аудита: «корректировка до 10^15 → удаление → корректировка →
// восстановление» удваивал остаток за пару запросов.
func TestBalanceInvariantAdjustmentCycle(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	id := e.createAccount(t, u, accountBody("Счёт", "shared", 0))["id"].(string)

	adjust := func(balance int64) string {
		t.Helper()
		rec := e.as(u, http.MethodPost, "/accounts/"+id+"/adjust-balance", `{"balance":`+strconv.FormatInt(balance, 10)+`}`)
		if rec.Code != http.StatusOK {
			t.Fatalf("корректировка до %d: %d %s", balance, rec.Code, rec.Body)
		}
		return decodeJSON(t, rec)["transactionId"].(string)
	}
	const limit = maxBalance

	first := adjust(limit)
	if rec := e.as(u, http.MethodDelete, "/transactions/"+first, ""); rec.Code != http.StatusNoContent {
		t.Fatalf("удаление: %d %s", rec.Code, rec.Body)
	}
	adjust(limit)
	// Восстановление дало бы 2·10^15.
	decodeProblem(t, e.as(u, http.MethodPost, "/transactions/"+first+"/restore", ""), http.StatusConflict, "balance_out_of_range")

	// Корректировка вниз (−2·10^15), снова вверх (+2·10^15) и удаление
	// нижней: остаток стал бы 3·10^15.
	down := adjust(-limit)
	adjust(limit)
	decodeProblem(t, e.as(u, http.MethodDelete, "/transactions/"+down, ""), http.StatusConflict, "balance_out_of_range")

	if got := e.balanceOf(t, u, id); got != limit {
		t.Fatalf("остаток %d, ожидался %d", got, limit)
	}
	e.familyScreensOK(t, u)
}

func TestBalanceInvariantTransactions(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	a := e.createAccount(t, u, accountBody("A", "shared", maxBalance-5))["id"].(string)
	b := e.createAccount(t, u, accountBody("B", "shared", maxBalance))["id"].(string)
	salary := e.catID(t, u.familyID, "income", "Зарплата")
	food := e.catID(t, u.familyID, "expense", "Продукты")

	// Создание: доход сверх предела — 409, в пределах — 201.
	decodeProblem(t, e.as(u, http.MethodPost, "/transactions", incomeReq(a, salary, 6, today).json()),
		http.StatusConflict, "balance_out_of_range")
	inc := e.createTxID(t, u, incomeReq(a, salary, 5, today))

	// Перевод на полный счёт B — 409 (счёт зачисления).
	decodeProblem(t, e.as(u, http.MethodPost, "/transactions", transferReq(a, b, 1, today).json()),
		http.StatusConflict, "balance_out_of_range")

	// Правка: перенос дохода на B переполнил бы B.
	decodeProblem(t, e.as(u, http.MethodPut, "/transactions/"+inc, incomeReq(b, salary, 5, today).json()),
		http.StatusConflict, "balance_out_of_range")
	// Правка суммы в пределах — можно.
	if rec := e.as(u, http.MethodPut, "/transactions/"+inc, incomeReq(a, salary, 3, today).json()); rec.Code != http.StatusOK {
		t.Fatalf("правка: %d %s", rec.Code, rec.Body)
	}

	// Удаление расхода поднимает остаток: B = 10^15, расход 7 → 10^15 − 7,
	// доход 7 → 10^15, удалить расход — 10^15 + 7.
	exp := e.createTxID(t, u, expenseReq(b, food, 7, today))
	e.createTxID(t, u, incomeReq(b, salary, 7, today))
	decodeProblem(t, e.as(u, http.MethodDelete, "/transactions/"+exp, ""), http.StatusConflict, "balance_out_of_range")

	// Начальный остаток: A = 10^15 − 2 после правки дохода; +3 к начальному — за предел.
	upd := `{"name":"A","type":"cash","initialBalance":` + strconv.FormatInt(maxBalance-2, 10) + `,"includeInTotal":true,"color":null}`
	decodeProblem(t, e.as(u, http.MethodPut, "/accounts/"+a, upd), http.StatusConflict, "balance_out_of_range")
	upd = `{"name":"A","type":"cash","initialBalance":` + strconv.FormatInt(maxBalance-3, 10) + `,"includeInTotal":true,"color":null}`
	if rec := e.as(u, http.MethodPut, "/accounts/"+a, upd); rec.Code != http.StatusOK {
		t.Fatalf("правка счёта: %d %s", rec.Code, rec.Body)
	}
	if got := e.balanceOf(t, u, a); got != maxBalance {
		t.Fatalf("остаток A %d", got)
	}
}

// Параллельные доходы по счёту у предела: инвариант проверяется под
// блокировкой счёта, поэтому пройти может только один.
func TestBalanceInvariantConcurrent(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	a := e.createAccount(t, u, accountBody("A", "shared", maxBalance-10))["id"].(string)
	salary := e.catID(t, u.familyID, "income", "Зарплата")

	var wg sync.WaitGroup
	codes := make(chan int, 8)
	for range 8 {
		wg.Go(func() {
			codes <- e.as(u, http.MethodPost, "/transactions", incomeReq(a, salary, 10, today).json()).Code
		})
	}
	wg.Wait()
	close(codes)
	created := 0
	for c := range codes {
		switch c {
		case http.StatusCreated:
			created++
		case http.StatusConflict:
		default:
			t.Fatalf("неожиданный статус %d", c)
		}
	}
	if created != 1 || e.balanceOf(t, u, a) != maxBalance {
		t.Fatalf("создано %d, остаток %d", created, e.balanceOf(t, u, a))
	}
}

// Суммы, которые инвариант остатка не ограничивает (итоги за период, остаток
// на прошлую дату) или записанные до него, не дают 500: числа ответа
// ограничены ±(2^63 − 1). Операции на ~5·10^18 вставлены прямо в БД —
// это то же, что ~10^6 предельных операций через API.
func TestOverflowSumsClamped(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	ctx := context.Background()
	acc := e.createAccount(t, u, accountBody("Счёт", "shared", 0))["id"].(string)
	usd := e.createAccount(t, u, usdAccountBody("USD", "shared"))["id"].(string)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	e.setRates(t, "USD", map[string]string{"2000-01-01": "90", today: "90"})
	salary := e.catID(t, u.familyID, "income", "Зарплата")
	food := e.catID(t, u.familyID, "expense", "Продукты")

	const huge = 5_000_000_000_000_000_000
	for _, op := range []struct {
		account string
		kind    string
		cat     string
		amount  int64
		date    string
	}{
		// Остаток на 2005 год — 10^19 (+ в прошлом, − в будущем, сейчас 0).
		{acc, "income", salary, huge, "2001-01-01"},
		{acc, "income", salary, huge, "2001-01-01"},
		{acc, "expense", food, -huge, "2030-01-01"},
		{acc, "expense", food, -huge, "2030-01-01"},
		// Текущий остаток и итог дня — 10^19, сумма дней (Go) — тоже за int64.
		{acc, "income", salary, huge, "2002-01-01"},
		{acc, "income", salary, huge, "2002-01-01"},
		{usd, "income", salary, huge / 100, "2003-01-01"},
		{usd, "income", salary, huge / 100, "2003-01-01"},
		{usd, "income", salary, huge / 100, "2003-01-02"},
	} {
		if _, err := e.pool.Exec(ctx, `
			INSERT INTO transactions (family_id, kind, account_id, amount, category_id, op_date)
			VALUES ($1, $2, $3, $4, $5, $6)`, u.familyID, op.kind, op.account, op.amount, op.cat, op.date); err != nil {
			t.Fatal(err)
		}
	}
	e.familyScreensOK(t, u)

	if got := e.exactBalance(t, u, acc); got != math.MaxInt64 {
		t.Fatalf("остаток %d, ожидалось ограничение", got)
	}
	var sum struct {
		Totals []struct {
			Currency string `json:"currency"`
			Income   int64  `json:"income"`
		} `json:"totals"`
	}
	rec := e.as(u, http.MethodGet, "/transactions/summary", "")
	if err := json.Unmarshal(rec.Body.Bytes(), &sum); err != nil {
		t.Fatal(err)
	}
	for _, tot := range sum.Totals {
		if tot.Currency == "RUB" && tot.Income != math.MaxInt64 {
			t.Fatalf("итог RUB %d", tot.Income)
		}
	}
	var bal balanceReport
	e.report(t, u, "balance", "from=2005-01-01&to=2005-01-01", &bal)
	if bal.Items[0].Balance != math.MaxInt64 {
		t.Fatalf("баланс на 2005 год %d", bal.Items[0].Balance)
	}
	m := e.monthReport(t, u, "from=2003-01-01&to=2003-01-31")
	if m.Items[0].Income != math.MaxInt64 {
		t.Fatalf("доход за январь 2003 %d", m.Items[0].Income)
	}

	// Остаток не поместился в int64 — корректировка не посчитает разницу.
	decodeProblem(t, e.as(u, http.MethodPost, "/accounts/"+acc+"/adjust-balance", `{"balance":100}`),
		http.StatusConflict, "balance_out_of_range")
	// Огромный, но поместившийся остаток корректировкой исправить можно.
	if _, err := e.pool.Exec(ctx, `DELETE FROM transactions WHERE account_id = $1`, acc); err != nil {
		t.Fatal(err)
	}
	if _, err := e.pool.Exec(ctx, `UPDATE accounts SET initial_balance = $2 WHERE id = $1`, acc, int64(huge)); err != nil {
		t.Fatal(err)
	}
	if rec := e.as(u, http.MethodPost, "/accounts/"+acc+"/adjust-balance", `{"balance":100}`); rec.Code != http.StatusOK {
		t.Fatalf("корректировка: %d %s", rec.Code, rec.Body)
	}
	if got := e.exactBalance(t, u, acc); got != 100 {
		t.Fatalf("остаток после корректировки %d", got)
	}
}

// Встречные переводы, правки и корректировки по двум счетам параллельно:
// счета блокируются FOR UPDATE в порядке id одним запросом, поэтому записи
// ждут друг друга, но не взаимоблокируются (deadlock в Postgres дал бы 500).
func TestBalanceLocksNoDeadlock(t *testing.T) {
	e := newAuthEnv(t, Options{})
	u := e.newUser(t)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	a := e.createAccount(t, u, accountBody("A", "shared", 1000))["id"].(string)
	b := e.createAccount(t, u, accountBody("B", "shared", 1000))["id"].(string)
	// Свои операции для каждой правки: правки одной операции со сменой
	// счёта и так идут по очереди (FOR UPDATE её строки).
	var flips []string
	for range 10 {
		flips = append(flips, e.createTxID(t, u, transferReq(a, b, 1, today)))
	}
	ba := e.createTxID(t, u, transferReq(b, a, 1, today))

	var wg sync.WaitGroup
	codes := make(chan string, 50)
	send := func(method, path, body string) {
		wg.Go(func() {
			if rec := e.as(u, method, path, body); rec.Code >= 300 {
				codes <- method + " " + path + ": " + rec.Body.String()
			}
		})
	}
	for i := range 10 {
		send(http.MethodPost, "/transactions", transferReq(a, b, 1, today).json())
		send(http.MethodPost, "/transactions", transferReq(b, a, 1, today).json())
		// Правка разворачивает перевод: старые и новые счета — те же два,
		// но порядок «счёт списания, счёт зачисления» обратный.
		send(http.MethodPut, "/transactions/"+flips[i], transferReq(b, a, 2, today).json())
		send(http.MethodPost, "/accounts/"+a+"/adjust-balance", `{"balance":500}`)
	}
	send(http.MethodDelete, "/transactions/"+ba, "")
	wg.Wait()
	close(codes)
	for c := range codes {
		t.Error(c)
	}
}

// Порядок счетов (PUT /accounts/order) против записи операций: UPDATE
// нескольких строк берёт их в порядке плана (при полном просмотре — в
// физическом), а запись операций — FOR UPDATE в порядке id. Без упорядоченной
// блокировки в ReorderAccounts встречный порядок давал deadlock → 500.
// Индексные просмотры выключены, а счёт A переписан, чтобы физически стоять
// после B: тогда UPDATE берёт B раньше A.
func TestReorderAccountsNoDeadlock(t *testing.T) {
	e := newAuthEnv(t, Options{})
	cfg := e.pool.Config().Copy()
	cfg.ConnConfig.RuntimeParams["enable_indexscan"] = "off"
	cfg.ConnConfig.RuntimeParams["enable_bitmapscan"] = "off"
	pool, err := pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	h, err := NewRouter(discardLogger, pool, Options{Now: e.clock.Now})
	if err != nil {
		t.Fatal(err)
	}
	e.h, e.pool = h, pool

	u := e.newUser(t)
	today := e.clock.Now().UTC().Format(time.DateOnly)
	a := e.createAccount(t, u, accountBody("A", "shared", 1000))["id"].(string)
	b := e.createAccount(t, u, accountBody("B", "shared", 1000))["id"].(string)
	if _, err := pool.Exec(context.Background(), `UPDATE accounts SET name = name WHERE id = $1`, a); err != nil {
		t.Fatal(err)
	}

	var wg sync.WaitGroup
	codes := make(chan string, 60)
	send := func(method, path, body string) {
		wg.Go(func() {
			if rec := e.as(u, method, path, body); rec.Code >= 300 {
				codes <- method + " " + path + ": " + strconv.Itoa(rec.Code)
			}
		})
	}
	for range 15 {
		send(http.MethodPost, "/transactions", transferReq(a, b, 1, today).json())
		send(http.MethodPost, "/accounts/"+b+"/adjust-balance", `{"balance":700}`)
		send(http.MethodPut, "/accounts/order", `{"accountIds":["`+a+`","`+b+`"]}`)
	}
	wg.Wait()
	close(codes)
	for c := range codes {
		t.Error(c)
	}
}
