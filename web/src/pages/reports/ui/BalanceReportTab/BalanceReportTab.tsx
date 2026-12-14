import { keepPreviousData } from '@tanstack/react-query'

import { useGetBalanceReport, type Account } from '@/shared/api'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useShownFilters } from '../../hooks/useShownFilters'
import { failedQueries, type FailingQuery } from '../../model/failedQueries'
import { noBalance } from '../../model/noBalance'
import {
  isPeriodTooLong,
  toBalanceReportParams,
  type ReportFilters,
} from '../../model/reportFilters'
import { balancePeriod, balanceStartDate } from '../../model/trendReport'
import { ReportError } from '../components/ReportError'
import { ReportSkeleton } from '../components/ReportSkeleton'
import { TooLongState } from '../components/TooLongState'
import { BalanceBody } from './components/BalanceBody'
import { FutureState } from './components/FutureState'
import { NoBalanceState } from './components/NoBalanceState'

/** Запрос списка счетов (`useListAccounts`): по нему решаем, есть ли из чего строить баланс. */
type AccountsQuery = FailingQuery & { data?: { items: Account[] }; isPending: boolean }

/**
 * Вкладка «Баланс» (requirements 5.10): растут деньги или тают. Сначала вывод — остаток
 * на конец периода и изменение за период, — потом линия и таблица значений.
 * Фильтра участника нет: у остатка нет автора.
 *
 * Период запроса обрезан «сегодня» (`balancePeriod`): будущее — ровная линия, а не данные.
 * Изменение за период — от остатка на начало периода: вторым запросом той же выборки
 * из одной точки (`to = from = день перед периодом`). Его ошибка или ожидание отчёт
 * не ломают: строка изменения просто не показывается (место под неё занято).
 */
export function BalanceReportTab({
  filters,
  today,
  accountsQuery,
}: {
  filters: ReportFilters
  today: string
  accountsQuery: AccountsQuery
}) {
  const period = balancePeriod(filters, today)
  const tooLong = isPeriodTooLong(filters)
  const accounts = accountsQuery.data?.items
  // «Нет счетов» — только по полученному списку: ошибка загрузки счетов — это ошибка.
  const empty = accounts ? noBalance(accounts, filters) : null
  const enabled = period !== null && !tooLong && accounts !== undefined && !empty

  const params = toBalanceReportParams(period ?? filters)
  const report = useGetBalanceReport(params, {
    query: { enabled, placeholderData: keepPreviousData },
  })
  const startDate = balanceStartDate(period ?? filters)
  const start = useGetBalanceReport(
    { ...params, from: startDate, to: startDate },
    {
      query: { enabled },
    },
  )
  const { stale, shownFilters } = useShownFilters(report, JSON.stringify(params), period ?? filters)

  const isPending = enabled ? report.isPending : accountsQuery.isPending
  const showSkeleton = useDelayedLoading(isPending)
  const failed = failedQueries(enabled ? [report] : [accountsQuery])

  // Остаток на начало — только для текущих фильтров и пока на экране не прежний отчёт.
  const startBalance = !stale ? start.data?.items[0]?.balance : undefined
  const changePending = stale || start.isPending

  let content
  if (period === null) {
    content = <FutureState />
  } else if (tooLong) {
    content = <TooLongState />
  } else if (failed.length > 0) {
    content = <ReportError failed={failed} />
  } else if (empty) {
    content = <NoBalanceState reason={empty} />
  } else if (isPending || !report.data) {
    content = showSkeleton ? <ReportSkeleton chart="trend" /> : null
  } else {
    content = (
      <BalanceBody
        report={report.data}
        startBalance={startBalance}
        changePending={changePending}
        filters={shownFilters}
        stale={stale}
        today={today}
      />
    )
  }
  return <div aria-busy={stale || undefined}>{content}</div>
}
