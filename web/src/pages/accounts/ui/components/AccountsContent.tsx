import { Paper, Text } from '@mantine/core'
import { IconWallet } from '@tabler/icons-react'
import { useId, type ReactNode } from 'react'

import {
  archivedAccounts,
  balanceSummary,
  groupActiveAccounts,
} from '@/entities/account/model/accounts'
import { BalanceTotals } from '@/entities/account/ui'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import { AccountGroup } from './AccountGroup'
import { ArchiveBlock } from './ArchiveBlock'
import layout from '../accounts.module.css'

/** Загруженный экран: итог (или пустое состояние), группы счетов и архив. */
export function AccountsContent({
  accounts,
  onOpen,
  onReorder,
  onUnarchive,
  emptyAction,
}: {
  accounts: Account[]
  onOpen: (account: Account) => void
  onReorder: (ids: string[]) => void
  onUnarchive: (account: Account) => void
  emptyAction: ReactNode
}) {
  const t = useT()
  const groups = groupActiveAccounts(accounts)
  const archived = archivedAccounts(accounts)
  const hasActive = groups.shared.length + groups.private.length > 0
  const totalId = useId()

  return (
    <div className={layout.stack}>
      {hasActive ? (
        <Paper withBorder radius="lg" p="md" component="section" aria-labelledby={totalId}>
          <Text id={totalId} size="sm" c="dimmed">
            {t.accounts.total}
          </Text>
          {/* Итог — как на главной, но с копейками: здесь остаток сверяют с банком. */}
          <BalanceTotals summary={balanceSummary(accounts)} roundToMajor={false} />
        </Paper>
      ) : (
        <Paper withBorder radius="lg">
          <EmptyState
            icon={IconWallet}
            title={t.pages.accounts.emptyTitle}
            description={t.pages.accounts.emptyDescription}
            action={emptyAction}
          />
        </Paper>
      )}

      <AccountGroup
        title={t.accounts.shared}
        accounts={groups.shared}
        onOpen={onOpen}
        onReorder={onReorder}
      />
      <AccountGroup
        title={t.accounts.private}
        hint={t.accounts.privateHint}
        accounts={groups.private}
        onOpen={onOpen}
        onReorder={onReorder}
      />
      <ArchiveBlock accounts={archived} onOpen={onOpen} onUnarchive={onUnarchive} />
    </div>
  )
}
