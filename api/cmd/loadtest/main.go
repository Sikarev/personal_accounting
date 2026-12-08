// Команда loadtest — нагрузочная проверка запущенного API (docs/load-testing.md).
//
//	go run ./cmd/loadtest -api http://localhost:8102 -users a@example.com,b@example.com [-n 200] [-c 1,10]
//	go run ./cmd/loadtest -api http://localhost:8102 -users a@example.com -logins 50
//
// Первая форма входит под каждым пользователем и замеряет задержку типовых
// запросов (лента, итоги, defaults, создание и правка операции, отчёты,
// экспорт CSV) при каждой степени параллельности из -c: n запросов на
// сценарий, поток w работает от имени пользователя w % len(users). Печатает
// таблицу p50/p95/p99 в Markdown. Созданные операции в конце удаляются.
//
// Вторая форма — одна волна из N одновременных входов первого пользователя:
// как ведёт себя семафор расчёта хеша пароля (503 server_busy, Retry-After)
// и сколько длится вход. Память процесса API смотрят снаружи (см. документ).
//
// Каждый вход идёт со своим X-Forwarded-For (10.x.y.z): если API запущен
// с TRUSTED_PROXIES=127.0.0.1/32,::1/128, лимиты частоты по IP (20 входов
// в минуту) у каждого запроса свои и замер в них не упирается. Без этой
// настройки адрес у всех один — 429 печатаются как ошибки.
//
// Новых зависимостей нет: net/http и горутины.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math/rand/v2"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os"
	"os/signal"
	"slices"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type options struct {
	api      string
	users    []string
	password string
	n        int
	conc     []int
	warmup   int
	logins   int
	only     string
}

func main() {
	if err := run(os.Args[1:], os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "loadtest:", err)
		os.Exit(1)
	}
}

func parseFlags(args []string) (options, error) {
	var o options
	var users, conc string
	fs := flag.NewFlagSet("loadtest", flag.ContinueOnError)
	fs.StringVar(&o.api, "api", "http://localhost:8080", "адрес запущенного API")
	fs.StringVar(&users, "users", "", "e-mail пользователей через запятую (например, владельцы семей devseed)")
	fs.StringVar(&o.password, "password", "devseed-password", "общий пароль пользователей")
	fs.IntVar(&o.n, "n", 200, "запросов на сценарий при каждой степени параллельности")
	fs.StringVar(&conc, "c", "1,10", "степени параллельности через запятую")
	fs.IntVar(&o.warmup, "warmup", 5, "запросов прогрева на сценарий (не входят в замер)")
	fs.IntVar(&o.logins, "logins", 0, "вместо замера сценариев — волна из N одновременных входов")
	fs.StringVar(&o.only, "only", "", "только сценарии, в имени которых есть эта подстрока")
	if err := fs.Parse(args); err != nil {
		return o, err
	}
	if fs.NArg() > 0 {
		return o, fmt.Errorf("лишние аргументы: %v", fs.Args())
	}
	for _, u := range strings.Split(users, ",") {
		if u = strings.TrimSpace(u); u != "" {
			o.users = append(o.users, u)
		}
	}
	if len(o.users) == 0 {
		return o, errors.New("-users: нужен хотя бы один e-mail")
	}
	for _, s := range strings.Split(conc, ",") {
		c, err := strconv.Atoi(strings.TrimSpace(s))
		if err != nil || c < 1 || c > 1000 {
			return o, fmt.Errorf("-c: целые от 1 до 1000 через запятую, получено %q", conc)
		}
		o.conc = append(o.conc, c)
	}
	if o.n < 1 || o.warmup < 0 || o.logins < 0 {
		return o, errors.New("-n ≥ 1, -warmup ≥ 0, -logins ≥ 0")
	}
	u, err := url.Parse(o.api)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return o, fmt.Errorf("-api: нужен адрес вида http://localhost:8102, получено %q", o.api)
	}
	o.api = strings.TrimRight(o.api, "/")
	return o, nil
}

func run(args []string, out io.Writer) error {
	o, err := parseFlags(args)
	if errors.Is(err, flag.ErrHelp) {
		return nil
	}
	if err != nil {
		return err
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Второй октет адреса — случайное: повторный запуск в ту же минуту не
	// попадает в счётчики лимитов прошлого.
	ipNet := 1 + rand.IntN(250)
	if o.logins > 0 {
		return loginWave(ctx, o, ipNet, out)
	}

	users := make([]*user, len(o.users))
	for i, email := range o.users {
		if users[i], err = prepareUser(ctx, o, email, fakeIP(ipNet, i)); err != nil {
			return fmt.Errorf("%s: %w", email, err)
		}
	}
	defer func() {
		// Удаляем созданные операции, чтобы семья осталась ~того же размера.
		// Контекст свой: после Ctrl+C тоже нужно убрать за собой.
		cctx, cancel := context.WithTimeout(context.Background(), time.Minute)
		defer cancel()
		deleted := 0
		for _, u := range users {
			for _, id := range u.created {
				if _, err := u.do(cctx, http.MethodDelete, "/transactions/"+id, nil, nil); err == nil {
					deleted++
				}
			}
		}
		fmt.Fprintf(out, "\nсозданных операций удалено: %d\n", deleted)
	}()

	fmt.Fprintf(out, "API %s, пользователей %d, n=%d на сценарий, прогрев %d\n\n", o.api, len(users), o.n, o.warmup)
	fmt.Fprintln(out, "| Запрос | c | p50, мс | p95, мс | p99, мс | max, мс | ошибки |")
	fmt.Fprintln(out, "|---|---:|---:|---:|---:|---:|---:|")
	for _, sc := range scenarios() {
		if o.only != "" && !strings.Contains(sc.name, o.only) {
			continue
		}
		for _, c := range o.conc {
			if sc.maxConc > 0 {
				c = min(c, sc.maxConc)
			}
			res, err := measure(ctx, users, sc, c, o.n, o.warmup)
			if err != nil {
				return err
			}
			fmt.Fprintf(out, "| %s | %d | %s | %s | %s | %s | %s |\n", sc.name, c,
				ms(res.percentile(50)), ms(res.percentile(95)), ms(res.percentile(99)), ms(res.max()), res.errorsText())
		}
	}
	return nil
}

// fakeIP — адрес клиента для X-Forwarded-For: 10.net.(i/250).(i%250+1).
func fakeIP(net, i int) string {
	return fmt.Sprintf("10.%d.%d.%d", net, i/250, i%250+1)
}

func ms(d time.Duration) string {
	return strconv.FormatFloat(float64(d.Microseconds())/1000, 'f', 1, 64)
}

// user — вошедший пользователь и данные для сценариев.
type user struct {
	api    string
	http   *http.Client
	ip     string
	userID string

	cardID     string // общий рублёвый счёт для фильтра и создания операций
	categoryID string // категория расхода верхнего уровня
	cursor2    string // курсор второй страницы ленты
	cursorDeep string // курсор 21-й страницы (~1000-я операция)

	mu      sync.Mutex
	created []string // id созданных операций (для PUT и удаления в конце)
	next    int      // какую из созданных править следующей
}

// do отправляет запрос к /api/v1+path и читает ответ целиком (время чтения
// входит в замер — для экспорта это и есть «время целиком»). Возвращает
// код ответа; не 2xx — ошибка с телом.
func (u *user) do(ctx context.Context, method, path string, body, out any) (int, error) {
	var reader io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			return 0, err
		}
		reader = bytes.NewReader(b)
	}
	req, err := http.NewRequestWithContext(ctx, method, u.api+"/api/v1"+path, reader)
	if err != nil {
		return 0, err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	// Как запрос фронта того же origin: проходит CSRF-защиту API.
	req.Header.Set("Sec-Fetch-Site", "same-origin")
	req.Header.Set("X-Forwarded-For", u.ip)
	resp, err := u.http.Do(req)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return resp.StatusCode, err
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		return resp.StatusCode, fmt.Errorf("%s %s: %s: %s", method, path, resp.Status, bytes.TrimSpace(data))
	}
	if out != nil {
		if err := json.Unmarshal(data, out); err != nil {
			return resp.StatusCode, fmt.Errorf("%s %s: разбор ответа: %w", method, path, err)
		}
	}
	return resp.StatusCode, nil
}

func newUser(api, ip string) (*user, error) {
	jar, err := cookiejar.New(nil)
	if err != nil {
		return nil, err
	}
	// Пул соединений побольше умолчания (2 на хост): при c = 10 потоки одного
	// пользователя не должны каждый раз открывать новое соединение.
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.MaxIdleConnsPerHost = 100
	return &user{api: api, ip: ip, http: &http.Client{Jar: jar, Transport: tr, Timeout: 2 * time.Minute}}, nil
}

// prepareUser входит и собирает id счёта, категории и курсоры ленты.
func prepareUser(ctx context.Context, o options, email, ip string) (*user, error) {
	u, err := newUser(o.api, ip)
	if err != nil {
		return nil, err
	}
	if _, err := u.do(ctx, http.MethodPost, "/auth/login",
		map[string]string{"email": email, "password": o.password}, nil); err != nil {
		return nil, err
	}
	var me struct {
		User struct {
			ID string `json:"id"`
		} `json:"user"`
	}
	if _, err := u.do(ctx, http.MethodGet, "/me", nil, &me); err != nil {
		return nil, err
	}
	u.userID = me.User.ID

	var accounts struct {
		Items []struct {
			ID         string  `json:"id"`
			Currency   string  `json:"currency"`
			Visibility string  `json:"visibility"`
			ArchivedAt *string `json:"archivedAt"`
		} `json:"items"`
	}
	if _, err := u.do(ctx, http.MethodGet, "/accounts", nil, &accounts); err != nil {
		return nil, err
	}
	for _, a := range accounts.Items {
		if a.Currency == "RUB" && a.Visibility == "shared" && a.ArchivedAt == nil {
			u.cardID = a.ID
			break
		}
	}
	var categories struct {
		Items []struct {
			ID         string  `json:"id"`
			Kind       string  `json:"kind"`
			ParentID   *string `json:"parentId"`
			ArchivedAt *string `json:"archivedAt"`
		} `json:"items"`
	}
	if _, err := u.do(ctx, http.MethodGet, "/categories", nil, &categories); err != nil {
		return nil, err
	}
	for _, c := range categories.Items {
		if c.Kind == "expense" && c.ParentID == nil && c.ArchivedAt == nil {
			u.categoryID = c.ID
			break
		}
	}
	if u.cardID == "" || u.categoryID == "" {
		return nil, errors.New("нет общего рублёвого счёта или категории расхода (семья devseed?)")
	}

	// Курсоры: второй страницы и 21-й (лента по 50).
	cursor := ""
	for page := 1; page <= 20; page++ {
		var list struct {
			NextCursor *string `json:"nextCursor"`
		}
		path := "/transactions"
		if cursor != "" {
			path += "?cursor=" + url.QueryEscape(cursor)
		}
		if _, err := u.do(ctx, http.MethodGet, path, nil, &list); err != nil {
			return nil, err
		}
		if list.NextCursor == nil {
			break
		}
		cursor = *list.NextCursor
		if page == 1 {
			u.cursor2 = cursor
		}
		u.cursorDeep = cursor
	}
	if u.cursor2 == "" {
		return nil, errors.New("в ленте одна страница — для замера нужны тысячи операций (devseed -ops)")
	}
	return u, nil
}

// scenario — типовой запрос. call выполняет i-й запрос от имени u.
type scenario struct {
	name string
	call func(ctx context.Context, u *user, i int) (int, error)
	// maxConc — предел параллельности сценария (0 — без предела).
	maxConc int
}

func get(path func(u *user) string) func(ctx context.Context, u *user, i int) (int, error) {
	return func(ctx context.Context, u *user, _ int) (int, error) {
		return u.do(ctx, http.MethodGet, path(u), nil, nil)
	}
}

func scenarios() []scenario {
	today := time.Now()
	day := func(t time.Time) string { return t.Format(time.DateOnly) }
	month := "from=" + day(today.AddDate(0, 0, -30)) + "&to=" + day(today)
	year := "from=" + day(today.AddDate(-1, 0, 1)) + "&to=" + day(today)
	static := func(p string) func(*user) string { return func(*user) string { return p } }

	txBody := func(u *user, i int) map[string]any {
		return map[string]any{
			"kind": "expense", "accountId": u.cardID, "categoryId": u.categoryID,
			"amount": 100 + i, "date": day(today), "comment": "loadtest " + strconv.Itoa(i),
		}
	}
	return []scenario{
		{name: "GET /me", call: get(static("/me"))},
		{name: "GET /accounts", call: get(static("/accounts"))},
		{name: "лента: первая страница", call: get(static("/transactions"))},
		{name: "лента: вторая страница (курсор)", call: get(func(u *user) string { return "/transactions?cursor=" + url.QueryEscape(u.cursor2) })},
		{name: "лента: 21-я страница (курсор)", call: get(func(u *user) string { return "/transactions?cursor=" + url.QueryEscape(u.cursorDeep) })},
		{name: "лента: расходы счёта за год", call: get(func(u *user) string {
			return "/transactions?kind=expense&accountId=" + u.cardID + "&" + year
		})},
		{name: "лента: категория (с подкатегориями)", call: get(func(u *user) string { return "/transactions?categoryId=" + u.categoryID })},
		{name: "лента: поиск по комментарию", call: get(static("/transactions?q=" + url.QueryEscape("пятёрочка")))},
		{name: "итоги: за всё время", call: get(static("/transactions/summary"))},
		{name: "итоги: за месяц", call: get(static("/transactions/summary?" + month))},
		{name: "итоги: поиск по комментарию", call: get(static("/transactions/summary?q=" + url.QueryEscape("пятёрочка")))},
		{name: "defaults", call: get(static("/transactions/defaults"))},
		{name: "POST /transactions", call: func(ctx context.Context, u *user, i int) (int, error) {
			var tx struct {
				ID string `json:"id"`
			}
			code, err := u.do(ctx, http.MethodPost, "/transactions", txBody(u, i), &tx)
			if err == nil {
				u.mu.Lock()
				u.created = append(u.created, tx.ID)
				u.mu.Unlock()
			}
			return code, err
		}},
		{name: "PUT /transactions/{id}", call: func(ctx context.Context, u *user, i int) (int, error) {
			u.mu.Lock()
			if len(u.created) == 0 {
				u.mu.Unlock()
				return 0, errors.New("нет созданных операций для правки (сценарий POST отфильтрован?)")
			}
			id := u.created[u.next%len(u.created)]
			u.next++
			u.mu.Unlock()
			return u.do(ctx, http.MethodPut, "/transactions/"+id, txBody(u, i+1), nil)
		}},
		{name: "отчёт по категориям: месяц", call: get(static("/reports/categories?kind=expense&" + month))},
		{name: "отчёт по категориям: год", call: get(static("/reports/categories?kind=expense&" + year))},
		{name: "отчёт по месяцам: месяц", call: get(static("/reports/monthly?" + month))},
		{name: "отчёт по месяцам: год", call: get(static("/reports/monthly?" + year))},
		{name: "отчёт «Баланс»: месяц (по дням)", call: get(static("/reports/balance?" + month))},
		{name: "отчёт «Баланс»: год (по месяцам)", call: get(static("/reports/balance?" + year))},
		// Выгрузок одновременно — не больше половины MaxConns пула БД (по
		// умолчанию пул — max(4, NumCPU)), лишние получают 429: это лимит, а не
		// медленный ответ. Поэтому экспорт меряется не больше чем в 4 потока.
		{name: "экспорт CSV: всё время", call: get(static("/export/transactions")), maxConc: 4},
	}
}

// result — задержки удачных запросов и коды неудачных.
type result struct {
	durations []time.Duration // по возрастанию после measure
	errors    map[int]int     // код ответа (0 — сеть) → число
	firstErr  error
}

// percentile — ближайший ранг: наименьшее значение, не меньше которого
// p % замеров. Пусто — 0.
func (r *result) percentile(p float64) time.Duration {
	n := len(r.durations)
	if n == 0 {
		return 0
	}
	k := int(float64(n)*p/100+0.999999) - 1
	return r.durations[min(max(k, 0), n-1)]
}

func (r *result) max() time.Duration {
	if len(r.durations) == 0 {
		return 0
	}
	return r.durations[len(r.durations)-1]
}

func (r *result) errorsText() string {
	if len(r.errors) == 0 {
		return "0"
	}
	var parts []string
	for code, n := range r.errors {
		parts = append(parts, fmt.Sprintf("%d×%d", n, code))
	}
	return strings.Join(parts, ", ")
}

// measure выполняет warmup + n запросов сценария в c потоков.
func measure(ctx context.Context, users []*user, sc scenario, c, n, warmup int) (*result, error) {
	for i := range warmup {
		_, _ = sc.call(ctx, users[i%len(users)], -1-i)
	}
	res := &result{errors: map[int]int{}}
	var mu sync.Mutex
	jobs := make(chan int)
	var wg sync.WaitGroup
	for w := range c {
		u := users[w%len(users)]
		wg.Go(func() {
			for i := range jobs {
				start := time.Now()
				code, err := sc.call(ctx, u, i)
				d := time.Since(start)
				mu.Lock()
				if err != nil {
					res.errors[code]++
					if res.firstErr == nil {
						res.firstErr = err
					}
				} else {
					res.durations = append(res.durations, d)
				}
				mu.Unlock()
			}
		})
	}
	for i := range n {
		select {
		case jobs <- i:
		case <-ctx.Done():
		}
	}
	close(jobs)
	wg.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	slices.Sort(res.durations)
	if res.firstErr != nil {
		fmt.Fprintf(os.Stderr, "%s (c=%d): первая ошибка: %v\n", sc.name, c, res.firstErr)
	}
	return res, nil
}

// loginWave — n одновременных входов первого пользователя, каждый со своим
// адресом: проверка семафора расчёта хеша (docs/api.md, «Одновременные
// расчёты хеша пароля»).
func loginWave(ctx context.Context, o options, ipNet int, out io.Writer) error {
	type outcome struct {
		code       int
		retryAfter string
		d          time.Duration
		err        error
	}
	outcomes := make([]outcome, o.logins)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range o.logins {
		u, err := newUser(o.api, fakeIP(ipNet, i))
		if err != nil {
			return err
		}
		wg.Go(func() {
			body, _ := json.Marshal(map[string]string{"email": o.users[0], "password": o.password})
			req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.api+"/api/v1/auth/login", bytes.NewReader(body))
			if err != nil {
				return
			}
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("Sec-Fetch-Site", "same-origin")
			req.Header.Set("X-Forwarded-For", u.ip)
			<-start // все запросы уходят разом
			t := time.Now()
			resp, err := u.http.Do(req)
			if err != nil {
				outcomes[i] = outcome{d: time.Since(t), err: err}
				return
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			outcomes[i] = outcome{code: resp.StatusCode, retryAfter: resp.Header.Get("Retry-After"), d: time.Since(t)}
		})
	}
	began := time.Now()
	close(start)
	wg.Wait()
	total := time.Since(began)

	byCode := map[int]*result{}
	retryAfter := map[string]int{}
	var netErr error
	for _, oc := range outcomes {
		if oc.err != nil && netErr == nil {
			netErr = oc.err
		}
		r := byCode[oc.code]
		if r == nil {
			r = &result{}
			byCode[oc.code] = r
		}
		r.durations = append(r.durations, oc.d)
		if oc.retryAfter != "" {
			retryAfter[oc.retryAfter]++
		}
	}
	fmt.Fprintf(out, "волна из %d входов: вся волна %s\n\n", o.logins, total.Round(time.Millisecond))
	fmt.Fprintln(out, "| Ответ | число | p50, мс | p95, мс | max, мс |")
	fmt.Fprintln(out, "|---|---:|---:|---:|---:|")
	for code, r := range byCode {
		slices.Sort(r.durations)
		name := strconv.Itoa(code)
		if code == 0 {
			name = "нет ответа"
		}
		fmt.Fprintf(out, "| %s | %d | %s | %s | %s |\n", name, len(r.durations),
			ms(r.percentile(50)), ms(r.percentile(95)), ms(r.max()))
	}
	if len(retryAfter) > 0 {
		fmt.Fprintf(out, "\nRetry-After: %v\n", retryAfter)
	}
	if netErr != nil {
		// Обычно это клиент или ОС (очередь соединений, лимит сокетов), а не API.
		fmt.Fprintf(out, "\nпервая сетевая ошибка: %v\n", netErr)
	}
	return nil
}
