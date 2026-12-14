import type { ComboboxItem } from '@mantine/core'

import type { Account } from '@/shared/api'
import type { Messages } from '@/shared/i18n'

// Варианты выпадающих списков фильтров — общие для ленты и отчётов.

/**
 * Счета для фильтра: сначала активные, потом архивные с пометкой — по старым операциям
 * тоже бывает нужно отфильтровать.
 */
export function accountOptions(accounts: readonly Account[], t: Messages): ComboboxItem[] {
  const active = accounts.filter((a) => a.archivedAt === null)
  const archived = accounts.filter((a) => a.archivedAt !== null)
  return [
    ...active.map((a) => ({ value: a.id, label: a.name })),
    ...archived.map((a) => ({ value: a.id, label: t.feed.filters.archived(a.name) })),
  ]
}
