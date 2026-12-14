import { Text, Title } from '@mantine/core'
import { useId } from 'react'

import type { BalanceReport } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { formatPeriod } from '@/shared/lib/date'
import { Money } from '@/shared/ui'
import type { ReportFilters } from '../../../model/reportFilters'
import { periodLabel } from '../../../model/reportPeriod'
import { balanceChange } from '../../../model/trendReport'
import { MissingRatesNotice } from '../../components/MissingRatesNotice'
import { ReportFrame } from '../../components/ReportFrame'
import { BalanceChart } from './BalanceChart'
import { BalanceTable } from './BalanceTable'
import classes from '../../ReportsPage.module.css'

export function BalanceBody({
  report,
  startBalance,
  changePending,
  filters,
  stale,
  today,
}: {
  report: BalanceReport
  /** Остаток на начало периода; `undefined` — неизвестен (ждём или запрос не удался). */
  startBalance: number | undefined
  /** Остаток на начало ещё грузится: место под строку изменения занято. */
  changePending: boolean
  /** Фильтры, по которым получен `report` (во время загрузки новых — прежние). */
  filters: ReportFilters
  stale: boolean
  today: string
}) {
  const t = useT()
  const headingId = useId()
  const b = t.reports.balance
  const last = report.items[report.items.length - 1]
  const change =
    startBalance === undefined ? null : balanceChange(startBalance, report.items, report.currency)
  if (!last) return null
  const since = formatPeriod(filters.from, filters.from, today)

  return (
    <ReportFrame stale={stale}>
      <MissingRatesNotice codes={report.missingRates} text={b.missingRates(report.missingRates)} />
      <section aria-labelledby={headingId} className={classes.report}>
        <div className={classes.headline}>
          {/* Главная мысль экрана — крупно (ux.md, раздел 1). */}
          <Title order={2} size="xl" id={headingId} className={classes.headlineText}>
            {b.headline(formatPeriod(last.date, last.date, today))}{' '}
            <Money
              amount={last.balance}
              currency={report.currency}
              roundToMajor
              variant="balance"
              wrap
              className={classes.inlineAmount}
            />
          </Title>
          {change ? (
            <Text c="dimmed">
              {change.direction === 'same' ? (
                b.same(since)
              ) : (
                <>
                  {b[change.direction](since)}{' '}
                  <Money
                    amount={change.amount}
                    currency={report.currency}
                    roundToMajor
                    wrap
                    className={classes.inlineAmount}
                  />
                </>
              )}
            </Text>
          ) : (
            changePending && (
              <Text c="dimmed" aria-hidden>
                {' '}
              </Text>
            )
          )}
        </div>
        <BalanceChart
          items={report.items}
          step={report.step}
          currency={report.currency}
          filters={filters}
          today={today}
        />
        <BalanceTable
          items={report.items}
          currency={report.currency}
          today={today}
          caption={b.table.caption(periodLabel(filters, today, t))}
        />
      </section>
    </ReportFrame>
  )
}
