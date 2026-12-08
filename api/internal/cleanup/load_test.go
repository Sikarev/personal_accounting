//go:build load

// Нагрузочный замер чистки на большом хвосте (техдолг №64, docs/load-testing.md).
// Тег сборки load: в обычный go test ./... не входит — заполнение сотен тысяч
// строк занимает десятки секунд.
//
//	go test -tags load -run TestCleanLargeTail -v ./internal/cleanup
package cleanup

import (
	"context"
	"testing"
	"time"

	"personal-accounting/api/internal/db/dbgen"
	"personal-accounting/api/internal/testdb"
)

// TestCleanLargeTail заполняет sessions и email_tokens хвостом просроченных
// строк (вперемешку с живыми, как бывает в жизни: строки вставлялись по
// времени создания) и замеряет один проход чистки. Рост времени, близкий
// к линейному по размеру хвоста, — признак, что пакеты не перечитывают
// удалённое; квадратичный — что перечитывают.
func TestCleanLargeTail(t *testing.T) {
	pool := testdb.Pool(t)
	ctx := context.Background()
	user := newUser(t, pool)
	now := time.Now().UTC()
	c := New(pool, discard, Options{Now: func() time.Time { return now }})

	for _, n := range []int{100_000, 200_000, 400_000} {
		for _, q := range []string{`TRUNCATE sessions`, `TRUNCATE email_tokens`} {
			if _, err := pool.Exec(ctx, q); err != nil {
				t.Fatal(err)
			}
		}
		// Каждая 10-я строка — живая: сессия ещё действует, токен не использован
		// и не истёк. sha256 от номера строки — уникальный token_hash без pgcrypto.
		if _, err := pool.Exec(ctx, `
			INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
			SELECT sha256(('s' || i)::bytea), $1,
			       CASE WHEN i % 10 = 0 THEN $3::timestamptz + interval '1 day'
			            ELSE $3::timestamptz - interval '1 day' END,
			       $3::timestamptz - interval '60 days' + i * interval '1 second'
			FROM generate_series(1, $2::integer) AS i`, user, n, now); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
			INSERT INTO email_tokens (token_hash, user_id, purpose, email, expires_at, used_at)
			SELECT sha256(('t' || i)::bytea), $1, 'verify_email', 'x@example.com',
			       CASE WHEN i % 10 = 0 THEN $3::timestamptz + interval '1 day'
			            ELSE $3::timestamptz - interval '1 day' END,
			       CASE WHEN i % 20 = 1 THEN $3::timestamptz - interval '1 hour' END
			FROM generate_series(1, $2::integer) AS i`, user, n, now); err != nil {
			t.Fatal(err)
		}
		// Как после автоочистки: карта видимости и статистика актуальны.
		if _, err := pool.Exec(ctx, `VACUUM ANALYZE sessions, email_tokens`); err != nil {
			t.Fatal(err)
		}

		// Проход как у Clean, но с замером каждого пакета: если пакеты
		// перечитывают удалённое, последние заметно дольше первых.
		var res Result
		var batches []time.Duration
		timed := func(del func() (int64, error)) func() (int64, error) {
			return func() (int64, error) {
				t0 := time.Now()
				n, err := del()
				batches = append(batches, time.Since(t0))
				return n, err
			}
		}
		started := time.Now()
		var err error
		if res.Sessions, err = c.deleteBatches(ctx, timed(func() (int64, error) {
			return c.queries.DeleteExpiredSessions(ctx, dbgen.DeleteExpiredSessionsParams{Now: now, BatchSize: c.batchSize})
		})); err != nil {
			t.Fatal(err)
		}
		sessionBatches := len(batches)
		if res.EmailTokens, err = c.deleteBatches(ctx, timed(func() (int64, error) {
			return c.queries.DeleteStaleEmailTokens(ctx, dbgen.DeleteStaleEmailTokensParams{Now: now, BatchSize: c.batchSize})
		})); err != nil {
			t.Fatal(err)
		}
		elapsed := time.Since(started)
		live := int64(n / 10)
		if res.Sessions != int64(n)-live || res.EmailTokens != int64(n)-live {
			t.Fatalf("n=%d: удалено %+v, ждали по %d", n, res, int64(n)-live)
		}
		var left int64
		if err := pool.QueryRow(ctx,
			`SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM email_tokens)`).Scan(&left); err != nil {
			t.Fatal(err)
		}
		if left != 2*live {
			t.Fatalf("n=%d: осталось %d строк, ждали %d живых", n, left, 2*live)
		}
		t.Logf("хвост %d + %d строк: проход %s (%.1f мкс на строку); пакет sessions: первые 5 — %s, последние 5 — %s",
			n, n, elapsed.Round(time.Millisecond), float64(elapsed.Microseconds())/float64(res.Sessions+res.EmailTokens),
			avg(batches[:5]), avg(batches[sessionBatches-5:sessionBatches]))
	}
}

// avg — среднее, округлённое до 0,1 мс.
func avg(d []time.Duration) time.Duration {
	var sum time.Duration
	for _, x := range d {
		sum += x
	}
	return (sum / time.Duration(len(d))).Round(100 * time.Microsecond)
}
