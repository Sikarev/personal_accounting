import { Text } from '@mantine/core'

import { AccountBalance, AccountMark } from '@/entities/account/ui'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import classes from './AccountRow.module.css'

/** Строка счёта, как на «Счетах»: метка · название и тип · остаток (у валютного — с эквивалентом). */
export function AccountRow({ account }: { account: Account }) {
  const t = useT()
  return (
    <li className={classes.accountRow}>
      <span className={classes.mark}>
        <AccountMark type={account.type} color={account.color} />
      </span>
      <span className={classes.rowMain}>
        <span className={classes.rowText}>
          <Text component="span" truncate="end" fw={500} className={classes.line}>
            {account.name}
          </Text>
          <Text component="span" size="xs" c="dimmed" truncate="end" className={classes.line}>
            {t.accounts.types[account.type]}
            {!account.includeInTotal && ` · ${t.accounts.excluded}`}
          </Text>
        </span>
        <AccountBalance account={account} fw={500} wrap className={classes.amount} />
      </span>
    </li>
  )
}
