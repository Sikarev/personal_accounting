import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'

import {
  getGetMeQueryKey,
  getListFamilyMembersQueryKey,
  useSetFamilyMemberRole,
  type FamilyMember,
  type FamilyMemberList,
  type FamilyRole,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { familyErrorText, refreshRoleIfNotOwner } from '../model/familyErrors'

/** Смена роли участника; `meId` — чтобы после смены своей роли перечитать `/me`. */
export function useChangeRole(meId: string) {
  const t = useT()
  const queryClient = useQueryClient()
  const setRole = useSetFamilyMemberRole()

  // Смена роли — оптимистично (ux.md принцип 5): строка меняется сразу, при ошибке
  // откатывается с объяснением. Порядок (владельцы сверху) поправит перечитанный список.
  return (member: FamilyMember, role: FamilyRole) => {
    const key = getListFamilyMembersQueryKey()
    const before = queryClient.getQueryData<FamilyMemberList>(key)
    if (before) {
      queryClient.setQueryData<FamilyMemberList>(key, {
        items: before.items.map((m) => (m.userId === member.userId ? { ...m, role } : m)),
      })
    }
    const self = member.userId === meId
    setRole.mutate(
      { userId: member.userId, data: { role } },
      {
        onSuccess: () => {
          notifications.show({
            message: self
              ? t.family.members.youMember
              : role === 'owner'
                ? t.family.members.madeOwner(member.name)
                : t.family.members.madeMember(member.name),
          })
        },
        onError: (error) => {
          if (before) queryClient.setQueryData(key, before)
          refreshRoleIfNotOwner(error, queryClient)
          notifications.show({
            color: 'red',
            message: `${t.family.members.roleFailed}. ${familyErrorText(error, t, 'member')}`,
          })
        },
        onSettled: () => {
          void queryClient.invalidateQueries({ queryKey: key })
          // Своя роль — в `/me`: от неё зависят меню и блок приглашений.
          if (self) void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() })
        },
      },
    )
  }
}
