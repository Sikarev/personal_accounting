import { Button } from '@mantine/core'
import {
  IconArchive,
  IconArrowBackUp,
  IconArrowDown,
  IconArrowUp,
  IconScale,
  IconTrash,
} from '@tabler/icons-react'

import { groupActiveAccounts } from '@/entities/account/model/accounts'
import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import type { AccountActions } from '../../hooks/useAccountActions'
import type { ActFromSheet } from '../../model/sheet'
import classes from './AccountSheetActions.module.css'

/** Действия со счётом под формой правки: порядок, корректировка, архив и удаление. */
export function AccountSheetActions({
  account,
  accounts,
  actions,
  onAdjust,
  onAct,
}: {
  account: Account
  accounts: Account[]
  actions: AccountActions
  onAdjust: (account: Account) => void
  onAct: ActFromSheet
}) {
  const t = useT()
  const archived = account.archivedAt !== null
  const act = (run: (account: Account) => unknown) => () => onAct(account, run)

  // «Выше» / «Ниже» — порядок без перетаскивания (WCAG 2.5.7): для указателя без
  // перетаскивания и для экранного диктора на телефоне. Тот же оптимистичный
  // PUT /accounts/order. Окно остаётся открытым, фокус — на нажатой кнопке; у крайних
  // позиций кнопка не отключается (`disabled` сбросил бы фокус), а помечается aria-disabled.
  const group = groupActiveAccounts(accounts)[account.visibility]
  const index = group.findIndex((a) => a.id === account.id)
  const move = (delta: -1 | 1) => () => {
    const target = index + delta
    if (index < 0 || target < 0 || target >= group.length) return
    const ids = group.map((a) => a.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    void actions.reorder(ids)
  }
  const atTop = index <= 0
  const atBottom = index < 0 || index >= group.length - 1

  return (
    <div className={classes.actions}>
      {!archived && group.length > 1 && (
        <div role="group" aria-label={t.accounts.actions.orderLabel} className={classes.order}>
          <Button
            variant="default"
            size="md"
            leftSection={<IconArrowUp size={icons.size.md} stroke={icons.stroke} />}
            aria-disabled={atTop || undefined}
            data-disabled={atTop || undefined}
            onClick={move(-1)}
          >
            {t.accounts.actions.moveUp}
          </Button>
          <Button
            variant="default"
            size="md"
            leftSection={<IconArrowDown size={icons.size.md} stroke={icons.stroke} />}
            aria-disabled={atBottom || undefined}
            data-disabled={atBottom || undefined}
            onClick={move(1)}
          >
            {t.accounts.actions.moveDown}
          </Button>
        </div>
      )}
      {!archived && (
        <Button
          variant="default"
          size="md"
          leftSection={<IconScale size={icons.size.md} stroke={icons.stroke} />}
          onClick={() => onAdjust(account)}
        >
          {t.accounts.actions.adjust}
        </Button>
      )}
      <Button
        variant="default"
        size="md"
        leftSection={
          archived ? (
            <IconArrowBackUp size={icons.size.md} stroke={icons.stroke} />
          ) : (
            <IconArchive size={icons.size.md} stroke={icons.stroke} />
          )
        }
        onClick={act(archived ? actions.unarchive : actions.archive)}
      >
        {archived ? t.accounts.actions.unarchiveLong : t.accounts.actions.archive}
      </Button>
      {/* Удалить можно только счёт без операций; иначе — только архив. */}
      {!account.hasTransactions && (
        <Button
          variant="default"
          size="md"
          leftSection={<IconTrash size={icons.size.md} stroke={icons.stroke} />}
          onClick={act(actions.remove)}
        >
          {t.accounts.actions.delete}
        </Button>
      )}
    </div>
  )
}
