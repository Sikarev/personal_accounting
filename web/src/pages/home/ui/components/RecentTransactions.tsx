import { Button, Paper, Title } from '@mantine/core'
import { IconChevronRight, IconListDetails, IconPlus } from '@tabler/icons-react'
import { useCallback, useEffect, useId, useMemo, useRef } from 'react'
import { Link } from 'react-router'

import { useToday } from '@/entities/session/hooks/useTimezone'
import { transactionTitle } from '@/entities/transaction/model/describeTransaction'
import { groupByDay, mergeDays } from '@/entities/transaction/model/transactionFeed'
import { TransactionListSkeleton } from '@/entities/transaction/ui'
import { useEditSheet } from '@/features/transactions/hooks/useEditSheet'
import { useTransactionActions } from '@/features/transactions/hooks/useTransactionActions'
import { rowButtonSelector } from '@/features/transactions/model/focusTargets'
import type { RowAction } from '@/features/transactions/model/types'
import { EditTransactionSheet } from '@/features/transactions/ui/EditTransactionSheet'
import { TransactionDays } from '@/features/transactions/ui/TransactionDays'
import type { Account, Category, Transaction, TransactionList } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { usePendingFocus } from '@/shared/lib/usePendingFocus'
import { paths } from '@/shared/navigation/paths'
import { EmptyState } from '@/shared/ui'
import { icons } from '@/theme'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { focusHomeForm, HOME_PRIMARY_ACTION, RECENT_ALL_LINK } from '../../model/focusTargets'
import { BlockError } from './BlockError'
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
  const actions = useTransactionActions()
  const sheet = useEditSheet()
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

  // Удалённая строка исчезает вместе с кнопкой, на которой был фокус: фокус — на соседнюю
  // строку, иначе на главное действие пустого блока или «Все операции». Ставится, когда
  // строка уже ушла с экрана.
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  })
  const focusWhenReady = usePendingFocus()

  // Обработчики строк постоянные (строки мемоизированы); свежие данные — из ref.
  const latest = useRef({ actions, quickAdd, sheet })
  useEffect(() => {
    latest.current = { actions, quickAdd, sheet }
  })

  const remove = useCallback(
    (transaction: Transaction) => {
      const list = itemsRef.current
      const index = list.findIndex((item) => item.id === transaction.id)
      const neighbors = [list[index + 1], list[index - 1]].filter(Boolean)
      focusWhenReady(
        () => !itemsRef.current.some((item) => item.id === transaction.id),
        [
          ...neighbors.map((n) => rowButtonSelector(n.id)),
          `[${HOME_PRIMARY_ACTION}]`,
          `[${RECENT_ALL_LINK}]`,
        ],
      )
      void latest.current.actions.remove(transaction)
    },
    [focusWhenReady],
  )

  const onAction = useCallback(
    (action: RowAction, transaction: Transaction) => {
      if (action === 'delete') return remove(transaction)
      if (action === 'duplicate') {
        // Пункт меню к закрытию окна быстрого ввода уже исчез — фокус вернётся на строку.
        return latest.current.quickAdd.open(transaction, {
          returnFocus: () =>
            document.querySelector<HTMLElement>(rowButtonSelector(transaction.id))?.focus(),
        })
      }
      latest.current.sheet.open(transaction.id)
    },
    [remove],
  )

  // Запрос без данных уже падал — блок ошибки держится и во время повтора: TanStack Query
  // на время повтора сбрасывает `error` и снова считает запрос «ожидающим», и без этого
  // ошибка сменялась бы скелетоном, а фокус с «Повторить» уходил бы на body.
  const failed = [query, categoriesQuery].filter(
    (q) => !q.data && (q.isError || q.errorUpdateCount > 0),
  )
  const isPending = query.isPending || categoriesQuery.isPending
  const showSkeleton = useDelayedLoading(isPending && failed.length === 0)
  const sheetTransaction = sheet.editingId
    ? items.find((item) => item.id === sheet.editingId)
    : undefined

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
    content = (
      <Paper withBorder radius="lg">
        <EmptyState
          icon={IconListDetails}
          titleOrder={3}
          title={t.home.emptyTitle}
          description={withForm ? t.home.emptyDescriptionDesktop : t.home.emptyDescriptionMobile}
          action={
            !withForm ? (
              <Button
                variant="light"
                size="md"
                leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
                onClick={() => quickAdd.open()}
                aria-haspopup="dialog"
                {...{ [HOME_PRIMARY_ACTION]: true }}
              >
                {t.nav.addTransaction}
              </Button>
            ) : (
              <Button
                variant="light"
                size="md"
                onClick={focusHomeForm}
                {...{ [HOME_PRIMARY_ACTION]: true }}
              >
                {t.home.focusForm}
              </Button>
            )
          }
        />
      </Paper>
    )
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
        onEdited={actions.edited}
        onDelete={remove}
      />
    </section>
  )
}
