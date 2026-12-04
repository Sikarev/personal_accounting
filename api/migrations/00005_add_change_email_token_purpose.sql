-- Новое назначение токена из письма: смена e-mail. Токен уходит на новый
-- адрес и хранит его в email_tokens.email; users.email меняется только
-- при подтверждении (POST /auth/confirm-email).
--
-- ADD VALUE можно выполнять в транзакции (Postgres 12+), но новое значение
-- нельзя использовать в той же транзакции. Здесь оно и не используется.

-- +goose Up
ALTER TYPE email_token_purpose ADD VALUE 'change_email';

-- +goose Down
-- Удалить значение из enum Postgres не умеет. Поэтому: токены смены e-mail
-- удаляются (это лишь незавершённые запросы смены — пользователь запросит
-- письмо заново), тип пересоздаётся без значения, колонка переводится на
-- новый тип через text. Сравнение — по text, чтобы Down не зависел от того,
-- есть ли значение в типе.
DELETE FROM email_tokens WHERE purpose::text = 'change_email';
ALTER TYPE email_token_purpose RENAME TO email_token_purpose_old;
CREATE TYPE email_token_purpose AS ENUM ('verify_email', 'reset_password');
ALTER TABLE email_tokens
    ALTER COLUMN purpose TYPE email_token_purpose USING purpose::text::email_token_purpose;
DROP TYPE email_token_purpose_old;
