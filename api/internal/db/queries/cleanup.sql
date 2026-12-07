-- Фоновая чистка служебных таблиц (internal/cleanup, docs/data-model.md,
-- «Чистка служебных таблиц»). Каждый запрос удаляет не больше @batch_size
-- строк и выполняется отдельной короткой транзакцией: долгих блокировок нет.
--
-- FOR UPDATE SKIP LOCKED — строки, которые сейчас держит другая транзакция
-- (погашение токена, продление сессии, чистка в другом экземпляре API),
-- пропускаются, а не ждут: чистка никого не тормозит и сама не ждёт.
-- Удаление идемпотентно — если два экземпляра API чистят одновременно,
-- каждый удалит свою часть, и ничего лишнего не пропадёт.

-- name: DeleteExpiredSessions :execrows
-- Просроченная сессия равна отсутствующей (loadSession удаляет её при
-- обращении), поэтому удалять её можно в любой момент.
DELETE FROM sessions
WHERE token_hash IN (
    SELECT s.token_hash FROM sessions s
    WHERE s.expires_at <= @now
    LIMIT sqlc.arg(batch_size)::integer
    FOR UPDATE SKIP LOCKED
);

-- name: DeleteStaleEmailTokens :execrows
-- Просроченные и использованные токены писем: ни тот, ни другой уже ничего
-- не подтверждают (ConsumeEmailToken и FindEmailToken требуют
-- used_at IS NULL AND expires_at > now), ответ на них — invalid_token
-- независимо от того, есть строка или нет.
DELETE FROM email_tokens
WHERE token_hash IN (
    SELECT t.token_hash FROM email_tokens t
    WHERE t.expires_at <= @now OR t.used_at IS NOT NULL
    LIMIT sqlc.arg(batch_size)::integer
    FOR UPDATE SKIP LOCKED
);
