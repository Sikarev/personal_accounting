import { Button, Paper, Text, Title } from '@mantine/core'
import { IconChevronRight } from '@tabler/icons-react'
import { useId } from 'react'
import { Link } from 'react-router'

import { balanceSummary, groupActiveAccounts } from '@/entities/account/model/accounts'
import { BalanceTotals } from '@/entities/account/ui'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { icons } from '@/theme'
import { useCollapsedGroups } from '../../hooks/useCollapsedGroups'
import { AccountGroup } from './AccountGroup'
import classes from './HomeAccounts.module.css'

/**
 * Баланс и счета — один блок (один запрос `GET /accounts`): крупно общий баланс в рублях
 * (валютные счета — по курсу ЦБ), под ним счета, общие и личные раздельно, каждая группа сворачивается. Архивные счета
 * не показываются. Строки — только для чтения: всё про счёт — на экране «Счета»
 * (ссылка «Все счета»), чтобы на главной не было лишних остановок табуляции.
 */
export function HomeAccounts({ accounts }: { accounts: readonly Account[] }) {
  const t = useT()
  const balanceId = useId()
  const groups = groupActiveAccounts(accounts)
  const [collapsed, toggle] = useCollapsedGroups()
  const hasActive = groups.shared.length + groups.private.length > 0

  return (
    <Paper
      component="section"
      aria-labelledby={balanceId}
      withBorder
      radius="lg"
      className={classes.accountsCard}
    >
      <div className={classes.balance}>
        <Title id={balanceId} order={2} size="sm" fw={500} c="dimmed">
          {t.home.balanceTitle}
        </Title>
        <BalanceTotals summary={balanceSummary(accounts)} />
      </div>

      {hasActive ? (
        (['shared', 'private'] as const).map((key) => (
          <AccountGroup
            key={key}
            group={key}
            title={key === 'shared' ? t.accounts.shared : t.accounts.private}
            accounts={groups[key]}
            collapsed={collapsed[key]}
            onToggle={toggle}
          />
        ))
      ) : (
        <Text size="sm" c="dimmed" className={classes.noAccounts}>
          {t.home.noActiveAccounts}
        </Text>
      )}

      <div className={classes.cardFooter}>
        <Button
          component={Link}
          to={paths.accounts}
          variant="subtle"
          size="md"
          rightSection={<IconChevronRight size={icons.size.md} stroke={icons.stroke} />}
        >
          {t.home.allAccounts}
        </Button>
      </div>
    </Paper>
  )
}
