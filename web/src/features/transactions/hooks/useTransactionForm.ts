import { notifications } from '@mantine/notifications'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

import {
  apiErrorText,
  fieldErrorTexts,
  NetworkError,
  type Account,
  type Category,
  type Currency,
  type Transaction,
  type TransactionDefaults,
  type TransactionRequest,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useFormState } from '@/shared/lib/useFormState'
import {
  buildRequest,
  clearedAfterCreate,
  initialValues,
  INLINE_FIELDS,
  ROW_FIELDS,
  type TransactionFormKind,
  type TransactionFormValues,
} from '../model/formState'
import type { TransactionFormState } from '../model/types'

type FormError = { text: string; retryable: boolean }

/**
 * Состояние формы операции: значения, ошибки, смена вида и счетов, отправка. Значения
 * по умолчанию, проверка и тело запроса — в `formState`.
 */
export function useTransactionForm({
  accounts,
  categories,
  currencies,
  defaults,
  today,
  transaction,
  template,
  onSubmit,
  onSaved,
  onStateChange,
}: {
  accounts: readonly Account[]
  categories: readonly Category[]
  currencies: readonly Currency[]
  defaults: TransactionDefaults | null
  today: string
  transaction: Transaction | null
  template: Transaction | null
  onSubmit: (body: TransactionRequest) => Promise<Transaction>
  onSaved?: (transaction: Transaction) => void
  onStateChange?: (state: TransactionFormState) => void
}) {
  const t = useT()
  const [initial] = useState(() =>
    initialValues({ accounts, defaults, currencies, today, transaction, template, categories }),
  )
  const form = useFormState<TransactionFormValues>(initial)
  const { values } = form
  const [formError, setFormError] = useState<FormError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Флаг в ref, а не только в состоянии: два Enter подряд приходят раньше перерисовки.
  const submittingRef = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)

  // Состояние для того, кто держит форму (лента: не переключать строку, пока форма
  // отправляется или в ней несохранённые изменения).
  const dirty = (Object.keys(initial) as (keyof TransactionFormValues)[]).some(
    (key) => values[key] !== initial[key],
  )
  useEffect(() => {
    onStateChange?.({ submitting, dirty })
  }, [onStateChange, submitting, dirty])

  // Форма могла исчезнуть, пока шёл запрос (окно закрыли «Назад», строку удалили):
  // тогда ошибку показать негде — она уходит тостом, а не теряется молча.
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const clearErrors = (...fields: string[]) =>
    form.setErrors((prev) => {
      if (!fields.some((f) => Object.hasOwn(prev, f))) return prev
      const next = { ...prev }
      for (const f of fields) delete next[f]
      return next
    })

  const changeKind = (next: TransactionFormKind) => {
    form.setValues((prev) => ({ ...prev, kind: next, categoryId: null }))
    // Ошибки прежнего вида к новому не относятся.
    form.setErrors({})
    setFormError(null)
  }

  const changeAccount = (field: 'expenseAccountId' | 'incomeAccountId', id: string) => {
    form.setValue(field, id)
    clearErrors('accountId')
  }

  // Перевод: выбрали «Куда» тот же счёт, что «Откуда» (или наоборот), — меняем их местами,
  // а не показываем ошибку: так обычно и хотели.
  const changeTransfer = (side: 'from' | 'to', id: string) => {
    form.setValues((prev) => {
      const [own, other] =
        side === 'from'
          ? (['fromAccountId', 'toAccountId'] as const)
          : (['toAccountId', 'fromAccountId'] as const)
      const swap = prev[other] === id ? { [other]: prev[own] } : {}
      return { ...prev, ...swap, [own]: id }
    })
    clearErrors('accountId', 'toAccountId', 'toAmount')
  }

  const submit = async () => {
    if (submittingRef.current) return
    const built = buildRequest(values, accounts, currencies, t)
    if (!built.ok) {
      form.showErrors(built.errors)
      setFormError(null)
      return
    }
    form.showErrors({})
    setFormError(null)
    submittingRef.current = true
    setSubmitting(true)
    try {
      const saved = await onSubmit(built.body)
      if (!transaction) {
        form.setValues(clearedAfterCreate)
        amountRef.current?.focus()
      }
      onSaved?.(saved)
    } catch (error) {
      if (!mountedRef.current) {
        notifications.show({ color: 'red', message: apiErrorText(error, t) })
        return
      }
      const amountOverrides = {
        too_small: t.amountInput.notPositive,
        too_large: t.moneyInput.tooLarge,
      }
      const all = fieldErrorTexts(error, t, { amount: amountOverrides, toAmount: amountOverrides })
      const known = new Set<string>([...INLINE_FIELDS, ...ROW_FIELDS])
      const hasOther = Object.keys(all).some((f) => !known.has(f))
      form.showErrors(Object.fromEntries(Object.entries(all).filter(([f]) => known.has(f))))
      setFormError(
        hasOther || Object.keys(all).length === 0
          ? { text: apiErrorText(error, t), retryable: error instanceof NetworkError }
          : null,
      )
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.defaultPrevented) return
    const target = event.target
    if (
      target instanceof HTMLInputElement &&
      (target.type === 'radio' || target.type === 'checkbox')
    ) {
      event.preventDefault()
      containerRef.current?.querySelector('form')?.requestSubmit()
    }
  }

  return {
    values,
    form,
    formError,
    submitting,
    /** Обёртка формы: в ней `handleKeyDown` ищет `<form>`. */
    containerRef,
    amountRef,
    clearErrors,
    changeKind,
    changeAccount,
    changeTransfer,
    submit,
    /** Enter на чипе и переключателе вида тоже отправляет форму. */
    handleKeyDown,
  }
}
