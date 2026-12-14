import { Fragment } from 'react'

import { Money } from '@/shared/ui/Money/Money'
import type { CurrencyAmount } from '../../../model/accounts'
import classes from '../BalanceTotals.module.css'

/**
 * «500 $», «500 $ и 1 200 €», «500 $, 1 200 € и 30 ¥». Каждая сумма — inline-block:
 * иначе браузер рвал бы её в первой точке переноса (`<wbr>`) посреди предложения
 * («1 | 200 €»), даже если целиком она помещается на следующей строке. По разрядам
 * сумма переносится, только если одна не влезает в строку.
 */
export function AmountList({
  totals,
  roundToMajor,
  and,
}: {
  totals: readonly CurrencyAmount[]
  roundToMajor: boolean
  and: string
}) {
  return totals.map((item, i) => (
    <Fragment key={item.currency}>
      {i > 0 && (i === totals.length - 1 ? ` ${and} ` : ', ')}
      <Money
        amount={item.amount}
        currency={item.currency}
        roundToMajor={roundToMajor}
        wrap
        className={classes.inlineAmount}
      />
    </Fragment>
  ))
}
