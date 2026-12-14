import { Button } from '@mantine/core'
import { IconWallet } from '@tabler/icons-react'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { EmptyState } from '@/shared/ui'
import classes from '../../ReportsPage.module.css'

export function NoBalanceState({ reason }: { reason: 'noAccounts' | 'noneInTotal' }) {
  const t = useT()
  const texts = t.reports.balance[reason]
  return (
    <div className={classes.card}>
      <EmptyState
        icon={IconWallet}
        title={texts.title}
        description={texts.description}
        action={
          <Button
            component={Link}
            to={paths.accounts}
            variant={reason === 'noAccounts' ? 'light' : 'default'}
            size="md"
          >
            {reason === 'noAccounts' ? t.accounts.create : t.reports.balance.noneInTotal.action}
          </Button>
        }
      />
    </div>
  )
}
