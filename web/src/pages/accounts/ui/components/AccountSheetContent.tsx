import { AccountForm } from '@/features/accounts/ui/AccountForm'
import type { Account, Currency } from '@/shared/api'
import type { AccountActions } from '../../hooks/useAccountActions'
import type { ActFromSheet, Sheet } from '../../model/sheet'
import { AccountSheetActions } from './AccountSheetActions'
import { AdjustBalanceForm } from './AdjustBalanceForm'

/** Содержимое окна счёта: создание, правка с действиями или корректировка остатка. */
export function AccountSheetContent({
  sheet,
  accounts,
  currencies,
  onClose,
  onAdjust,
  actions,
  onAct,
}: {
  sheet: Sheet
  accounts: Account[]
  currencies: Currency[]
  onClose: () => void
  onAdjust: (account: Account) => void
  actions: AccountActions
  onAct: ActFromSheet
}) {
  if (sheet.kind === 'create') {
    return <AccountForm account={null} currencies={currencies} onDone={onClose} />
  }
  // Счёт берём из кэша: в окне всегда свежий остаток. Пропал (удалён) — показывать нечего.
  const account = accounts.find((a) => a.id === sheet.id)
  if (!account) return null

  if (sheet.kind === 'adjust') {
    return <AdjustBalanceForm account={account} currencies={currencies} onDone={onClose} />
  }

  return (
    <AccountForm
      account={account}
      currencies={currencies}
      onDone={onClose}
      footer={
        <AccountSheetActions
          account={account}
          accounts={accounts}
          actions={actions}
          onAdjust={onAdjust}
          onAct={onAct}
        />
      }
    />
  )
}
