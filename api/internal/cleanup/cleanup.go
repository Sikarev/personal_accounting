// Package cleanup периодически удаляет из БД то, что больше не действует:
// просроченные сессии и просроченные или использованные токены писем
// (docs/data-model.md, «Чистка служебных таблиц»).
//
// Без чистки просроченная сессия удалялась только при обращении к ней,
// а токен письма — при следующем письме того же назначения: строки
// брошенных браузеров и неоткрытых писем копились бы вечно.
package cleanup

import (
	"context"
	"fmt"
	"log/slog"
	"runtime/debug"
	"time"

	"personal-accounting/api/internal/db/dbgen"
)

const (
	// DefaultInterval — как часто фоновый цикл чистит таблицы. Спешить
	// некуда: просроченная строка и так ничего не даёт, чистка только
	// не даёт таблицам расти.
	DefaultInterval = 6 * time.Hour
	// DefaultBatchSize — сколько строк удаляет один запрос. Каждый запрос —
	// своя короткая транзакция: блокировки не держатся долго, а удаление
	// миллиона накопившихся строк не превращается в одну огромную транзакцию.
	DefaultBatchSize = 1000
	// runTimeout — предел на один проход в фоне: зависшая БД не должна
	// остановить цикл навсегда.
	runTimeout = 10 * time.Minute
)

// Result — сколько строк удалено за проход.
type Result struct {
	Sessions    int64
	EmailTokens int64
}

// Cleaner удаляет просроченные строки.
type Cleaner struct {
	queries   *dbgen.Queries
	logger    *slog.Logger
	now       func() time.Time
	batchSize int32
}

// Options — необязательные настройки. Нулевые значения — умолчания.
type Options struct {
	Now       func() time.Time // часы; подменяются в тестах
	BatchSize int32            // по умолчанию DefaultBatchSize
}

// New создаёт чистку. db — пул соединений: каждый пакет удаления должен
// коммититься сам, поэтому транзакция сюда не подходит.
func New(db dbgen.DBTX, logger *slog.Logger, opts Options) *Cleaner {
	c := &Cleaner{queries: dbgen.New(db), logger: logger, now: opts.Now, batchSize: opts.BatchSize}
	if c.now == nil {
		c.now = time.Now
	}
	if c.batchSize <= 0 {
		c.batchSize = DefaultBatchSize
	}
	return c
}

// Clean выполняет один проход: удаляет пакетами, пока очередной пакет
// не окажется неполным. Момент «сейчас» фиксируется в начале прохода —
// строки, истекающие во время чистки, дождутся следующего.
//
// Несколько экземпляров API могут чистить одновременно: запросы пропускают
// заблокированные строки (SKIP LOCKED), а удаление идемпотентно, поэтому
// общая блокировка (advisory lock) не нужна — в худшем случае оба сделают
// часть работы.
func (c *Cleaner) Clean(ctx context.Context) (Result, error) {
	now := c.now()
	var res Result
	var err error
	if res.Sessions, err = c.deleteBatches(ctx, func() (int64, error) {
		return c.queries.DeleteExpiredSessions(ctx, dbgen.DeleteExpiredSessionsParams{Now: now, BatchSize: c.batchSize})
	}); err != nil {
		return res, fmt.Errorf("delete expired sessions: %w", err)
	}
	if res.EmailTokens, err = c.deleteBatches(ctx, func() (int64, error) {
		return c.queries.DeleteStaleEmailTokens(ctx, dbgen.DeleteStaleEmailTokensParams{Now: now, BatchSize: c.batchSize})
	}); err != nil {
		return res, fmt.Errorf("delete stale email tokens: %w", err)
	}
	return res, nil
}

// deleteBatches вызывает del, пока он удаляет полный пакет, и возвращает
// сумму удалённого. Неполный пакет значит, что подходящих строк не осталось
// (или остались только заблокированные другими — их удалит следующий проход).
func (c *Cleaner) deleteBatches(ctx context.Context, del func() (int64, error)) (int64, error) {
	var total int64
	for {
		n, err := del()
		total += n
		if err != nil {
			return total, err
		}
		if n < int64(c.batchSize) {
			return total, nil
		}
		// Между пакетами проверяем остановку сервера: иначе при большом
		// хвосте чистка тянула бы остановку до ошибки очередного запроса.
		if err := ctx.Err(); err != nil {
			return total, err
		}
	}
}

// Run чистит таблицы сразу и затем раз в interval, пока не отменён ctx.
// Ошибки пишутся в лог: API от чистки не зависит.
func (c *Cleaner) Run(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()
	for {
		c.cleanLogged(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (c *Cleaner) cleanLogged(ctx context.Context) {
	// recover работает только в defer той же горутины: паника в чистке
	// иначе уронила бы весь процесс API.
	defer func() {
		if p := recover(); p != nil {
			c.logger.Error("cleanup: panicked", "panic", p, "stack", string(debug.Stack()))
		}
	}()
	runCtx, cancel := context.WithTimeout(ctx, runTimeout)
	defer cancel()
	started := time.Now()
	res, err := c.Clean(runCtx)
	attrs := []any{"sessions", res.Sessions, "email_tokens", res.EmailTokens, "duration", time.Since(started).Round(time.Millisecond)}
	switch {
	case err != nil && ctx.Err() != nil:
		// Остановка сервера во время чистки — не ошибка.
		c.logger.Info("cleanup: interrupted by shutdown", attrs...)
	case err != nil:
		c.logger.Warn("cleanup: failed, retry on next tick", append(attrs, "err", err.Error())...)
	default:
		c.logger.Info("cleanup: done", attrs...)
	}
}
