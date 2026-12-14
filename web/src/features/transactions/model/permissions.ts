import type { Transaction } from '@/shared/api'

/** Дублировать можно расход, доход и перевод между своими счетами (не корректировку). */
export function canDuplicate(transaction: Transaction): boolean {
  return transaction.kind !== 'adjustment' && transaction.editable
}

/** Можно ли удалить: видны все счета операции; корректировку — всегда (docs/api.md). */
export function canDelete(transaction: Transaction): boolean {
  return transaction.editable || transaction.kind === 'adjustment'
}
