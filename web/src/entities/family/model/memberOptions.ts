import type { ComboboxItem } from '@mantine/core'

import type { FamilyMember } from '@/shared/api'
import type { Messages } from '@/shared/i18n'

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
