import { archivedAccounts, groupActiveAccounts } from '@/entities/account/model/accounts'
import type { Account } from '@/shared/api'

/** Атрибуты, по которым экран находит, куда поставить фокус после архива и удаления. */
const FOCUS = {
  row: (id: string) => `[data-account-row="${id}"]`,
  archiveToggle: '[data-archive-toggle]',
  create: '[data-create-account]',
}

/**
 * Куда перевести фокус, когда счёт исчезает со своего места (архив, удаление, возврат
 * из архива): на соседнюю строку той же группы, иначе на «Архив (N)», иначе на сам счёт
 * на новом месте, иначе на «Создать счёт». Без этого фокус остался бы на удалённом
 * элементе — то есть на `body`.
 */
export function focusTargets(accounts: Account[], account: Account): string[] {
  const list =
    account.archivedAt === null
      ? groupActiveAccounts(accounts)[account.visibility]
      : archivedAccounts(accounts)
  const index = list.findIndex((a) => a.id === account.id)
  const neighbor = list[index + 1] ?? list[index - 1]
  return [
    ...(neighbor ? [FOCUS.row(neighbor.id)] : []),
    FOCUS.archiveToggle,
    FOCUS.row(account.id),
    FOCUS.create,
  ]
}

/**
 * Поставить фокус на первый найденный элемент. Вызывать, когда изменение уже на экране
 * (`useFocusAfterMove`); два кадра — запас на закрытие окна Mantine.
 */
export function focusFirst(selectors: string[]) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const selector of selectors) {
        const el = document.querySelector<HTMLElement>(selector)
        if (el) {
          el.focus()
          return
        }
      }
    }),
  )
}
