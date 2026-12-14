import { keepPreviousData } from '@tanstack/react-query'

import { useGetMonthlyReport } from '@/shared/api'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useShownFilters } from '../../hooks/useShownFilters'
import { failedQueries } from '../../model/failedQueries'
import {
  isPeriodTooLong,
  toMonthlyReportParams,
  type ReportFilters,
} from '../../model/reportFilters'
import { ReportError } from '../components/ReportError'
import { ReportSkeleton } from '../components/ReportSkeleton'
import { TooLongState } from '../components/TooLongState'
import { MonthlyBody } from './components/MonthlyBody'

/**
 * Вкладка «По месяцам» (requirements 5.10): тратит ли человек больше, чем зарабатывает,
 * и как это меняется. Сначала вывод текстом — кто больше за период и на сколько, средний
 * расход за полный месяц, — потом столбцы с линией разницы и таблица.
 */
export function MonthlyReportTab({
  filters,
  today,
  filtered,
  onResetFilters,
}: {
  filters: ReportFilters
  today: string
  /** Заданы счета или участник: пустой отчёт объясняется ими и снимается «Сбросить фильтры». */
  filtered: boolean
  onResetFilters: () => void
}) {
  const tooLong = isPeriodTooLong(filters)
  const params = toMonthlyReportParams(filters)
  const report = useGetMonthlyReport(params, {
    // Пока грузится отчёт с новыми фильтрами, на экране остаётся прежний — без мигания,
    // но приглушённый и со своими (прежними) фильтрами.
    query: { enabled: !tooLong, placeholderData: keepPreviousData },
  })
  const { stale, shownFilters } = useShownFilters(report, JSON.stringify(params), filters)

  const isPending = !tooLong && report.isPending
  const showSkeleton = useDelayedLoading(isPending)
  const failed = failedQueries([report])

  let content
  if (tooLong) {
    content = <TooLongState />
  } else if (failed.length > 0) {
    content = <ReportError failed={failed} />
  } else if (isPending || !report.data) {
    content = showSkeleton ? <ReportSkeleton chart="trend" /> : null
  } else {
    content = (
      <MonthlyBody
        report={report.data}
        filters={shownFilters}
        stale={stale}
        today={today}
        filtered={filtered}
        onResetFilters={onResetFilters}
      />
    )
  }
  return <div aria-busy={stale || undefined}>{content}</div>
}
