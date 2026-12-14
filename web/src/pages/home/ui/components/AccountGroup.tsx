import { Text, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { useId } from 'react'

import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { formatCount } from '@/shared/lib/plural'
import { icons } from '@/theme'
import type { AccountGroupKey } from '../../model/collapsedGroups'
import { AccountRow } from './AccountRow'
import classes from './AccountGroup.module.css'

export function AccountGroup({
  group,
  title,
  accounts,
  collapsed,
  onToggle,
}: {
  group: AccountGroupKey
  title: string
  accounts: Account[]
  collapsed: boolean
  onToggle: (group: AccountGroupKey) => void
}) {
  const t = useT()
  const listId = useId()
  // Пустая группа не показывается (как на «Счетах»).
  if (accounts.length === 0) return null
  return (
    <div className={classes.group}>
      <Title order={3} size="md" className={classes.groupTitle}>
        <UnstyledButton
          className={classes.disclosure}
          aria-expanded={!collapsed}
          aria-controls={listId}
          onClick={() => onToggle(group)}
          data-account-group={group}
        >
          <span className={classes.disclosureText}>
            {title}
            <Text component="span" size="sm" c="dimmed" fw={400}>
              {formatCount(accounts.length, t.home.accountsCount)}
            </Text>
          </span>
          <IconChevronDown
            aria-hidden
            size={icons.size.md}
            stroke={icons.stroke}
            className={classes.chevron}
            data-expanded={!collapsed || undefined}
          />
        </UnstyledButton>
      </Title>
      {!collapsed && (
        <ul id={listId} className={classes.accountList} aria-label={t.accounts.listLabel(title)}>
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} />
          ))}
        </ul>
      )}
    </div>
  )
}
