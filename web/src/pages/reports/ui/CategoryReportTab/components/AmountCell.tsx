import { Text } from '@mantine/core'

import { useT } from '@/shared/i18n'
import { Money } from '@/shared/ui'
import { formatShare } from '../../../model/reportPeriod'
import classes from '../../ReportsPage.module.css'

/** Сумма (до рублей, ux.md раздел 2) и под ней доля от общего итога. */
export function AmountCell({
  amount,
  total,
  currency,
  strong,
}: {
  amount: number
  total: number
  currency: string
  strong?: boolean
}) {
  const t = useT()
  return (
    <td role="cell" className={classes.amountCell}>
      <Money
        amount={amount}
        currency={currency}
        roundToMajor
        wrap
        fw={strong ? 600 : 500}
        component="div"
      />
      <Text size="sm" c="dimmed">
        {formatShare(amount, total, t)}
      </Text>
    </td>
  )
}
