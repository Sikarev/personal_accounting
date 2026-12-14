import { IconChartPie } from '@tabler/icons-react'
import { keepPreviousData } from '@tanstack/react-query'

import { useGetCategoryReport, useListCategories } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { SegmentedChoice } from '@/shared/ui'
import { useShownFilters } from '../../hooks/useShownFilters'
import { failedQueries } from '../../model/failedQueries'
import {
  isPeriodTooLong,
  toCategoryReportParams,
  type ReportFilters,
  type ReportFiltersPatch,
  type ReportKind,
} from '../../model/reportFilters'
import { compareTotals, comparisonPeriod, comparisonText } from '../../model/reportPeriod'
import { NoOperationsState } from '../components/NoOperationsState'
import { ReportError } from '../components/ReportError'
import { ReportSkeleton } from '../components/ReportSkeleton'
import { TooLongState } from '../components/TooLongState'
import { type Comparison, ReportBody } from './components/CategoryBody'
import classes from '../ReportsPage.module.css'

const KINDS: ReportKind[] = ['expense', 'income']

/**
 * Вкладка «По категориям» (requirements 5.10): сначала вывод текстом — сколько потрачено
 * (получено) и сравнение с прошлым периодом, — потом кольцо и таблица с подкатегориями.
 * Касание категории ведёт в ленту с этим фильтром.
 */
export function CategoryReportTab({
  filters,
  onChange,
  today,
  filtered,
  onResetFilters,
}: {
  filters: ReportFilters
  onChange: (patch: ReportFiltersPatch) => void
  today: string
  /** Заданы счета или участник: пустой отчёт объясняется ими и снимается «Сбросить фильтры». */
  filtered: boolean
  onResetFilters: () => void
}) {
  const t = useT()
  const tooLong = isPeriodTooLong(filters)
  const params = toCategoryReportParams(filters)
  const previous = comparisonPeriod(filters, today)

  const report = useGetCategoryReport(params, {
    // Пока грузится отчёт с новыми фильтрами, на экране остаётся прежний — без мигания.
    query: { enabled: !tooLong, placeholderData: keepPreviousData },
  })
  // Сравнение — тем же отчётом за предыдущий период. Его ошибка отчёт не ломает: вывод
  // просто без сравнения.
  const previousReport = useGetCategoryReport(
    { ...params, from: previous?.from ?? params.from, to: previous?.to ?? params.to },
    { query: { enabled: !tooLong && previous !== null } },
  )
  const categoriesQuery = useListCategories()

  // Пока грузится отчёт с новыми фильтрами, на экране — прежний, с фильтрами, по которым
  // он получен: «получено» при суммах расходов и ссылки строк с новым видом и старой
  // категорией вели бы в пустую ленту.
  const { stale, shownFilters } = useShownFilters(report, JSON.stringify(params), filters)

  // Сравнение — только когда и отчёт, и сравнительный ответ получены для текущих фильтров.
  // Пока ждём — строка сравнения занимает своё место (иначе кольцо и таблица сдвигались бы).
  let comparison: Comparison = null
  if (previous !== null) {
    if (stale || previousReport.isPending) {
      comparison = 'pending'
    } else if (previousReport.data && report.data) {
      const change = compareTotals(report.data.total, previousReport.data.total)
      comparison = change && comparisonText(change, previous, today, t)
    }
  }

  const isPending = !tooLong && (report.isPending || categoriesQuery.isPending)
  const showSkeleton = useDelayedLoading(isPending)
  const failed = failedQueries([report, categoriesQuery])

  let content
  if (tooLong) {
    content = <TooLongState />
  } else if (failed.length > 0) {
    content = <ReportError failed={failed} />
  } else if (isPending || !report.data) {
    content = showSkeleton ? <ReportSkeleton /> : null
  } else {
    content = (
      <ReportBody
        report={report.data}
        comparison={comparison}
        filters={shownFilters}
        stale={stale}
        today={today}
        categories={categoriesQuery.data?.items ?? []}
        empty={
          <NoOperationsState
            icon={IconChartPie}
            title={t.reports.empty[shownFilters.kind]}
            filtered={filtered}
            onResetFilters={onResetFilters}
          />
        }
      />
    )
  }

  return (
    <div className={classes.stack}>
      {/* «Расходы / Доходы» — сегменты, как переключатель вида в форме операции. */}
      <SegmentedChoice
        aria-label={t.reports.kind.label}
        value={filters.kind}
        onChange={(kind) => onChange({ kind })}
        options={KINDS.map((kind) => ({ value: kind, label: t.reports.kind[kind] }))}
      />
      <div aria-busy={stale || undefined}>{content}</div>
    </div>
  )
}
