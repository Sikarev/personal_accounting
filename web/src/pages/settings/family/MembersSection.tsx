import { ActionIcon, Button, Menu, Skeleton, Stack, Text, VisuallyHidden } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCrown, IconDots, IconUser, IconUserMinus } from '@tabler/icons-react'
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
} from '../../../shared/api'
import { useT } from '../../../shared/i18n'
import { useDelayedLoading } from '../../../shared/lib/useDelayedLoading'
import { icons } from '../../../theme'
import { ProfileSection } from '../profile/ProfileSection'
import { familyErrorText, refreshRoleIfNotOwner } from './familyErrors'
import classes from './family.module.css'
import { RemoveMemberSheet } from './RemoveMemberSheet'

type Props = {
  query: UseQueryResult<FamilyMemberList, unknown>
  meId: string
  isOwner: boolean
}

type MemberAction = { type: 'role'; role: FamilyRole } | { type: 'remove' }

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
            closeButtonProps: { 'aria-label': t.common.close },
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
        <ul className={classes.list}>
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
                <div className={classes.memberText}>
                  <Text fw={500} className={classes.wrap}>
                    {member.name}
                    {self && (
                      <Text span c="dimmed" fw={400}>
                        {' · '}
                        {t.family.members.you}
                      </Text>
                    )}
                  </Text>
                  <Text size="sm">{t.family.members.roles[member.role]}</Text>
                  <Text size="sm" c="dimmed" className={classes.wrap}>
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

function MemberMenu({
  member,
  actions,
  onAction,
}: {
  member: FamilyMember
  actions: MemberAction[]
  onAction: (member: FamilyMember, action: MemberAction) => void
}) {
  const t = useT()
  // Действие — когда меню закрылось и вернуло фокус на свою кнопку (как в ленте): окно,
  // открытое из пункта меню, иначе запомнило бы для возврата исчезающий пункт.
  const pending = useRef<MemberAction | null>(null)
  const icon = (I: typeof IconDots) => <I size={icons.size.md} stroke={icons.stroke} />
  return (
    // Без портала: меню остаётся внутри <main> (axe: всё содержимое — в ориентирах).
    <Menu
      position="bottom-end"
      withinPortal={false}
      transitionProps={{
        onExited: () => {
          const action = pending.current
          pending.current = null
          if (action) onAction(member, action)
        },
      }}
    >
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          radius="xl"
          className={classes.menuButton}
          aria-label={t.family.members.actions(member.name)}
        >
          <IconDots size={icons.size.md} stroke={icons.stroke} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {actions.map((action) =>
          action.type === 'role' ? (
            <Menu.Item
              key="role"
              leftSection={icon(action.role === 'owner' ? IconCrown : IconUser)}
              onClick={() => {
                pending.current = action
              }}
            >
              {action.role === 'owner' ? t.family.members.makeOwner : t.family.members.makeMember}
            </Menu.Item>
          ) : (
            <Menu.Item
              key="remove"
              // Цвет «проблемы» из темы: у color="red" в меню контраст ниже AA.
              className={classes.danger}
              leftSection={icon(IconUserMinus)}
              onClick={() => {
                pending.current = action
              }}
            >
              {t.family.members.remove}
            </Menu.Item>
          ),
        )}
      </Menu.Dropdown>
    </Menu>
  )
}

function MembersSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true">
      <div role="status">
        <VisuallyHidden>{t.common.loading}</VisuallyHidden>
      </div>
      <Stack gap="md" aria-hidden>
        {[0, 1].map((i) => (
          <Skeleton key={i} className={classes.skeletonRow} radius="md" />
        ))}
      </Stack>
    </div>
  )
}
