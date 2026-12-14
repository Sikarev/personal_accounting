import { Button, Paper, Title, UnstyledButton } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { useId, useState } from 'react'

import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import { AccountRow } from './AccountRow'
import common from '../accounts.module.css'
import classes from './ArchiveBlock.module.css'

/** «Архив (N)» — раскрывающийся список архивных счетов с «Вернуть». */
export function ArchiveBlock({
  accounts,
  onOpen,
  onUnarchive,
}: {
  accounts: Account[]
  onOpen: (account: Account) => void
  onUnarchive: (account: Account) => void
}) {
  const t = useT()
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  if (accounts.length === 0) return null
  return (
    <section className={common.group}>
      <Title order={2} size="lg">
        <UnstyledButton
          className={classes.disclosure}
          aria-expanded={expanded}
          aria-controls={listId}
          data-archive-toggle
          onClick={() => setExpanded((v) => !v)}
        >
          {t.accounts.archive(accounts.length)}
          <IconChevronDown
            aria-hidden
            size={icons.size.md}
            stroke={icons.stroke}
            className={classes.chevron}
            data-expanded={expanded || undefined}
          />
        </UnstyledButton>
      </Title>
      {expanded && (
        <Paper withBorder radius="lg" className={common.listCard} id={listId}>
          <ul className={classes.plainList}>
            {accounts.map((account) => (
              <li key={account.id} className={classes.archivedItem}>
                <div className={classes.rowGrow}>
                  <AccountRow account={account} onOpen={onOpen} archived />
                </div>
                <Button
                  variant="subtle"
                  size="md"
                  onClick={() => onUnarchive(account)}
                  aria-label={`${t.accounts.actions.unarchive} «${account.name}»`}
                >
                  {t.accounts.actions.unarchive}
                </Button>
              </li>
            ))}
          </ul>
        </Paper>
      )}
    </section>
  )
}
