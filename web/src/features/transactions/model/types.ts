import type { ReactNode } from 'react'

import type { DayGroup } from '@/entities/transaction/model/transactionFeed'
import type { Category, Transaction } from '@/shared/api'

/** Что сделать с операцией из строки списка. */
export type RowAction = 'open' | 'duplicate' | 'delete'

export type TransactionDaysProps = {
  groups: DayGroup[]
  today: string
  /** `null` — счета не загружены: подпись счёта в строках не показывается. */
  accountNames: ReadonlyMap<string, string> | null
  categories: ReadonlyMap<string, Category>
  /** Текущий пользователь: у чужих операций показывается автор (`TransactionRow`). */
  currentUserId: string | undefined
  onAction: (action: RowAction, transaction: Transaction) => void
  /** Операция, раскрытая в форму правки на месте (лента на desktop), и сама форма. */
  editing?: { id: string; form: ReactNode } | null
  /** Строка открывает окно правки, а не форму на месте. */
  opensDialog: boolean
  /**
   * Уровень заголовков дней: 2 — прямо под заголовком экрана (лента), 3 — внутри блока
   * со своим заголовком (последние операции на главной).
   */
  headingOrder?: 2 | 3
}

/** Состояние формы для того, кто её держит (лента — не переключать строку). */
export type TransactionFormState = { submitting: boolean; dirty: boolean }
