import { Button, Skeleton, Stack, Text, Title, VisuallyHidden } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useId } from 'react'

import { useDayOf } from '@/entities/session/hooks/useDayOf'
import {
  apiErrorText,
  getListFamilyInvitesQueryKey,
  useListFamilyInvites,
  useRevokeFamilyInvite,
  type FamilyInvite,
  type FamilyInviteList,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { refreshRoleIfNotOwner } from '../../model/familyErrors'
import common from '../family.module.css'
import classes from './ActiveInvites.module.css'

/** Действующие приглашения: кто создал, до какого числа, «Отозвать». */
export function ActiveInvites({ onRevoked }: { onRevoked: (id: string) => void }) {
  const t = useT()
  const titleId = useId()
  const dayOf = useDayOf()
  const queryClient = useQueryClient()
  const query = useListFamilyInvites()
  const showSkeleton = useDelayedLoading(query.isPending)
  const revoke = useRevokeFamilyInvite()

  // Отзыв — оптимистично (ux.md принцип 5), без «Отменить»: отозванное приглашение
  // API вернуть не умеет. При ошибке строка возвращается.
  const onRevoke = (invite: FamilyInvite) => {
    const key = getListFamilyInvitesQueryKey()
    const before = queryClient.getQueryData<FamilyInviteList>(key)
    if (before) {
      queryClient.setQueryData<FamilyInviteList>(key, {
        items: before.items.filter((i) => i.id !== invite.id),
      })
    }
    onRevoked(invite.id)
    revoke.mutate(
      { inviteId: invite.id },
      {
        onSuccess: () => notifications.show({ message: t.family.invites.revoked }),
        onError: (error) => {
          if (before) queryClient.setQueryData(key, before)
          refreshRoleIfNotOwner(error, queryClient)
          notifications.show({
            color: 'red',
            message: `${t.family.invites.revokeFailed}. ${apiErrorText(error, t)}`,
          })
        },
        onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
      },
    )
  }

  let content
  if (query.isPending) {
    content = showSkeleton ? (
      <div aria-busy="true">
        <div role="status">
          <VisuallyHidden>{t.common.loading}</VisuallyHidden>
        </div>
        <Skeleton className={common.skeletonRow} radius="md" aria-hidden />
      </div>
    ) : null
  } else if (query.isError) {
    content = (
      <Stack gap="sm" align="flex-start">
        <Text role="alert">
          {t.family.invites.loadError} {apiErrorText(query.error, t)}
        </Text>
        <Button variant="default" size="md" onClick={() => void query.refetch()}>
          {t.errors.retry}
        </Button>
      </Stack>
    )
  } else if (query.data.items.length === 0) {
    content = (
      <Text size="sm" c="dimmed">
        {t.family.invites.none}
      </Text>
    )
  } else {
    content = (
      <ul className={common.list}>
        {query.data.items.map((invite) => {
          const until = dayOf(invite.expiresAt)
          return (
            <li key={invite.id} className={classes.member}>
              <div className={common.memberText}>
                <Text className={common.wrap}>
                  {t.family.invites.createdBy(
                    invite.createdBy?.name ?? t.family.invites.deletedAuthor,
                  )}
                </Text>
                <Text size="sm" c="dimmed">
                  {t.family.invites.until(until)}
                </Text>
              </div>
              <Button
                variant="default"
                size="md"
                aria-label={t.family.invites.revokeLabel(until)}
                onClick={() => onRevoke(invite)}
              >
                {t.family.invites.revoke}
              </Button>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section aria-labelledby={titleId}>
      <Title id={titleId} order={3} size="md" mb="sm">
        {t.family.invites.activeTitle}
      </Title>
      {content}
    </section>
  )
}
