package cleanup

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"log/slog"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"personal-accounting/api/internal/db/dbgen"
	"personal-accounting/api/internal/testdb"
)

func TestMain(m *testing.M) { testdb.Main(m) }

var discard = slog.New(slog.DiscardHandler)

func newUser(t *testing.T, pool *pgxpool.Pool) uuid.UUID {
	t.Helper()
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	id, err := dbgen.New(pool).CreateUser(context.Background(), dbgen.CreateUserParams{
		Email: "cleanup-" + hex.EncodeToString(b) + "@example.com", Name: "Иван", Timezone: "Europe/Moscow",
	})
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func randomHash() []byte {
	b := make([]byte, 32)
	_, _ = rand.Read(b)
	return b
}

func addSession(t *testing.T, pool *pgxpool.Pool, user uuid.UUID, expires time.Time) []byte {
	t.Helper()
	h := randomHash()
	if _, err := pool.Exec(context.Background(),
		`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`, h, user, expires); err != nil {
		t.Fatal(err)
	}
	return h
}

func addToken(t *testing.T, pool *pgxpool.Pool, user uuid.UUID, purpose string, expires time.Time, used *time.Time) []byte {
	t.Helper()
	h := randomHash()
	if _, err := pool.Exec(context.Background(),
		`INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at, used_at) VALUES ($1, $2, $3, 'x@example.com', $4, $5)`,
		h, user, purpose, expires, used); err != nil {
		t.Fatal(err)
	}
	return h
}

func exists(t *testing.T, pool *pgxpool.Pool, table string, hash []byte) bool {
	t.Helper()
	var ok bool
	// Имя таблицы — из кода теста, не из ввода.
	if err := pool.QueryRow(context.Background(),
		`SELECT EXISTS (SELECT 1 FROM `+table+` WHERE token_hash = $1)`, hash).Scan(&ok); err != nil {
		t.Fatal(err)
	}
	return ok
}

// Чистка удаляет только просроченные сессии и просроченные или использованные
// токены, пакетами (здесь по 2 строки — проверяется и цикл по пакетам);
// живые строки остаются.
func TestCleanDeletesOnlyStale(t *testing.T) {
	pool := testdb.Pool(t)
	now := time.Now().UTC().Truncate(time.Microsecond)
	c := New(pool, discard, Options{Now: func() time.Time { return now }, BatchSize: 2})
	// Сначала — хвост других тестов пакета (общая БД), чтобы счёт ниже был точным.
	if _, err := c.Clean(context.Background()); err != nil {
		t.Fatal(err)
	}
	a, b := newUser(t, pool), newUser(t, pool)

	var expiredSessions [][]byte
	for i := range 5 {
		expiredSessions = append(expiredSessions, addSession(t, pool, a, now.Add(-time.Duration(i+1)*time.Hour)))
	}
	// Ровно «сейчас» — уже просрочена: loadSession считает так же (!now.Before).
	expiredSessions = append(expiredSessions, addSession(t, pool, b, now))
	liveSessions := [][]byte{
		addSession(t, pool, a, now.Add(time.Microsecond)),
		addSession(t, pool, b, now.Add(30*24*time.Hour)),
	}

	usedAt := now.Add(-time.Minute)
	staleTokens := [][]byte{
		addToken(t, pool, a, "verify_email", now.Add(-time.Hour), nil),      // просрочен
		addToken(t, pool, a, "reset_password", now.Add(time.Hour), &usedAt), // использован, срок не вышел
		addToken(t, pool, b, "change_email", now, nil),                      // ровно «сейчас»
	}
	liveTokens := [][]byte{
		addToken(t, pool, b, "verify_email", now.Add(24*time.Hour), nil),
		addToken(t, pool, a, "change_email", now.Add(time.Microsecond), nil),
	}

	res, err := c.Clean(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if res != (Result{Sessions: 6, EmailTokens: 3}) {
		t.Fatalf("удалено: %+v", res)
	}
	for _, h := range expiredSessions {
		if exists(t, pool, "sessions", h) {
			t.Error("просроченная сессия осталась")
		}
	}
	for _, h := range liveSessions {
		if !exists(t, pool, "sessions", h) {
			t.Error("живая сессия удалена")
		}
	}
	for _, h := range staleTokens {
		if exists(t, pool, "email_tokens", h) {
			t.Error("просроченный или использованный токен остался")
		}
	}
	for _, h := range liveTokens {
		if !exists(t, pool, "email_tokens", h) {
			t.Error("действующий токен удалён")
		}
	}

	// Повторный проход ничего не находит.
	if res, err := c.Clean(context.Background()); err != nil || res != (Result{}) {
		t.Fatalf("повтор: %+v, %v", res, err)
	}
}

// Строку, которую держит чужая транзакция (погашение токена, продление
// сессии, чистка в другом экземпляре API), чистка пропускает, не дожидаясь,
// и удаляет в следующий проход. Счётчики — «не меньше»: в БД пакета
// могут остаться строки предыдущих тестов, истёкшие к этому моменту.
func TestCleanSkipsLockedRows(t *testing.T) {
	pool := testdb.Pool(t)
	ctx := context.Background()
	now := time.Now().UTC()
	c := New(pool, discard, Options{Now: func() time.Time { return now }})
	u := newUser(t, pool)
	locked := addSession(t, pool, u, now.Add(-time.Hour))
	free := addSession(t, pool, u, now.Add(-time.Hour))

	tx, err := pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if _, err := tx.Exec(ctx, `SELECT 1 FROM sessions WHERE token_hash = $1 FOR UPDATE`, locked); err != nil {
		t.Fatal(err)
	}

	cleanCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	res, err := c.Clean(cleanCtx)
	if err != nil {
		t.Fatal(err) // при ожидании блокировки здесь был бы таймаут
	}
	if res.Sessions < 1 || exists(t, pool, "sessions", free) || !exists(t, pool, "sessions", locked) {
		t.Fatalf("удалено %+v", res)
	}

	if err := tx.Rollback(ctx); err != nil {
		t.Fatal(err)
	}
	if res, err := c.Clean(ctx); err != nil || res.Sessions < 1 || exists(t, pool, "sessions", locked) {
		t.Fatalf("после снятия блокировки: %+v, %v", res, err)
	}
}

// syncBuffer — буфер лога, безопасный для записи из горутины Run и чтения из теста.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

// Run чистит сразу при запуске, пишет итог в лог и выходит по отмене контекста.
func TestRunCleansAtStartAndStops(t *testing.T) {
	pool := testdb.Pool(t)
	var logBuf syncBuffer
	logger := slog.New(slog.NewJSONHandler(&logBuf, nil))
	now := time.Now().UTC()
	u := newUser(t, pool)
	expired := addSession(t, pool, u, now.Add(-time.Hour))

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		New(pool, logger, Options{}).Run(ctx, time.Hour)
	}()

	deadline := time.Now().Add(5 * time.Second)
	for !strings.Contains(logBuf.String(), "cleanup: done") {
		if time.Now().After(deadline) {
			t.Fatalf("первый проход не завершился:\n%s", logBuf.String())
		}
		time.Sleep(10 * time.Millisecond)
	}
	if exists(t, pool, "sessions", expired) {
		t.Fatal("просроченная сессия не удалена")
	}

	cancel()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("Run не остановился после отмены контекста")
	}
}
