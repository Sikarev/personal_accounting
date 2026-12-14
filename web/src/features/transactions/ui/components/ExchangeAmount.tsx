import { Stack, Text } from '@mantine/core'

import { minorUnitsOf } from '@/entities/account/model/accounts'
import type { Account, Currency } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { evaluateAmount } from '@/shared/lib/amountExpression'
import { formatExchangeRate } from '@/shared/lib/money'
import { AmountInput } from '@/shared/ui'
import classes from './ExchangeAmount.module.css'

/** Перевод между валютами: сумма зачисления и получившийся курс под ней. */
export function ExchangeAmount({
  exchange,
  currencies,
  amount,
  value,
  onChange,
  error,
}: {
  exchange: { from: Account; to: Account }
  currencies: readonly Currency[]
  /** Текст суммы списания — для курса. */
  amount: string
  value: string
  onChange: (text: string) => void
  error?: string
}) {
  const t = useT()
  const fromMinorUnits = minorUnitsOf(exchange.from.currency, currencies)
  const toMinorUnits = minorUnitsOf(exchange.to.currency, currencies)
  const from = evaluateAmount(amount, fromMinorUnits, t)
  const to = evaluateAmount(value, toMinorUnits, t)
  const rate =
    from.ok && to.ok
      ? formatExchangeRate(from.value, exchange.from.currency, to.value, exchange.to.currency, {
          fromMinorUnits,
          toMinorUnits,
        })
      : null

  return (
    <Stack gap="xs">
      <AmountInput
        label={t.transactions.toAmount}
        value={value}
        onChange={onChange}
        currency={exchange.to.currency}
        minorUnits={toMinorUnits}
        error={error}
        required
      />
      {rate && (
        <Text size="sm" c="dimmed" className={classes.rate}>
          {t.transactions.rate(rate)}
        </Text>
      )}
    </Stack>
  )
}
