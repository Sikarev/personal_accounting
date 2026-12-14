import { useCallback, useEffect, useRef } from 'react'

import { useEditSheet } from '@/features/transactions/hooks/useEditSheet'
import { useTransactionActions } from '@/features/transactions/hooks/useTransactionActions'
import { rowButtonSelector } from '@/features/transactions/model/focusTargets'
import type { RowAction } from '@/features/transactions/model/types'
import type { Transaction } from '@/shared/api'
import { usePendingFocus } from '@/shared/lib/usePendingFocus'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { HOME_PRIMARY_ACTION, RECENT_ALL_LINK } from '../model/focusTargets'

/** Действия с последними операциями: окно правки, удаление, дублирование — и фокус после них. */
export function useRecentEditing(items: Transaction[]) {
  const quickAdd = useQuickAdd()
  const actions = useTransactionActions()
  const sheet = useEditSheet()

  // Удалённая строка исчезает вместе с кнопкой, на которой был фокус: фокус — на соседнюю
  // строку, иначе на главное действие пустого блока или «Все операции». Ставится, когда
  // строка уже ушла с экрана.
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  })
  const focusWhenReady = usePendingFocus()

  // Обработчики строк постоянные (строки мемоизированы); свежие данные — из ref.
  const latest = useRef({ actions, quickAdd, sheet })
  useEffect(() => {
    latest.current = { actions, quickAdd, sheet }
  })

  const remove = useCallback(
    (transaction: Transaction) => {
      const list = itemsRef.current
      const index = list.findIndex((item) => item.id === transaction.id)
      const neighbors = [list[index + 1], list[index - 1]].filter(Boolean)
      focusWhenReady(
        () => !itemsRef.current.some((item) => item.id === transaction.id),
        [
          ...neighbors.map((n) => rowButtonSelector(n.id)),
          `[${HOME_PRIMARY_ACTION}]`,
          `[${RECENT_ALL_LINK}]`,
        ],
      )
      void latest.current.actions.remove(transaction)
    },
    [focusWhenReady],
  )

  const onAction = useCallback(
    (action: RowAction, transaction: Transaction) => {
      if (action === 'delete') return remove(transaction)
      if (action === 'duplicate') {
        // Пункт меню к закрытию окна быстрого ввода уже исчез — фокус вернётся на строку.
        return latest.current.quickAdd.open(transaction, {
          returnFocus: () =>
            document.querySelector<HTMLElement>(rowButtonSelector(transaction.id))?.focus(),
        })
      }
      latest.current.sheet.open(transaction.id)
    },
    [remove],
  )

  return {
    sheet,
    sheetTransaction: sheet.editingId
      ? items.find((item) => item.id === sheet.editingId)
      : undefined,
    onAction,
    remove,
    edited: actions.edited,
  }
}
