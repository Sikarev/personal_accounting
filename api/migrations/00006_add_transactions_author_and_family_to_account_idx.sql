-- Индексы по итогам нагрузочной проверки (docs/load-testing.md; техдолг №43, №50).
--
-- transactions_author_idx — «последний счёт» в GET /transactions/defaults
-- (LastTransactionAccount, LastTransferAccounts): ORDER BY id DESC LIMIT 1
-- по операциям пользователя. Без индекса планировщик шёл назад по первичному
-- ключу через операции ВСЕХ семей, созданные позже последней подходящей
-- операции пользователя: на таблице в 210 тыс. строк — ~170 мс на запрос
-- (~300 мс на defaults), и время растёт с числом операций всех семей. С
-- индексом — доли миллисекунды. Не частичный: он же нужен ON DELETE SET NULL
-- внешнего ключа created_by при удалении аккаунта — там важны и удалённые
-- операции, а без индекса это полный просмотр таблицы.
--
-- transactions_family_to_account_idx — отчёт «Баланс» и остатки счетов:
-- зачисления переводов по счетам семьи. Перевод — малая доля операций, и
-- индекс transactions_to_account_idx (00001) по всем семьям мал; планировщик
-- выбирал слияние (Merge Join) по нему целиком — просмотр переводов всех
-- семей с фильтром по family_id. С family_id первым — только переводы семьи.
--
-- Обычный CREATE INDEX, не CONCURRENTLY: goose выполняет миграцию в
-- транзакции, а CONCURRENTLY внутри транзакции запрещён. На время построения
-- запись в transactions блокируется — на таблице в сотни тысяч строк это
-- доли секунды.

-- +goose Up
CREATE INDEX transactions_author_idx
    ON transactions (created_by, kind, id);
CREATE INDEX transactions_family_to_account_idx
    ON transactions (family_id, to_account_id)
    WHERE deleted_at IS NULL AND to_account_id IS NOT NULL;

-- +goose Down
DROP INDEX transactions_family_to_account_idx;
DROP INDEX transactions_author_idx;
