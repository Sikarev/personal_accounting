import { VisuallyHidden } from '@mantine/core'
import { Link } from 'react-router'

import { Money } from '@/shared/ui'
import type { ReportKind } from '../../../model/reportFilters'
import { CellLabel } from './CellLabel'
import common from '../../reports.module.css'
import classes from '../../components/TrendTable.module.css'

export function AmountLink({
  kind,
  label,
  amount,
  currency,
  href,
  context,
}: {
  kind: ReportKind
  label: string
  amount: number
  currency: string
  href: string
  /** Для диктора после суммы: « — доходы, Ноябрь 2026» (в списке ссылок сумма одна непонятна). */
  context: string
}) {
  return (
    <td role="cell" className={classes.trendCell} data-kind={kind}>
      <CellLabel>{label}</CellLabel>
      {amount === 0 ? (
        <span className={classes.cellValue}>
          <Money amount={0} currency={currency} roundToMajor />
        </span>
      ) : (
        <Link to={href} className={`${classes.cellValue} ${classes.amountLink}`}>
          <Money
            amount={amount}
            currency={currency}
            roundToMajor
            wrap
            className={common.inlineAmount}
          />
          <VisuallyHidden>{context}</VisuallyHidden>
        </Link>
      )}
    </td>
  )
}
