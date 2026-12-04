-- Приглашения в семью (docs/api.md, «Семья» → «Приглашения»). В БД — только
-- SHA-256 токена. «Активное» приглашение: не использовано, не отозвано и не
-- истекло. Время — параметром @now (часы приложения, в тестах подменяются).

-- name: CountFamilyInvites :one
-- Для лимитов создания: активные приглашения семьи и созданные пользователем
-- в этой семье с момента @since (окно суточного лимита), а также самое раннее
-- из них — от него считается Retry-After.
SELECT
    (count(*) FILTER (WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > @now::timestamptz))::integer AS active,
    (count(*) FILTER (WHERE created_by = @user_id::uuid AND created_at > @since::timestamptz))::integer AS recent,
    COALESCE(min(created_at) FILTER (WHERE created_by = @user_id::uuid AND created_at > @since::timestamptz), @now)::timestamptz AS oldest_recent
FROM family_invites
WHERE family_id = @family_id;

-- name: CreateFamilyInvite :one
INSERT INTO family_invites (family_id, token_hash, created_by, created_at, expires_at)
VALUES (@family_id, @token_hash, @created_by, @now, @expires_at)
RETURNING id;

-- name: ListActiveFamilyInvites :many
-- Создатель может быть NULL: аккаунт удалён (ON DELETE SET NULL).
SELECT i.id, i.created_by, u.name AS created_by_name, i.created_at, i.expires_at
FROM family_invites i
LEFT JOIN users u ON u.id = i.created_by
WHERE i.family_id = @family_id
  AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > @now::timestamptz
ORDER BY i.created_at DESC, i.id DESC;

-- name: RevokeFamilyInvite :execrows
-- Использованное и уже отозванное приглашение не меняется (отзыв идемпотентен,
-- существование проверяет FamilyInviteExists).
UPDATE family_invites
SET revoked_at = @now::timestamptz
WHERE family_id = @family_id AND id = @id AND used_at IS NULL AND revoked_at IS NULL;

-- name: FamilyInviteExists :one
SELECT EXISTS (SELECT 1 FROM family_invites WHERE family_id = @family_id AND id = @id);

-- name: RevokeInvitesOfMember :exec
-- Активные приглашения участника, который ушёл из семьи или перестал быть
-- владельцем: приглашать может только владелец этой семьи.
UPDATE family_invites
SET revoked_at = @now::timestamptz
WHERE family_id = @family_id AND created_by = @user_id::uuid
  AND used_at IS NULL AND revoked_at IS NULL AND expires_at > @now;

-- name: GetActiveInvite :one
-- Приглашение по токену — для экрана «Вас приглашают» и чтобы узнать семью
-- до блокировки. Ищется по токену, а не по семье: семью человек по ссылке
-- ещё не знает. invited_by — NULL, если аккаунт создателя удалён.
SELECT i.id, i.family_id, f.name AS family_name, u.name AS invited_by, i.expires_at
FROM family_invites i
JOIN families f ON f.id = i.family_id
LEFT JOIN users u ON u.id = i.created_by
WHERE i.token_hash = @token_hash
  AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > @now::timestamptz;

-- name: ConsumeFamilyInvite :one
-- Погашение одним UPDATE с условием активности: из двух одновременных
-- запросов с одним токеном строку получит только один. Вызывается под
-- блокировкой состава целевой семьи (LockFamilyMembers).
UPDATE family_invites
SET used_at = @now::timestamptz, used_by = @user_id::uuid
WHERE family_id = @family_id AND token_hash = @token_hash
  AND used_at IS NULL AND revoked_at IS NULL AND expires_at > @now
RETURNING id;

-- name: FamilyHasData :one
-- Есть ли в семье данные, которые пропадут при её удалении: хоть один счёт
-- (в т. ч. архивный) или операция (в т. ч. удалённая). Категории не считаются:
-- по умолчанию они есть у каждой семьи.
SELECT (EXISTS (SELECT 1 FROM accounts a WHERE a.family_id = @family_id::uuid)
    OR EXISTS (SELECT 1 FROM transactions t WHERE t.family_id = @family_id::uuid))::boolean AS has_data;

-- name: DeleteFamily :exec
-- Семья целиком: счета, категории, операции, журнал, приглашения и членства
-- удаляются каскадом (ON DELETE CASCADE от families).
DELETE FROM families WHERE id = @family_id;

-- name: LockFamilyRow :exec
-- Строка семьи — перед проверкой «есть ли данные» и удалением: вставка счёта
-- или операции берёт на неё FOR KEY SHARE (внешний ключ), поэтому ждёт
-- конца транзакции, а после удаления семьи не проходит.
SELECT 1 FROM families WHERE id = @family_id FOR UPDATE;
