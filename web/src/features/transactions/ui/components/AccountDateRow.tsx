import { Stack, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'

import { AccountPicker } from '@/entities/account/ui'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { DateQuickPicker } from '@/shared/ui'
import { icons } from '@/theme'
import type { TransactionFormValues } from '../../model/formState'
import classes from './AccountDateRow.module.css'

/** Компактная строка «счёт · дата»; у перевода — два счёта. Ошибки полей — одной строкой. */
export function AccountDateRow({
  accounts,
  values,
  today,
  error,
  onAccountChange,
  onTransferChange,
  onDateChange,
}: {
  accounts: readonly Account[]
  values: TransactionFormValues
  today: string
  error: string
  onAccountChange: (field: 'expenseAccountId' | 'incomeAccountId', id: string) => void
  onTransferChange: (side: 'from' | 'to', id: string) => void
  onDateChange: (date: string) => void
}) {
  const t = useT()
  const { kind } = values
  return (
    <Stack gap="xs">
      <div className={classes.context}>
        {kind === 'transfer' ? (
          <>
            <AccountPicker
              accounts={accounts}
              value={values.fromAccountId}
              onChange={(id) => onTransferChange('from', id)}
              label={t.transactions.from}
            />
            <IconArrowRight
              aria-hidden
              size={icons.size.md}
              stroke={icons.stroke}
              className={classes.separator}
            />
            <AccountPicker
              accounts={accounts}
              value={values.toAccountId}
              onChange={(id) => onTransferChange('to', id)}
              label={t.transactions.to}
            />
          </>
        ) : (
          <AccountPicker
            accounts={accounts}
            value={kind === 'expense' ? values.expenseAccountId : values.incomeAccountId}
            onChange={(id) =>
              onAccountChange(kind === 'expense' ? 'expenseAccountId' : 'incomeAccountId', id)
            }
            label={t.transactions.account}
          />
        )}
        <DateQuickPicker value={values.date} today={today} onChange={onDateChange} />
      </div>
      {error && (
        <Text size="sm" role="alert" className={classes.rowError}>
          {error}
        </Text>
      )}
    </Stack>
  )
}
