import type { ComboboxItem, OptionsFilter } from '@mantine/core'

import type { Account, FamilyMember } from '../api'
import type { Messages } from '../i18n'
import { matchesSearch } from './search'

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

/**
 * Подписи участников для фильтра «Чьи операции» и его чипов: имя, у себя — «Анна (вы)».
 * Себя подписываем всегда (имя есть в `/me`), даже пока список участников не загружен
 * или не запрашивался (семья из одного человека).
 */
export function memberLabels(
  members: readonly FamilyMember[] | undefined,
  me: { id: string; name: string } | undefined,
  t: Messages,
): ReadonlyMap<string, string> {
  const labels = new Map<string, string>()
  if (me) labels.set(me.id, t.feed.filters.memberYou(me.name))
  for (const m of members ?? []) {
    if (m.userId !== me?.id) labels.set(m.userId, m.name)
  }
  return labels
}

/**
 * Участники для фильтра «Чьи операции» — в порядке списка семьи. Выбранный автор, которого
 * нет среди участников (ушёл из семьи, но его операции остались), тоже в списке —
 * иначе выбранное значение пропало бы из поля и его нельзя было бы снять.
 */
export function memberOptions(
  labels: ReadonlyMap<string, string>,
  selected: readonly string[],
  t: Messages,
): ComboboxItem[] {
  const options = [...labels].map(([value, label]) => ({ value, label }))
  for (const id of selected) {
    if (!labels.has(id)) options.push({ value: id, label: t.feed.filters.otherAuthor })
  }
  return options
}

/** Поиск по подписи без учёта регистра и «ё/е», как в выборе категории. */
export const filterBySearch: OptionsFilter = ({ options, search }) =>
  options
    .map((o) =>
      'group' in o
        ? { ...o, items: o.items.filter((item) => matchesSearch(item.label, search)) }
        : o,
    )
    .filter((o) =>
      'group' in o ? o.items.length > 0 : matchesSearch((o as ComboboxItem).label, search),
    )
