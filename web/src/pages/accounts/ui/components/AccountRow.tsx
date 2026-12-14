import { Text, UnstyledButton } from '@mantine/core'

import { AccountBalance, AccountMark } from '@/entities/account/ui'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { Money } from '@/shared/ui'
import classes from './AccountRow.module.css'

/** Строка счёта; ставится внутрь карточки `listCard` — по её ширине перестраивается. */
export function AccountRow({
  account,
  onOpen,
  archived,
}: {
  account: Account
  onOpen: (account: Account) => void
  /** Архивный счёт: остаток мелко под названием — справа место для «Вернуть». */
  archived?: boolean
}) {
  const t = useT()
  const meta = (
    <>
      {t.accounts.types[account.type]}
      {!account.includeInTotal && ` · ${t.accounts.excluded}`}
    </>
  )
  return (
    <UnstyledButton
      className={classes.row}
      onClick={() => onOpen(account)}
      data-account-row={account.id}
    >
      <span className={classes.mark}>
        <AccountMark type={account.type} color={account.color} />
      </span>
      <span className={classes.rowMain}>
        <span className={classes.rowText}>
          <Text component="span" truncate="end" fw={500} className={classes.line}>
            {account.name}
          </Text>
          <Text component="span" size="xs" c="dimmed" truncate="end" className={classes.line}>
            {archived ? (
              <>
                <Money amount={account.balance} currency={account.currency} /> · {meta}
              </>
            ) : (
              meta
            )}
          </Text>
        </span>
        {!archived && <AccountBalance account={account} fw={500} wrap className={classes.amount} />}
      </span>
    </UnstyledButton>
  )
}
