import { Text, Title } from '@mantine/core'
import { IconCalendarStats } from '@tabler/icons-react'
import { useId, useMemo } from 'react'

import type { MonthlyReport } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { formatCount } from '@/shared/lib/plural'
import { Money } from '@/shared/ui'
import type { ReportFilters } from '../../../model/reportFilters'
import { periodLabel, periodLead } from '../../../model/reportPeriod'
import {
  averageExpense,
  differenceDirection,
  isMonthlyEmpty,
  monthlyTotals,
} from '../../../model/trendReport'
import { MissingRatesNotice } from '../../components/MissingRatesNotice'
import { NoOperationsState } from '../../components/NoOperationsState'
import { ReportFrame } from '../../components/ReportFrame'
import { MonthlyChart } from './MonthlyChart'
import { MonthlyTable } from './MonthlyTable'
import classes from '../../ReportsPage.module.css'

export function MonthlyBody({
  report,
  filters,
  stale,
  today,
  filtered,
  onResetFilters,
}: {
  report: MonthlyReport
  /** Фильтры, по которым получен `report` (во время загрузки новых — прежние). */
  filters: ReportFilters
  stale: boolean
  today: string
  filtered: boolean
  onResetFilters: () => void
}) {
  const t = useT()
  const headingId = useId()
  const totals = useMemo(() => monthlyTotals(report.items), [report.items])
  const average = averageExpense(report.items, filters, today)
  const m = t.reports.monthly

  if (isMonthlyEmpty(report.items)) {
    return (
      <ReportFrame stale={stale}>
        <MissingRatesNotice codes={report.missingRates} />
        <NoOperationsState
          icon={IconCalendarStats}
          title={m.empty}
          filtered={filtered}
          onResetFilters={onResetFilters}
        />
      </ReportFrame>
    )
  }

  const direction = differenceDirection(totals.difference, report.currency)
  const abs = totals.difference < 0n ? -totals.difference : totals.difference

  return (
    <ReportFrame stale={stale}>
      <MissingRatesNotice codes={report.missingRates} />
      <section aria-labelledby={headingId} className={classes.report}>
        <div className={classes.headline}>
          {/* Главная мысль экрана — крупно (ux.md, раздел 1). */}
          <Title order={2} size="xl" id={headingId} className={classes.headlineText}>
            {periodLead(filters, today, t)}{' '}
            {direction === 'equal' ? (
              m.equal
            ) : (
              <>
                {m[direction]}{' '}
                <Money
                  amount={abs}
                  currency={report.currency}
                  roundToMajor
                  wrap
                  className={classes.inlineAmount}
                />
              </>
            )}
          </Title>
          {average && (
            <Text c="dimmed">
              {m.averageLead}{' '}
              <Money
                amount={average.amount}
                currency={report.currency}
                roundToMajor
                wrap
                className={classes.inlineAmount}
              />{' '}
              {m.averageTail(formatCount(average.months, m.fullMonths))}
            </Text>
          )}
        </div>
        <MonthlyChart items={report.items} currency={report.currency} filters={filters} />
        <MonthlyTable
          items={report.items}
          totals={totals}
          currency={report.currency}
          filters={filters}
          caption={m.table.caption(periodLabel(filters, today, t))}
        />
      </section>
    </ReportFrame>
  )
}
