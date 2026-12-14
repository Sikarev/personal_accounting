import { Button, Paper } from '@mantine/core'
import { IconAlertCircle, IconPlus } from '@tabler/icons-react'

import { groupActiveAccounts } from '@/entities/account/model/accounts'
import { apiErrorText, useListAccounts, useListCurrencies, type Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useSheetState } from '@/shared/lib/useSheetState'
import { EmptyState, PageHeader, PendingButton, ResponsiveSheet } from '@/shared/ui'
import { icons } from '@/theme'
import { useAccountActions } from '../hooks/useAccountActions'
import { useFocusAfterMove } from '../hooks/useFocusAfterMove'
import { focusTargets } from '../model/focusTargets'
import { sheetTitle, type ActFromSheet, type Sheet } from '../model/sheet'
import { AccountsContent } from './components/AccountsContent'
import { AccountSheetContent } from './components/AccountSheetContent'
import { AccountsSkeleton } from './components/AccountsSkeleton'

/**
 * Экран «Счета» (requirements 5.4, 6): остатки, общий итог в рублях, общие и личные
 * раздельно, порядок перетаскиванием, архив. Касание строки — окно счёта, где
 * правка, корректировка остатка, архив и удаление.
 */
export function AccountsPage() {
  const t = useT()
  const query = useListAccounts()
  const currenciesQuery = useListCurrencies()
  const currencies = currenciesQuery.data?.items ?? []
  const actions = useAccountActions()
  const showSkeleton = useDelayedLoading(query.isPending)

  const accounts = query.data?.items ?? []
  const groups = groupActiveAccounts(accounts)
  const hasActive = groups.shared.length + groups.private.length > 0

  const accountSheet = useSheetState<Sheet>()
  const sheet = accountSheet.content
  const { focusWhenMoved, cancelPendingFocus } = useFocusAfterMove(accounts)

  const actFromSheet: ActFromSheet = (account, run) => {
    const targets = focusTargets(accounts, account)
    cancelPendingFocus()
    // Окно закрылось — фокус ставим, как только строка ушла с места (обычно уже ушла).
    accountSheet.closeThen(() => focusWhenMoved(account, targets))
    run(account)
  }

  const unarchiveFromList = (account: Account) => {
    const targets = focusTargets(accounts, account)
    void actions.unarchive(account)
    focusWhenMoved(account, targets)
  }

  const createButton = (
    <Button
      size="md"
      leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
      onClick={() => accountSheet.open({ kind: 'create' })}
      data-create-account
    >
      {t.accounts.create}
    </Button>
  )

  let content
  if (query.isPending) {
    content = showSkeleton ? <AccountsSkeleton /> : null
  } else if (query.isError && !query.data) {
    content = (
      <Paper withBorder radius="lg">
        <EmptyState
          icon={IconAlertCircle}
          title={t.accounts.loadError}
          description={apiErrorText(query.error, t)}
          action={
            <PendingButton
              variant="default"
              size="md"
              pending={query.isFetching}
              onClick={() => void query.refetch()}
            >
              {t.errors.retry}
            </PendingButton>
          }
        />
      </Paper>
    )
  } else {
    content = (
      <AccountsContent
        accounts={accounts}
        onOpen={(account) => accountSheet.open({ kind: 'edit', id: account.id })}
        onReorder={actions.reorder}
        onUnarchive={unarchiveFromList}
        emptyAction={createButton}
      />
    )
  }

  return (
    <>
      <PageHeader title={t.nav.accounts} actions={hasActive && createButton} wrapActions />
      {content}
      <ResponsiveSheet
        opened={accountSheet.opened}
        onClose={accountSheet.close}
        title={sheetTitle(sheet, t)}
        fullHeight={sheet?.kind !== 'adjust'}
        returnFocus={accountSheet.returnFocus}
        onExitTransitionEnd={accountSheet.handleClosed}
      >
        {sheet && (
          <AccountSheetContent
            // Новое окно — новая форма: введённое в другом окне не переносится.
            key={`${sheet.kind}-${'id' in sheet ? sheet.id : ''}`}
            sheet={sheet}
            accounts={accounts}
            currencies={currencies}
            onClose={accountSheet.close}
            onAdjust={(account) => accountSheet.show({ kind: 'adjust', id: account.id })}
            actions={actions}
            onAct={actFromSheet}
          />
        )}
      </ResponsiveSheet>
    </>
  )
}
