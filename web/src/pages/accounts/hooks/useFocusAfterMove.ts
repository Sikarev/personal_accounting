import { useEffect, useRef } from 'react'

import type { Account } from '@/shared/api'
import { focusFirst } from '../model/focusTargets'

/**
 * Фокус после действия, которое убирает строку счёта с места (архив, возврат, удаление).
 *
 * Ставим его только тогда, когда список на экране уже перерисован с этим изменением.
 * Ждать «пару кадров» нельзя: кэш TanStack Query оповещает компоненты через `setTimeout`,
 * и под нагрузкой кадры успевали раньше перерисовки — фокус вставал на ещё не исчезнувший
 * «Архив (N)» и вместе с ним уходил на `body`. Если запрос не удался и счёт откатился,
 * ожидание так и не сработает — его сбросит следующее такое действие.
 */
export function useFocusAfterMove(accounts: Account[]) {
  const renderedAccounts = useRef(accounts)
  const pendingFocus = useRef<{ account: Account; targets: string[] } | null>(null)

  const focusIfRendered = () => {
    const pending = pendingFocus.current
    if (!pending) return
    const now = renderedAccounts.current.find((a) => a.id === pending.account.id)
    // Счёт на экране ещё в прежнем состоянии — ждём следующей перерисовки списка.
    if (now && now.archivedAt === pending.account.archivedAt) return
    pendingFocus.current = null
    focusFirst(pending.targets)
  }

  useEffect(() => {
    renderedAccounts.current = accounts
    focusIfRendered()
  })

  return {
    /** `account` — счёт до действия: по нему видно, что строка ещё на прежнем месте. */
    focusWhenMoved: (account: Account, targets: string[]) => {
      pendingFocus.current = { account, targets }
      focusIfRendered()
    },
    cancelPendingFocus: () => {
      pendingFocus.current = null
    },
  }
}
