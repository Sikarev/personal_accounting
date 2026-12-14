import type { Account } from '@/shared/api'
import type { ReportFilters } from './reportFilters'

/** Почему баланс показать не из чего: счетов нет или ни один не входит в общий баланс. */
type NoBalance = 'noAccounts' | 'noneInTotal' | null

/**
 * Без фильтра счетов баланс складывается из видимых счетов с «Учитывать в общем балансе»
 * (архивные тоже: в прошлом на них были деньги). Нет таких — API вернул бы ряд нулей,
 * и линия по нулю выдавала бы себя за «денег нет». С фильтром — ровно выбранные счета.
 */
export function noBalance(accounts: readonly Account[], filters: ReportFilters): NoBalance {
  if (accounts.length === 0) return 'noAccounts'
  if (filters.accountId.length === 0 && !accounts.some((a) => a.includeInTotal)) {
    return 'noneInTotal'
  }
  return null
}
