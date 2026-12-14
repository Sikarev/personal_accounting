import { minorUnitsOf } from '@/entities/account/model/accounts'
import {
  AccountType,
  type Account,
  type AccountColor,
  type AccountVisibility,
  type Currency,
} from '@/shared/api'
import type { Messages } from '@/shared/i18n'
import { formatMoneyInput, parseMoneyInput } from '@/shared/lib/moneyInput'
import type { FormErrors } from '@/shared/lib/useFormState'

/** Длина названия из контракта (`AccountName`). */
export const NAME_MAX_LENGTH = 100
const DEFAULT_CURRENCY = 'RUB'

// Поля, ошибки которых показываются у поля. Цвета здесь нет: у выбора цвета нет места
// под ошибку, и нарушение у него уходит общим сообщением над формой (submitErrorState).
export const ACCOUNT_FORM_FIELDS = [
  'name',
  'type',
  'currency',
  'initialBalance',
  'visibility',
] as const

/** Быстрый вариант нового счёта: чип, который заполняет название и тип. */
export type AccountPreset = {
  label: string
  name: string
  type: AccountType
}

export type AccountFormValues = {
  name: string
  type: AccountType
  currency: string
  initialBalance: string
  visibility: AccountVisibility
  includeInTotal: boolean
  color: AccountColor | null
}

export function accountFormValues(
  account: Account | null,
  currencies: readonly Currency[],
): AccountFormValues {
  if (account) {
    return {
      name: account.name,
      type: account.type,
      currency: account.currency,
      initialBalance: formatMoneyInput(
        account.initialBalance,
        minorUnitsOf(account.currency, currencies),
      ),
      visibility: account.visibility,
      includeInTotal: account.includeInTotal,
      color: account.color,
    }
  }
  const hasRub = currencies.length === 0 || currencies.some((c) => c.code === DEFAULT_CURRENCY)
  return {
    name: '',
    type: 'card',
    currency: hasRub ? DEFAULT_CURRENCY : currencies[0].code,
    initialBalance: '',
    visibility: 'shared',
    includeInTotal: true,
    color: null,
  }
}

export function validateAccountForm(v: AccountFormValues, minorUnits: number, t: Messages) {
  const errors: FormErrors = {}
  if (!v.name.trim()) errors.name = t.accounts.form.nameRequired
  const balance = parseMoneyInput(v.initialBalance, minorUnits, t)
  // Пустой начальный остаток — ноль: умное значение по умолчанию (ux.md, принцип 3).
  if (!balance.ok && balance.code !== 'empty') errors.initialBalance = balance.message
  return { errors, initialBalance: balance.ok ? balance.value : 0 }
}
