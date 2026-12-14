import { Button, Title } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import { useId, useMemo } from 'react'
import { Link } from 'react-router'

import { useToday } from '@/entities/session/hooks/useTimezone'
import { transactionTitle } from '@/entities/transaction/model/describeTransaction'
import { groupByDay, mergeDays } from '@/entities/transaction/model/transactionFeed'
import { TransactionListSkeleton } from '@/entities/transaction/ui'
import { EditTransactionSheet } from '@/features/transactions/ui/EditTransactionSheet'
import { TransactionDays } from '@/features/transactions/ui/TransactionDays'
import type { Account, Category, TransactionList } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { paths } from '@/shared/navigation/paths'
import { icons } from '@/theme'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { useRecentEditing } from '../../hooks/useRecentEditing'
import { RECENT_ALL_LINK } from '../../model/focusTargets'
import { BlockError } from './BlockError'
import { RecentEmpty } from './RecentEmpty'
import classes from './RecentTransactions.module.css'

type Query<T> = {
  data: T | undefined
  isPending: boolean
  isError: boolean
  /** Сколько раз запрос падал — не сбрасывается при повторе (в отличие от `error`). */
  errorUpdateCount: number
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

type RecentTransactionsProps = {
  /** `GET /transactions?limit=10` — запрос на уровне экрана, параллельно со счетами и чанком. */
  query: Query<TransactionList>
  /** Категории — названия в строках. */
  categoriesQuery: Query<{ items: Category[] }>
  /**
   * Счета (все, в т. ч. архивные: операция может быть на архивном); `null` — не загружены,
   * подпись счёта в строках не показывается.
   */
  accounts: readonly Account[] | null
  /** Текущий пользователь: у чужих операций показывается автор. */
  currentUserId: string | undefined
  /**
   * Форма быстрого ввода есть на странице (desktop): пустое состояние ведёт к ней,
   * иначе — в окно быстрого ввода.
   */
  withForm: boolean
}

/**
 * Последние 10 операций по дням с итогом дня (как в ленте) и ссылка «Все операции».
 * Касание строки — окно правки (inline-правки здесь нет: рядом и так форма), меню строки —
 * «Изменить / Дублировать / Удалить», удаление — сразу, с «Отменить» в тосте.
 */
export function RecentTransactions({
  query,
  categoriesQuery,
  accounts,
  currentUserId,
  withForm,
}: RecentTransactionsProps) {
  const t = useT()
  const today = useToday()
  const quickAdd = useQuickAdd()
  const headingId = useId()

  const items = useMemo(() => query.data?.items ?? [], [query.data])
  const groups = useMemo(
    () => (query.data ? groupByDay(items, mergeDays([query.data])) : []),
    [items, query.data],
  )
  const accountNames = useMemo(
    () => (accounts ? new Map(accounts.map((a) => [a.id, a.name])) : null),
    [accounts],
  )
  const categories = useMemo(
    () => new Map((categoriesQuery.data?.items ?? []).map((c) => [c.id, c])),
    [categoriesQuery.data],
  )

  const { sheet, sheetTransaction, onAction, remove, edited } = useRecentEditing(items)

  // Запрос без данных уже падал — блок ошибки держится и во время повтора: TanStack Query
  // на время повтора сбрасывает `error` и снова считает запрос «ожидающим», и без этого
  // ошибка сменялась бы скелетоном, а фокус с «Повторить» уходил бы на body.
  const failed = [query, categoriesQuery].filter(
    (q) => !q.data && (q.isError || q.errorUpdateCount > 0),
  )
  const isPending = query.isPending || categoriesQuery.isPending
  const showSkeleton = useDelayedLoading(isPending && failed.length === 0)

  let content
  if (failed.length > 0) {
    content = (
      <BlockError
        title={t.home.recentLoadError}
        error={failed[0].error}
        retrying={failed.some((q) => q.isFetching)}
        onRetry={() => failed.forEach((q) => void q.refetch())}
      />
    )
  } else if (isPending) {
    content = showSkeleton ? <TransactionListSkeleton groups={2} rowsPerGroup={2} /> : null
  } else if (items.length === 0) {
    content = <RecentEmpty withForm={withForm} />
  } else {
    content = (
      <TransactionDays
        groups={groups}
        today={today}
        accountNames={accountNames}
        categories={categories}
        currentUserId={currentUserId}
        onAction={onAction}
        opensDialog
        headingOrder={3}
      />
    )
  }

  return (
    <section aria-labelledby={headingId} className={classes.recent}>
      <div className={classes.blockHeader}>
        <Title id={headingId} order={2} size="lg" className={classes.blockTitle}>
          {t.home.recentTitle}
        </Title>
        {items.length > 0 && (
          <Button
            component={Link}
            to={paths.transactions}
            variant="subtle"
            size="md"
            rightSection={<IconChevronRight size={icons.size.md} stroke={icons.stroke} />}
            className={classes.blockLink}
            {...{ [RECENT_ALL_LINK]: true }}
          >
            {t.home.allTransactions}
          </Button>
        )}
      </div>
      {content}
      <EditTransactionSheet
        sheet={sheet}
        transaction={sheetTransaction}
        title={
          sheetTransaction
            ? transactionTitle(sheetTransaction, { accountNames, categories }, t)
            : ''
        }
        onEdited={edited}
        onDelete={remove}
        onDuplicate={(transaction) => quickAdd.open(transaction)}
      />
    </section>
  )
}
