import { Text, Title } from '@mantine/core'
import { useId, useMemo, useState, type ReactNode } from 'react'

import type { CategoryReport } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { Money } from '@/shared/ui'
import { buildCategoryRows, donutSegments } from '../../../model/categoryReport'
import type { ReportFilters } from '../../../model/reportFilters'
import { periodLabel, periodLead } from '../../../model/reportPeriod'
import { MissingRatesNotice } from '../../components/MissingRatesNotice'
import { ReportFrame } from '../../components/ReportFrame'
import { CategoryDonut } from './CategoryDonut'
import { CategoryTable } from './CategoryTable'
import classes from '../../ReportsPage.module.css'

/** Строка сравнения: текст, «ждём» (место занято) или её нет. */
export type Comparison = string | 'pending' | null

export function ReportBody({
  report,
  comparison,
  filters,
  stale,
  today,
  categories,
  empty,
}: {
  report: CategoryReport
  comparison: Comparison
  /** Фильтры, по которым получен `report` (во время загрузки новых — прежние). */
  filters: ReportFilters
  /** Показан прежний отчёт, пока грузится новый: блок приглушён и не реагирует на действия. */
  stale: boolean
  today: string
  categories: Parameters<typeof buildCategoryRows>[1]
  empty: ReactNode
}) {
  const t = useT()
  const headingId = useId()
  const rows = useMemo(
    () => buildCategoryRows(report.items, categories),
    [report.items, categories],
  )
  const segments = useMemo(() => donutSegments(rows), [rows])
  // Подсвеченная категория: наведение на сегмент подсвечивает строку таблицы.
  const [active, setActive] = useState<string | null>(null)

  const notice = <MissingRatesNotice codes={report.missingRates} />

  if (rows.length === 0) {
    return (
      <ReportFrame stale={stale}>
        {notice}
        {empty}
      </ReportFrame>
    )
  }

  return (
    <ReportFrame stale={stale}>
      {notice}
      <section aria-labelledby={headingId} className={classes.report}>
        <div className={classes.headline}>
          {/* Главная мысль экрана — крупно (ux.md, раздел 1). */}
          <Title order={2} size="xl" id={headingId} className={classes.headlineText}>
            {periodLead(filters, today, t)}{' '}
            {filters.kind === 'expense' ? t.reports.headline.spent : t.reports.headline.received}{' '}
            <Money amount={report.total} currency={report.currency} roundToMajor wrap />
          </Title>
          {comparison === 'pending' ? (
            <Text c="dimmed" aria-hidden>
              {' '}
            </Text>
          ) : (
            comparison !== null && <Text c="dimmed">{comparison}</Text>
          )}
        </div>
        <div className={classes.reportBody}>
          <CategoryDonut
            segments={segments}
            total={report.total}
            currency={report.currency}
            filters={filters}
            active={active}
            onActiveChange={setActive}
          />
          <CategoryTable
            rows={rows}
            total={report.total}
            currency={report.currency}
            filters={filters}
            caption={t.reports.table.caption(
              t.reports.kind[filters.kind],
              periodLabel(filters, today, t),
            )}
            highlighted={active}
          />
        </div>
      </section>
    </ReportFrame>
  )
}
