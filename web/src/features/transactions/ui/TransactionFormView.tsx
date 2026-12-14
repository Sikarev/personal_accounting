import { Button, TextInput } from '@mantine/core'
import { IconArrowRight, IconLock, IconWallet } from '@tabler/icons-react'

import { minorUnitsOf } from '@/entities/account/model/accounts'
import { CategoryPicker } from '@/entities/category/ui'
import type {
  Account,
  Category,
  Currency,
  Transaction,
  TransactionDefaults,
  TransactionRequest,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { AmountInput, EmptyState, SubmitForm } from '@/shared/ui'
import { useTransactionForm } from '../hooks/useTransactionForm'
import {
  activeAccountsInOrder,
  COMMENT_MAX_LENGTH,
  isExchange,
  readonlyReason,
  ROW_FIELDS,
  sourceAccountId,
} from '../model/formState'
import type { TransactionFormState } from '../model/types'
import { AccountDateRow } from './components/AccountDateRow'
import { ExchangeAmount } from './components/ExchangeAmount'
import { KindSwitch } from './components/KindSwitch'
import classes from './TransactionFormView.module.css'

export type TransactionFormViewProps = {
  /** Все счета (`GET /accounts`): в выборе — только активные. */
  accounts: readonly Account[]
  /** Все категории (`GET /categories`): в выборе — только активные нужного вида. */
  categories: readonly Category[]
  /** Справочник валют: знаков после запятой у суммы. */
  currencies: readonly Currency[]
  /** Умные значения (`GET /transactions/defaults`); `null` — нет или не загрузились. */
  defaults: TransactionDefaults | null
  /** «Сегодня» пользователя (`useToday()`). */
  today: string
  /** Правка этой операции; без неё — создание новой. */
  transaction?: Transaction | null
  /** Создание по образцу (дублирование): значения образца, дата — «сегодня». */
  template?: Transaction | null
  /** Отправить на сервер (`POST` или `PUT`); ошибка — `ApiError` / `NetworkError`. */
  onSubmit: (body: TransactionRequest) => Promise<Transaction>
  /** Сервер сохранил операцию. После создания форма уже очищена, фокус — в сумме. */
  onSaved?: (transaction: Transaction) => void
  /** «Создать счёт», когда счетов не хватает. */
  onCreateAccount: () => void
  /** Фокус в сумму при появлении формы. */
  autoFocus?: boolean
  /** Идёт ли отправка и есть ли несохранённые изменения — при каждой смене. */
  onStateChange?: (state: TransactionFormState) => void
}

/**
 * Форма операции без загрузки данных: всё приходит пропсами (`TransactionForm` загружает
 * и передаёт; Storybook — показывает любые состояния). Не знает, где стоит — в окне быстрого
 * ввода или прямо на странице.
 *
 * Порядок — по частоте использования (ux.md, «Быстрый ввод»): вид операции, компактная
 * строка счёта и даты («Карта», «Сегодня»), сумма (фокус), частые категории чипами и поиск, комментарий.
 * Повторяющийся расход: сумма → чип → Enter.
 *
 * Enter сохраняет из любого поля: текстовые поля отправляют форму сами, а для чипов
 * и переключателя вида (радиокнопки — браузеры по Enter на них форму не отправляют
 * единообразно) — `handleKeyDown`. Кнопки (счёт, дата) по Enter нажимаются, как обычно.
 */
export function TransactionFormView({
  accounts,
  categories,
  currencies,
  defaults,
  today,
  transaction = null,
  template = null,
  onSubmit,
  onSaved,
  onCreateAccount,
  autoFocus,
  onStateChange,
}: TransactionFormViewProps) {
  const t = useT()
  const {
    values,
    form,
    formError,
    submitting,
    containerRef,
    amountRef,
    clearErrors,
    changeKind,
    changeAccount,
    changeTransfer,
    submit,
    handleKeyDown,
  } = useTransactionForm({
    accounts,
    categories,
    currencies,
    defaults,
    today,
    transaction,
    template,
    onSubmit,
    onSaved,
    onStateChange,
  })
  const mobile = useMobileLayout()

  const readonly = readonlyReason(transaction)
  if (readonly) {
    // Без полей и без PUT: сервер всё равно ответил бы 409 / 403.
    return <EmptyState icon={IconLock} titleOrder={3} title={t.transactions.readonly[readonly]} />
  }

  const active = activeAccountsInOrder(accounts)
  if (active.length === 0 && !transaction) {
    return (
      <EmptyState
        icon={IconWallet}
        titleOrder={3}
        title={t.transactions.noAccounts.title}
        description={t.transactions.noAccounts.description}
        action={
          <Button variant="light" size="md" onClick={onCreateAccount}>
            {t.transactions.noAccounts.action}
          </Button>
        }
      />
    )
  }

  const kind = values.kind
  const source = accounts.find((a) => a.id === sourceAccountId(values)) ?? null
  const sourceMinorUnits = source ? minorUnitsOf(source.currency, currencies) : 2
  const exchange = isExchange(values, accounts)
  const transferUnavailable = kind === 'transfer' && active.length < 2 && !transaction
  const rowError = ROW_FIELDS.map((f) => form.errors[f])
    .filter((text, i, all) => text && all.indexOf(text) === i)
    .join(' ')

  return (
    <div ref={containerRef} onKeyDown={handleKeyDown} className={classes.root}>
      <KindSwitch value={kind} onChange={changeKind} />

      {transferUnavailable ? (
        <EmptyState
          icon={IconArrowRight}
          titleOrder={3}
          title={t.transactions.transferNeedsTwo.title}
          description={t.transactions.transferNeedsTwo.description}
          action={
            <Button variant="light" size="md" onClick={onCreateAccount}>
              {t.transactions.transferNeedsTwo.action}
            </Button>
          }
        />
      ) : (
        <SubmitForm
          onSubmit={() => void submit()}
          errorsShown={form.errorsShown}
          error={formError?.text ?? null}
          retryable={formError?.retryable}
          submitLabel={t.transactions.submit[kind]}
          pending={submitting}
          // Телефон: «Сохранить» закреплена внизу окна, содержимое прокручивается над ней.
          stickySubmit={mobile}
        >
          <AccountDateRow
            accounts={accounts}
            values={values}
            today={today}
            error={rowError}
            onAccountChange={changeAccount}
            onTransferChange={changeTransfer}
            onDateChange={(date) => {
              form.setValue('date', date)
              clearErrors('date')
            }}
          />

          <AmountInput
            label={exchange ? t.transactions.fromAmount : t.transactions.amount}
            value={values.amount}
            onChange={(text) => form.setValue('amount', text)}
            currency={source?.currency ?? ''}
            minorUnits={sourceMinorUnits}
            error={form.errors.amount}
            autoFocus={autoFocus}
            inputRef={amountRef}
            required
          />

          {exchange && (
            <ExchangeAmount
              exchange={exchange}
              currencies={currencies}
              amount={values.amount}
              value={values.toAmount}
              onChange={(text) => form.setValue('toAmount', text)}
              error={form.errors.toAmount}
            />
          )}

          {kind !== 'transfer' && (
            <CategoryPicker
              categories={categories}
              kind={kind}
              value={values.categoryId}
              onChange={(id) => form.setValue('categoryId', id)}
              frequent={defaults?.frequentCategories[kind]}
              // Телефон: частые — не больше двух строк, чтобы остаться над клавиатурой.
              chipsLayout={mobile ? 'scroll' : 'wrap'}
              error={form.errors.categoryId}
            />
          )}

          <TextInput
            size="md"
            label={t.transactions.comment}
            value={values.comment}
            onChange={(event) => form.setValue('comment', event.currentTarget.value)}
            maxLength={COMMENT_MAX_LENGTH}
            autoComplete="off"
            error={form.errors.comment}
          />
        </SubmitForm>
      )}
    </div>
  )
}
