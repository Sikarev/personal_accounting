-- Профиль: имя, часовой пояс, смена e-mail и пароля, удаление аккаунта.

-- name: UpdateUserProfile :exec
-- NULL — поле не меняется.
UPDATE users
SET name = COALESCE(sqlc.narg(name), name),
    timezone = COALESCE(sqlc.narg(timezone), timezone),
    updated_at = @now
WHERE id = @user_id;

-- name: GetUserPasswordHash :one
SELECT password_hash
FROM users
WHERE id = @user_id;

-- name: EmailExists :one
SELECT EXISTS (SELECT 1 FROM users WHERE email = lower(@email::text));

-- name: ConsumeChangeEmailToken :one
-- Как ConsumeEmailToken, но без сверки адреса: в токене смены e-mail лежит
-- новый адрес, он и не должен совпадать с текущим. Прежние запросы смены
-- гасит новый запрос (DeleteEmailTokens), а после смены гаснут все токены
-- пользователя (DeleteAllEmailTokens).
UPDATE email_tokens
SET used_at = @now::timestamptz
WHERE token_hash = @token_hash
  AND purpose = 'change_email'
  AND used_at IS NULL
  AND expires_at > @now
RETURNING user_id, email;

-- name: SetUserEmail :exec
-- Новый адрес подтверждён самим переходом по ссылке из письма на него.
UPDATE users
SET email = lower(@email::text),
    email_verified_at = @now::timestamptz,
    updated_at = @now
WHERE id = @user_id;

-- name: DeleteAllEmailTokens :exec
DELETE FROM email_tokens
WHERE user_id = @user_id;

-- name: DeleteOtherSessions :exec
-- Все сессии пользователя, кроме текущей.
DELETE FROM sessions
WHERE user_id = @user_id AND token_hash <> @keep_token_hash;

-- ---------------------------------------------------------------------------
-- Удаление аккаунта
-- ---------------------------------------------------------------------------

-- Состав семьи блокирует LockFamilyMembers (family.sql), участников и
-- владельцев считает CountFamilyMembers — те же, что у ролей, исключения
-- и выхода: удаление аккаунта идёт с ними по очереди.

-- name: LockUser :exec
-- Строка пользователя FOR UPDATE: новый личный счёт или операция с его
-- created_by (внешний ключ берёт KEY SHARE на эту строку) будут ждать
-- конца удаления и после него не пройдут — иначе DELETE пользователя
-- упал бы на внешнем ключе accounts.owner_user_id.
SELECT id FROM users
WHERE id = @user_id
FOR UPDATE;

-- name: ListPersonalAccountFamilies :many
-- Семьи, где у пользователя есть личные счета. Запрос по пользователю, а не
-- по семье — намеренно: после выхода или исключения (feat/api-family) его
-- личные счета остаются в архиве старой семьи, где он уже не участник,
-- и удаление аккаунта должно разобраться с ними во всех семьях.
SELECT DISTINCT family_id
FROM accounts
WHERE owner_user_id = @user_id::uuid
ORDER BY family_id;

-- name: LockPersonalAccounts :many
-- Личные счета пользователя, FOR UPDATE: правка, удаление и восстановление
-- операций по ним берут KEY SHARE на счета (LockTransactionAccounts),
-- корректировка — FOR UPDATE (LockAccount), поэтому дальше никто не изменит
-- операции этих счетов. Порядок по id — как у LockTransactionAccounts.
SELECT id
FROM accounts
WHERE family_id = @family_id AND owner_user_id = @user_id::uuid
ORDER BY id
FOR UPDATE;

-- name: ListMemberSharedTransfers :many
-- Переводы «личный счёт пользователя ↔ общий счёт», включая удалённые:
-- их общая сторона превращается в доход или расход. Переводы между двумя
-- его личными счетами сюда не попадают — они удаляются целиком.
SELECT t.id
FROM transactions t
JOIN accounts a ON a.family_id = t.family_id AND a.id = t.account_id
JOIN accounts ta ON ta.family_id = t.family_id AND ta.id = t.to_account_id
WHERE t.family_id = @family_id
  AND t.kind = 'transfer'
  AND ((a.owner_user_id = @user_id::uuid AND ta.owner_user_id IS NULL)
    OR (a.owner_user_id IS NULL AND ta.owner_user_id = @user_id::uuid))
ORDER BY t.id;

-- name: FindTopCategory :one
-- Категория верхнего уровня по имени, включая архивные (уникальность имени
-- среди соседей — categories_name_key — учитывает и их).
SELECT id
FROM categories
WHERE family_id = @family_id AND kind = @kind AND parent_id IS NULL AND name = @name;

-- name: DeletePersonalTransactions :exec
-- Операции по личным счетам пользователя, включая удалённые, вместе с их
-- записями в журнале: история личных операций — тоже его данные.
WITH deleted AS (
    DELETE FROM transactions t
    USING accounts a
    WHERE t.family_id = @family_id
      AND a.family_id = t.family_id
      AND a.owner_user_id = @user_id::uuid
      AND (t.account_id = a.id OR t.to_account_id = a.id)
    RETURNING t.id
)
DELETE FROM audit_log l
WHERE l.family_id = @family_id
  AND l.entity_type = 'transaction'
  AND l.entity_id IN (SELECT id FROM deleted);

-- name: RevokeUserInvites :exec
-- Действующие приглашения, созданные пользователем, отзываются: после его
-- удаления created_by станет NULL, а приглашение осталось бы действующим
-- без автора (как при выходе, исключении и понижении).
UPDATE family_invites
SET revoked_at = @now::timestamptz
WHERE family_id = @family_id
  AND created_by = @user_id::uuid
  AND used_at IS NULL
  AND revoked_at IS NULL;

-- name: DeletePersonalAccounts :exec
DELETE FROM accounts
WHERE family_id = @family_id AND owner_user_id = @user_id::uuid;

-- name: DeleteFamily :exec
-- Каскадом удаляет всё семейное: участников, счета, категории, операции,
-- журнал, приглашения.
DELETE FROM families
WHERE id = @family_id;

-- name: DeleteUser :exec
-- Каскадом — сессии, токены писем, членство, внешние входы; created_by
-- операций и actor_user_id журнала становятся NULL.
DELETE FROM users
WHERE id = @user_id;
