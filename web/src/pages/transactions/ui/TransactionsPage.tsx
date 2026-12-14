import { Paper, VisuallyHidden } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'
import { useMemo } from 'react'

import { useFamilyMembers } from '@/entities/family/hooks/useFamilyMembers'
import { memberLabels } from '@/entities/family/model/memberOptions'
import { useToday } from '@/entities/session/hooks/useTimezone'
import { transactionTitle } from '@/entities/transaction/model/describeTransaction'
import {
  EMPTY_FILTERS,
  hasActiveFilters,
  toListParams,
} from '@/entities/transaction/model/transactionFilters'
import { TransactionListSkeleton } from '@/entities/transaction/ui'
import { EditTransaction } from '@/features/transactions/ui/EditTransaction'
import { EditTransactionSheet } from '@/features/transactions/ui/EditTransactionSheet'
import { TransactionDays } from '@/features/transactions/ui/TransactionDays'
import { apiErrorText, useGetMe, type Transaction } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { ActiveFilterChips, EmptyState, PageHeader, PendingButton } from '@/shared/ui'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { useFeedAnnouncement } from '../hooks/useFeedAnnouncement'
import { useFeedData } from '../hooks/useFeedData'
import { useFeedEditing } from '../hooks/useFeedEditing'
import { useFeedFilters } from '../hooks/useFeedFilters'
import { activeFilterChips } from '../model/filterOptions'
import { SEARCH_FIELD } from '../model/focusTargets'
import { EmptyFeed } from './components/EmptyFeed'
import { ExportFeedButton } from './components/ExportFeedButton'
import { FeedFilterBar } from './components/FeedFilterBar'
import { FeedSummary } from './components/FeedSummary'
import { LoadMore } from './components/LoadMore'
import common from './transactions.module.css'
import classes from './TransactionsPage.module.css'

/**
 * Экран «Операции» (requirements 5.8): лента по дням с итогом дня, фильтры в адресе,
 * итоги выборки, подгрузка при прокрутке, удаление с отменой.
 */
export function TransactionsPage() {
  const t = useT()
  const today = useToday()
  const quickAdd = useQuickAdd()
  const { filters, setFilters, search, onSearch } = useFeedFilters()
  const filtered = hasActiveFilters(filters)
  const params = useMemo(() => toListParams(filters), [filters])

  const {
    feed,
    summary,
    pages,
    items,
    groups,
    accounts,
    accountNames,
    categoryList,
    categories,
    isPending,
    failed,
  } = useFeedData(params)

  const me = useGetMe()
  const family = useFamilyMembers()
  const user = me.data?.user
  const meId = user?.id
  const members = useMemo(() => memberLabels(family.members, user, t), [family.members, user, t])

  const chips = activeFilterChips(
    filters,
    { accountNames, categories, today, memberLabels: members },
    t,
  )

  const mobile = useMobileLayout()
  const editing = useFeedEditing(items, mobile)
  const titleOf = (transaction: Transaction) =>
    transactionTitle(transaction, { accountNames, categories }, t)

  const { inlineTransaction, sheetTransaction } = editing
  const inlineForm = inlineTransaction
    ? {
        id: inlineTransaction.id,
        form: (
          <EditTransaction
            inline
            transaction={inlineTransaction}
            title={titleOf(inlineTransaction)}
            onSaved={(saved) => {
              editing.edited(saved)
              editing.closeInline(inlineTransaction.id)
            }}
            onClose={() => editing.closeInline(inlineTransaction.id)}
            onAction={editing.onAction}
            onStateChange={editing.onFormState}
            hint={editing.hint}
          />
        ),
      }
    : null

  const announcement = useFeedAnnouncement(feed, params)
  const resetFilters = () => setFilters(EMPTY_FILTERS)

  const showSkeleton = useDelayedLoading(isPending)

  let content
  if (failed.length > 0) {
    content = (
      <Paper withBorder radius="lg">
        <EmptyState
          icon={IconAlertCircle}
          title={t.feed.loadError}
          description={apiErrorText(failed[0].error, t)}
          action={
            <PendingButton
              variant="default"
              size="md"
              className={common.touchButton}
              pending={failed.some((q) => q.isFetching)}
              onClick={() => failed.forEach((q) => void q.refetch())}
            >
              {t.errors.retry}
            </PendingButton>
          }
        />
      </Paper>
    )
  } else if (isPending) {
    content = showSkeleton ? <TransactionListSkeleton /> : null
  } else if (items.length === 0 && !feed.hasNextPage) {
    content = <EmptyFeed filtered={filtered} onResetFilters={resetFilters} />
  } else {
    content = (
      <>
        <TransactionDays
          groups={groups}
          today={today}
          accountNames={accountNames}
          categories={categories}
          currentUserId={meId}
          onAction={editing.onAction}
          editing={inlineForm}
          opensDialog={mobile}
        />
        <LoadMore
          hasNextPage={feed.hasNextPage}
          isFetchingNextPage={feed.isFetchingNextPage}
          isNextPageError={feed.isFetchNextPageError}
          isRefetching={feed.isRefetching}
          pageCount={pages?.length ?? 0}
          fetchNextPage={feed.fetchNextPage}
        />
      </>
    )
  }

  // Совсем пустая лента без фильтров — фильтровать и подводить итоги нечего.
  const firstRun = !isPending && failed.length === 0 && items.length === 0 && !filtered
  // Выгружать есть что, только когда в выборке есть операции: файл с одним заголовком
  // бесполезен. Пока грузится выборка с новым фильтром, на экране прежняя — кнопка остаётся.
  const canExport = !isPending && failed.length === 0 && items.length > 0
  return (
    <>
      <PageHeader
        title={t.nav.transactions}
        actions={canExport ? <ExportFeedButton params={params} mobile={mobile} /> : undefined}
        // «Ещё действия» при шрифте 200 % не помещается рядом с «Операции» — уходит под заголовок.
        wrapActions
      />
      <div className={classes.stack}>
        {!firstRun && (
          <FeedFilterBar
            filters={filters}
            onChange={setFilters}
            accounts={accounts}
            categories={categoryList}
            today={today}
            members={family.inFamily ? members : null}
            chipCount={chips.filter((c) => c.key !== 'q').length}
            search={search}
            onSearch={onSearch}
          />
        )}
        <ActiveFilterChips
          chips={chips}
          onRemove={setFilters}
          onReset={resetFilters}
          fallbackFocus={`[${SEARCH_FIELD}]`}
        />
        {/* Итоги — над лентой; «Ничего не найдено» итогами не дублируем. */}
        {failed.length === 0 && !isPending && items.length > 0 && (
          <FeedSummary query={summary} filtered={filtered} />
        )}
        <div aria-busy={feed.isPlaceholderData || undefined}>{content}</div>
        <VisuallyHidden role="status" aria-live="polite">
          {announcement}
        </VisuallyHidden>
      </div>
      <EditTransactionSheet
        sheet={editing.sheet}
        transaction={sheetTransaction}
        title={sheetTransaction ? titleOf(sheetTransaction) : ''}
        onEdited={editing.edited}
        onDelete={editing.remove}
        onDuplicate={(transaction) => quickAdd.open(transaction)}
      />
    </>
  )
}
