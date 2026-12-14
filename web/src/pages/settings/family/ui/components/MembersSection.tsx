import { Button, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQueryClient, type UseQueryResult } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import {
  apiErrorText,
  getGetMeQueryKey,
  getListFamilyMembersQueryKey,
  useSetFamilyMemberRole,
  type FamilyMember,
  type FamilyMemberList,
  type FamilyRole,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { ProfileSection } from '../../../ui/components/SettingsSection'
import { familyErrorText, refreshRoleIfNotOwner } from '../../model/familyErrors'
import type { MemberAction } from '../../model/memberAction'
import { MemberMenu } from './MemberMenu'
import { MembersSkeleton } from './MembersSkeleton'
import { RemoveMemberSheet } from './RemoveMemberSheet'
import common from '../family.module.css'
import classes from './MembersSection.module.css'

type Props = {
  query: UseQueryResult<FamilyMemberList, unknown>
  meId: string
  isOwner: boolean
}

/**
 * Участники семьи: имя, роль, e-mail, «вы» у себя. У владельца — меню строки: смена роли
 * (сразу, без подтверждения — её можно вернуть тем же меню; тост) и исключение (окно
 * с подтверждением — необратимо, ux.md принцип 4).
 */
export function MembersSection({ query, meId, isOwner }: Props) {
  const t = useT()
  const queryClient = useQueryClient()
  const showSkeleton = useDelayedLoading(query.isPending)
  const [removing, setRemoving] = useState<FamilyMember | null>(null)
  const [sheetOpened, setSheetOpened] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const setRole = useSetFamilyMemberRole()

  const members = query.data?.items ?? []
  const owners = members.filter((m) => m.role === 'owner').length

  // Смена роли — оптимистично (ux.md принцип 5): строка меняется сразу, при ошибке
  // откатывается с объяснением. Порядок (владельцы сверху) поправит перечитанный список.
  const changeRole = (member: FamilyMember, role: FamilyRole) => {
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

  const onAction = (member: FamilyMember, action: MemberAction) => {
    if (action.type === 'role') changeRole(member, action.role)
    else {
      setRemoving(member)
      setSheetOpened(true)
    }
  }

  let content
  if (query.isPending) {
    content = showSkeleton ? <MembersSkeleton /> : null
  } else if (query.isError) {
    content = (
      <Stack gap="sm" align="flex-start">
        <Text role="alert">
          {t.family.members.loadError} {apiErrorText(query.error, t)}
        </Text>
        <Button variant="default" size="md" onClick={() => void query.refetch()}>
          {t.errors.retry}
        </Button>
      </Stack>
    )
  } else {
    content = (
      <>
        <ul className={common.list}>
          {members.map((member) => {
            const self = member.userId === meId
            // Себя владелец может только понизить — если есть другой владелец (иначе
            // 409 last_owner). Исключить себя нельзя: для этого «Выйти из семьи».
            const actions: MemberAction[] = !isOwner
              ? []
              : self
                ? owners > 1
                  ? [{ type: 'role', role: 'member' }]
                  : []
                : [
                    { type: 'role', role: member.role === 'owner' ? 'member' : 'owner' },
                    { type: 'remove' },
                  ]
            return (
              // Роль — строкой под именем, меню — справа: на телефоне и при крупном
              // шрифте строка не разваливается на куски.
              <li key={member.userId} className={classes.memberRow}>
                <div className={common.memberText}>
                  <Text fw={500} className={common.wrap}>
                    {member.name}
                    {self && (
                      <Text span c="dimmed" fw={400}>
                        {' · '}
                        {t.family.members.you}
                      </Text>
                    )}
                  </Text>
                  <Text size="sm">{t.family.members.roles[member.role]}</Text>
                  <Text size="sm" c="dimmed" className={common.wrap}>
                    {member.email}
                  </Text>
                </div>
                {actions.length > 0 && (
                  <MemberMenu member={member} actions={actions} onAction={onAction} />
                )}
              </li>
            )
          })}
        </ul>
        {members.length === 1 && <Text>{t.family.members.alone}</Text>}
      </>
    )
  }

  return (
    <ProfileSection
      title={t.family.members.title}
      description={isOwner ? t.family.members.description : undefined}
      titleRef={titleRef}
    >
      {content}
      <RemoveMemberSheet
        member={removing}
        opened={sheetOpened}
        onClose={() => setSheetOpened(false)}
        // Строки исключённого больше нет — фокус на заголовок блока, а не на `body`.
        onRemoved={() => titleRef.current?.focus()}
      />
    </ProfileSection>
  )
}
