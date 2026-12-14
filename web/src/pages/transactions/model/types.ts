import type { FeedFilters } from '@/entities/transaction/model/transactionFilters'

export type SetFilters = (patch: Partial<FeedFilters>) => void

/** Значение поля поиска, заданное снаружи; новая `epoch` пересоздаёт поле. */
export type SearchState = { epoch: number; value: string }
