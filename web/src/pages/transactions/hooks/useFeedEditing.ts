import { useCallback, useEffect, useRef, useState } from 'react'

import { useEditSheet } from '@/features/transactions/hooks/useEditSheet'
import { useTransactionActions } from '@/features/transactions/hooks/useTransactionActions'
import { INLINE_EDIT, rowButtonSelector } from '@/features/transactions/model/focusTargets'
import type { RowAction, TransactionFormState } from '@/features/transactions/model/types'
import type { Transaction } from '@/shared/api'
import { usePendingFocus } from '@/shared/lib/usePendingFocus'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { SEARCH_FIELD } from '../model/focusTargets'

/**
 * Действия со строками ленты: правка на месте строки или в окне, удаление, дублирование —
 * и фокус после них.
 */
export function useFeedEditing(items: Transaction[], mobile: boolean) {
  const quickAdd = useQuickAdd()
  const actions = useTransactionActions()

  // Элемент с фокусом может исчезнуть: удалённая строка (с кнопкой меню), закрытая форма
  // правки на месте строки. Фокус ставим, когда изменение уже на экране, — иначе он ушёл бы
  // вместе с элементом на `body`. `ready` — «изменение отрисовано».
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  })
  // После эффекта выше: `ready` читает уже обновлённый itemsRef.
  const focusWhenReady = usePendingFocus()

  // Desktop — форма на месте строки (одна за раз), mobile — окно. Вид выбирается в момент
  // открытия (как у ResponsiveSheet) и не меняется, пока правка открыта.
  const [inlineId, setInlineId] = useState<string | null>(null)
  const sheet = useEditSheet()
  const inlineTransaction = inlineId ? items.find((item) => item.id === inlineId) : undefined
  const sheetTransaction = sheet.editingId
    ? items.find((item) => item.id === sheet.editingId)
    : undefined

  const focusRow = useCallback(
    (id: string) =>
      focusWhenReady(
        () => document.querySelector(rowButtonSelector(id)) !== null,
        [rowButtonSelector(id)],
      ),
    [focusWhenReady],
  )

  // Обработчики строк — постоянные: иначе мемоизированный список перерисовывался бы
  // на каждую букву поиска. Свежие данные они берут из ref.
  const latest = useRef({ actions, mobile, quickAdd, inlineId, sheet })
  useEffect(() => {
    latest.current = { actions, mobile, quickAdd, inlineId, sheet }
  })

  // Отправляется ли открытая форма и есть ли в ней несохранённые изменения: пока да,
  // другая строка не открывается (решение PM), а фокус возвращается в эту форму
  // с подсказкой «Сохраните или отмените изменения».
  const formState = useRef<TransactionFormState>({ submitting: false, dirty: false })
  const [editHint, setEditHint] = useState(false)
  const onFormState = useCallback((state: TransactionFormState) => {
    formState.current = state
    if (!state.dirty && !state.submitting) setEditHint(false)
  }, [])

  /**
   * Закрыть форму на месте строки `id` — только если открыта именно она: ответ сервера
   * на сохранение прежней формы не закрывает и не уводит фокус из другой.
   */
  const closeInline = useCallback(
    (id: string) => {
      if (latest.current.inlineId !== id) return
      setInlineId(null)
      setEditHint(false)
      formState.current = { submitting: false, dirty: false }
      focusRow(id)
    },
    [focusRow],
  )

  const remove = useCallback(
    (transaction: Transaction) => {
      const list = itemsRef.current
      const index = list.findIndex((item) => item.id === transaction.id)
      const neighbors = [list[index + 1], list[index - 1]].filter(Boolean)
      focusWhenReady(
        () => !itemsRef.current.some((item) => item.id === transaction.id),
        [...neighbors.map((n) => rowButtonSelector(n.id)), `[${SEARCH_FIELD}]`],
      )
      void latest.current.actions.remove(transaction)
    },
    [focusWhenReady],
  )

  const onAction = useCallback(
    (action: RowAction, transaction: Transaction) => {
      if (action === 'delete') {
        setInlineId((current) => (current === transaction.id ? null : current))
        return remove(transaction)
      }
      if (action === 'duplicate') {
        // Окно быстрого ввода вернуло бы фокус на кнопку, с которой его открыли, — пункт
        // меню или кнопку формы правки, а их к закрытию окна уже нет (фокус ушёл бы
        // на `body`). Цель возврата — строка операции.
        const focusRowButton = () =>
          document.querySelector<HTMLElement>(rowButtonSelector(transaction.id))?.focus()
        if (latest.current.inlineId === transaction.id) {
          setInlineId(null)
          setEditHint(false)
        }
        return latest.current.quickAdd.open(transaction, { returnFocus: focusRowButton })
      }
      const inline = !latest.current.mobile
      const current = latest.current.inlineId
      if (inline && current !== null && current !== transaction.id) {
        const { submitting, dirty } = formState.current
        if (submitting || dirty) {
          setEditHint(true)
          // В сумму — главное поле формы; рядом с кнопками формы — подсказка.
          const form = document.querySelector(`[${INLINE_EDIT}="${current}"]`)
          ;(
            form?.querySelector<HTMLElement>('input[inputmode="decimal"]') ??
            form?.querySelector<HTMLElement>('input, button')
          )?.focus()
          return
        }
      }
      formState.current = { submitting: false, dirty: false }
      setEditHint(false)
      if (inline) {
        setInlineId(transaction.id)
      } else {
        setInlineId(null)
        latest.current.sheet.open(transaction.id)
      }
    },
    [remove, setInlineId, setEditHint],
  )

  return {
    sheet,
    inlineTransaction,
    sheetTransaction,
    /** Пытались открыть другую строку, а в форме несохранённые изменения. */
    hint: editHint,
    onAction,
    onFormState,
    closeInline,
    remove,
    /** Сервер сохранил правку: строка — ответом сервера, тост; форму закрывает вызывающий. */
    edited: actions.edited,
  }
}
