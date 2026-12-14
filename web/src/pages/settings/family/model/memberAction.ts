import type { FamilyMember, FamilyRole } from '@/shared/api'

export type MemberAction = { type: 'role'; role: FamilyRole } | { type: 'remove' }

/**
 * Что владелец может сделать с участником. Себя владелец может только понизить — если есть
 * другой владелец (иначе 409 last_owner). Исключить себя нельзя: для этого «Выйти из семьи».
 */
export function memberActions(
  member: FamilyMember,
  { self, isOwner, owners }: { self: boolean; isOwner: boolean; owners: number },
): MemberAction[] {
  if (!isOwner) return []
  if (self) return owners > 1 ? [{ type: 'role', role: 'member' }] : []
  return [{ type: 'role', role: member.role === 'owner' ? 'member' : 'owner' }, { type: 'remove' }]
}
