import { useId, useState } from 'react'

import type { MonthlyReportItem } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { Money } from '@/shared/ui'
import { monthFeedLink, type ReportFilters } from '../../../model/reportFilters'
import { monthLabel, tableRows, type MonthlyTotals } from '../../../model/trendReport'
import { ShowAllButton } from '../../components/ShowAllButton'
import { AmountLink } from './AmountLink'
import { CellLabel } from './CellLabel'
import common from '../../reports.module.css'
import classes from '../../components/TrendTable.module.css'

/**
 * Таблица отчёта по месяцам — текстовый эквивалент графика: месяц, доходы, расходы,
 * разница; внизу «Итого» за весь период. Новые месяцы сверху, как в ленте; больше
 * 12 месяцев — свёрнуто, остальные по кнопке.
 *
 * Доходы и расходы месяца — две отдельные ссылки в ленту (с `kind=income` и
 * `kind=expense`): сумма, на которую нажали, — ровно то, что покажет лента. Ссылка
 * на месяц без вида смешала бы в ленте доходы, расходы и переводы, и сверить сумму
 * было бы не с чем. У нулевой суммы ссылки нет — лента была бы пустой.
 *
 * Роли ARIA повторяют родные: в узком блоке строки перестраиваются через display (CSS),
 * а смена display у элементов таблицы в части браузеров стирает её смысл для диктора.
 */
export function MonthlyTable({
  items,
  totals,
  currency,
  filters,
  caption,
}: {
  items: MonthlyReportItem[]
  totals: MonthlyTotals
  currency: string
  filters: ReportFilters
  caption: string
}) {
  const t = useT()
  const id = useId()
  const [expanded, setExpanded] = useState(false)
  const rows = tableRows(items, expanded)
  const s = t.reports.monthly.series

  return (
    <div className={classes.tableBlock}>
      <table className={classes.trendTable} role="table" id={id} data-columns="4">
        <caption className={common.visuallyHidden}>{caption}</caption>
        <thead className={classes.trendHead} role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              {t.reports.monthly.table.month}
            </th>
            <th scope="col" role="columnheader">
              {s.income}
            </th>
            <th scope="col" role="columnheader">
              {s.expense}
            </th>
            <th scope="col" role="columnheader">
              {s.difference}
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((item) => {
            const month = monthLabel(item.month, t)
            return (
              <tr key={item.month} role="row" className={classes.trendRow}>
                <th scope="row" role="rowheader" className={classes.trendLabel}>
                  {month}
                </th>
                <AmountLink
                  kind="income"
                  label={s.income}
                  amount={item.income}
                  currency={currency}
                  href={monthFeedLink(filters, item.month, 'income')}
                  context={t.reports.monthly.table.linkContext(s.income.toLowerCase(), month)}
                />
                <AmountLink
                  kind="expense"
                  label={s.expense}
                  amount={item.expense}
                  currency={currency}
                  href={monthFeedLink(filters, item.month, 'expense')}
                  context={t.reports.monthly.table.linkContext(s.expense.toLowerCase(), month)}
                />
                <td role="cell" className={classes.trendCell}>
                  <CellLabel>{s.difference}</CellLabel>
                  <span className={classes.cellValue}>
                    <Money
                      amount={item.income - item.expense}
                      currency={currency}
                      roundToMajor
                      variant="flow"
                      wrap
                      className={common.inlineAmount}
                    />
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot role="rowgroup">
          <tr role="row" className={classes.trendRow} data-total>
            <th scope="row" role="rowheader" className={classes.trendLabel}>
              {t.reports.monthly.table.total}
            </th>
            <td role="cell" className={classes.trendCell}>
              <CellLabel>{s.income}</CellLabel>
              <Money
                amount={totals.income}
                currency={currency}
                roundToMajor
                wrap
                fw={600}
                className={common.inlineAmount}
              />
            </td>
            <td role="cell" className={classes.trendCell}>
              <CellLabel>{s.expense}</CellLabel>
              <Money
                amount={totals.expense}
                currency={currency}
                roundToMajor
                wrap
                fw={600}
                className={common.inlineAmount}
              />
            </td>
            <td role="cell" className={classes.trendCell}>
              <CellLabel>{s.difference}</CellLabel>
              <Money
                amount={totals.difference}
                currency={currency}
                roundToMajor
                variant="flow"
                wrap
                className={common.inlineAmount}
                fw={600}
              />
            </td>
          </tr>
        </tfoot>
      </table>
      <ShowAllButton
        total={items.length}
        expanded={expanded}
        onToggle={() => setExpanded((v) => !v)}
        controls={id}
      />
    </div>
  )
}
