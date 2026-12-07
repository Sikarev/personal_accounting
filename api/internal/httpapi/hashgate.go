package httpapi

import (
	"context"
	"runtime"
	"time"

	"personal-accounting/api/internal/auth"
	"personal-accounting/api/internal/problem"
)

// Каждый расчёт argon2id берёт ~19 МиБ памяти и десятки миллисекунд
// процессора (параметры — internal/auth). Лимиты частоты считают запросы
// по IP и пользователю, но не ограничивают, сколько хешей считается
// одновременно во всём процессе: с многих адресов сразу можно было
// раздуть память (аудит этапа 6, п. 1.5; техдолг №14). hashGate —
// общий семафор на все расчёты хеша пароля.
const (
	// hashWait — сколько запрос ждёт свободного места. Расчёт длится
	// десятки миллисекунд, так что за 5 с очередь из обычных входов
	// успевает пройти; дольше — значит, сервер завален, и честнее
	// ответить 503, чем держать соединение.
	hashWait = 5 * time.Second
	// hashRetryAfter — Retry-After в ответе 503.
	hashRetryAfter = 5 * time.Second
)

// defaultHashSlots — ёмкость семафора по умолчанию: 2 расчёта на ядро.
// Больше одновременных расчётов не ускоряют ответы (процессор занят), а
// память растёт: 2 × NumCPU × 19 МиБ — например, 304 МиБ на 8 ядрах.
func defaultHashSlots() int { return 2 * runtime.NumCPU() }

// hashGate — семафор на буферизованном канале: занятое место — элемент
// в канале, ёмкость канала — число одновременных расчётов.
type hashGate struct {
	slots chan struct{}
	wait  time.Duration
}

func newHashGate(slots int, wait time.Duration) *hashGate {
	return &hashGate{slots: make(chan struct{}, max(slots, 1)), wait: wait}
}

// run выполняет fn, заняв место. Нет места за wait — 503 server_busy;
// клиент ушёл раньше — ошибка контекста (в логе это 499, не 500).
func (g *hashGate) run(ctx context.Context, fn func()) error {
	timer := time.NewTimer(g.wait)
	defer timer.Stop()
	select {
	case g.slots <- struct{}{}:
	case <-timer.C:
		return problem.ServerBusy(hashRetryAfter)
	case <-ctx.Done():
		return ctx.Err()
	}
	// defer освобождает место, даже если fn паникует.
	defer func() { <-g.slots }()
	fn()
	return nil
}

// hashPassword считает хеш нового пароля через общий семафор. Все места,
// где считается argon2id (регистрация, вход, сброс и смена пароля, проверка
// текущего пароля при смене e-mail и удалении аккаунта), идут через
// hashPassword или verifyPassword.
func (s *server) hashPassword(ctx context.Context, password string) (string, error) {
	var hash string
	err := s.hashGate.run(ctx, func() { hash = auth.HashPassword(password) })
	return hash, err
}

// verifyPassword сравнивает пароль с хешем через общий семафор.
// Ошибка — занят семафор, ушёл клиент или хеш не разобрать.
func (s *server) verifyPassword(ctx context.Context, encoded, password string) (bool, error) {
	var ok bool
	var verr error
	if err := s.hashGate.run(ctx, func() { ok, verr = auth.VerifyPassword(encoded, password) }); err != nil {
		return false, err
	}
	return ok, verr
}
