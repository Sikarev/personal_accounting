import { Paper, Text, Title } from '@mantine/core'
import { useId } from 'react'

import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { SortableList } from '@/shared/ui'
import { AccountRow } from './AccountRow'
import common from '../accounts.module.css'

/** Группа активных счетов («Общие» или «Личные») с порядком перетаскиванием. */
export function AccountGroup({
  title,
  hint,
  accounts,
  onOpen,
  onReorder,
}: {
  title: string
  hint?: string
  accounts: Account[]
  onOpen: (account: Account) => void
  onReorder: (ids: string[]) => void
}) {
  const t = useT()
  const headingId = useId()
  // Пустая группа не показывается.
  if (accounts.length === 0) return null
  return (
    <section aria-labelledby={headingId} className={common.group}>
      <div>
        <Title id={headingId} order={2} size="lg">
          {title}
        </Title>
        {hint && (
          <Text size="sm" c="dimmed">
            {hint}
          </Text>
        )}
      </div>
      <Paper withBorder radius="lg" className={common.listCard}>
        <SortableList
          items={accounts}
          getId={(a) => a.id}
          getLabel={(a) => a.name}
          aria-label={t.accounts.listLabel(title)}
          onReorder={onReorder}
          renderItem={(account) => <AccountRow account={account} onOpen={onOpen} />}
        />
      </Paper>
    </section>
  )
}
