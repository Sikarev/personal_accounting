import { Button, Stack, Text } from '@mantine/core'
import type { UseQueryResult } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { apiErrorText, type FamilyMember, type FamilyMemberList } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { SettingsSection } from '../../../ui/components/SettingsSection'
import { useChangeRole } from '../../hooks/useChangeRole'
import { memberActions, type MemberAction } from '../../model/memberAction'
import { MemberRow } from './MemberRow'
import { MembersSkeleton } from './MembersSkeleton'
import { RemoveMemberSheet } from './RemoveMemberSheet'
import common from '../family.module.css'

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
  const showSkeleton = useDelayedLoading(query.isPending)
  const [removing, setRemoving] = useState<FamilyMember | null>(null)
  const [sheetOpened, setSheetOpened] = useState(false)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const changeRole = useChangeRole(meId)

  const members = query.data?.items ?? []
  const owners = members.filter((m) => m.role === 'owner').length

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
          {members.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              self={member.userId === meId}
              actions={memberActions(member, { self: member.userId === meId, isOwner, owners })}
              onAction={onAction}
            />
          ))}
        </ul>
        {members.length === 1 && <Text>{t.family.members.alone}</Text>}
      </>
    )
  }

  return (
    <SettingsSection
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
    </SettingsSection>
  )
}
