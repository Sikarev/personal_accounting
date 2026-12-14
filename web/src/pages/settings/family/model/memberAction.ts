import type { FamilyRole } from '@/shared/api'

export type MemberAction = { type: 'role'; role: FamilyRole } | { type: 'remove' }
