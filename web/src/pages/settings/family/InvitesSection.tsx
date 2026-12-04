import {
  Alert,
  Button,
  Group,
  Paper,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
  VisuallyHidden,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import {
  IconAlertCircle,
  IconCopy,
  IconMailForward,
  IconShare,
  IconUserPlus,
} from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'

import { useDayOf } from '../../../features/family/useDayOf'
import {
  ApiError,
  apiErrorText,
  getGetMeQueryKey,
  getListFamilyInvitesQueryKey,
  useCreateFamilyInvite,
  useListFamilyInvites,
  useResendVerificationEmail,
  useRevokeFamilyInvite,
  type FamilyInvite,
  type FamilyInviteCreated,
  type FamilyInviteList,
  type MeUser,
} from '../../../shared/api'
import { useT } from '../../../shared/i18n'
import { useDelayedLoading } from '../../../shared/lib/useDelayedLoading'
import { useMobileLayout } from '../../../shared/lib/useMobileLayout'
import { BusyButton } from '../../../shared/ui'
import { icons } from '../../../theme'
import { ProfileSection } from '../profile/ProfileSection'
import { familyErrorText, refreshRoleIfNotOwner } from './familyErrors'
import classes from './family.module.css'

/**
 * Приглашения (только владелец): создать ссылку, показать её один раз (API больше её
 * не отдаёт) с «Скопировать» и «Поделиться», список действующих с «Отозвать».
 *
 * Создавать можно только с подтверждённым e-mail (403 `email_not_verified`) — об этом
 * предупреждаем заранее по `/me`, а не после нажатия.
 */
export function InvitesSection({ user }: { user: MeUser }) {
  const t = useT()
  const mobile = useMobileLayout()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<FamilyInviteCreated | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Сервер ответил 403 `email_not_verified`, а в `/me` из кэша адрес ещё подтверждён
  // (например, адрес только что сменили в другой вкладке): показываем то же объяснение.
  const [unverified, setUnverified] = useState(false)
  const createButtonRef = useRef<HTMLButtonElement>(null)
  const create = useCreateFamilyInvite()

  const submit = () => {
    setError(null)
    return create.mutateAsync(undefined, {
      onSuccess: (invite) => {
        setCreated(invite)
        void queryClient.invalidateQueries({ queryKey: getListFamilyInvitesQueryKey() })
      },
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'email_not_verified') {
          setUnverified(true)
          void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() })
          return
        }
        setError(familyErrorText(e, t, 'invite'))
        refreshRoleIfNotOwner(e, queryClient)
      },
    })
  }

  const needsVerification = !user.emailVerified || unverified

  return (
    <ProfileSection title={t.family.invites.title} description={t.family.invites.description}>
      {needsVerification ? (
        <VerifyEmailNotice email={user.email} />
      ) : (
        <Stack gap="md" align="flex-start">
          <BusyButton
            ref={createButtonRef}
            size="md"
            // На телефоне — во всю ширину и без иконки: при крупном шрифте иконка отнимала
            // место у подписи, и она обрезалась (техдолг №24, как в «Данных»).
            fullWidth={mobile}
            leftSection={
              mobile ? undefined : <IconUserPlus size={icons.size.md} stroke={icons.stroke} />
            }
            onClick={submit}
          >
            {t.family.invites.create}
          </BusyButton>
          {error && (
            <Alert
              color="red"
              variant="light"
              role="alert"
              className={classes.fullWidth}
              icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
            >
              {error}
            </Alert>
          )}
          {created && <CreatedLink key={created.id} invite={created} />}
        </Stack>
      )}
      <ActiveInvites
        onRevoked={(id) => {
          // Отозвали только что созданную — её ссылка больше не работает, прячем.
          if (created?.id === id) setCreated(null)
          // Строки с кнопкой больше нет: фокус — на «Пригласить».
          createButtonRef.current?.focus()
        }}
      />
    </ProfileSection>
  )
}

/** Неподтверждённый e-mail: почему нельзя приглашать и повторное письмо. */
function VerifyEmailNotice({ email }: { email: string }) {
  const t = useT()
  const resend = useResendVerificationEmail({
    mutation: {
      onSuccess: () => notifications.show({ message: t.auth.banner.resent(email) }),
      onError: (error) =>
        notifications.show({
          color: 'red',
          message: apiErrorText(error, t),
          closeButtonProps: { 'aria-label': t.common.close },
        }),
    },
  })
  return (
    <Paper withBorder radius="md" p="md" className={classes.notice}>
      <Stack gap="sm" align="flex-start">
        <Title order={3} size="md">
          {t.family.invites.unverifiedTitle}
        </Title>
        <Text className={classes.wrap}>{t.family.invites.unverified(email)}</Text>
        <BusyButton
          variant="default"
          size="md"
          leftSection={<IconMailForward size={icons.size.md} stroke={icons.stroke} />}
          onClick={() => resend.mutateAsync()}
        >
          {t.family.invites.resend}
        </BusyButton>
      </Stack>
    </Paper>
  )
}

/**
 * Только что созданная ссылка: поле только для чтения (фокус в него — диктор прочитает
 * ссылку, текст выделен для ручного копирования), «Скопировать» и на телефоне «Поделиться»
 * системным меню, если браузер его умеет.
 */
function CreatedLink({ invite }: { invite: FamilyInviteCreated }) {
  const t = useT()
  const mobile = useMobileLayout()
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const canShare = mobile && typeof navigator.share === 'function'

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url)
      notifications.show({ message: t.family.invites.copied })
    } catch {
      inputRef.current?.focus()
      inputRef.current?.select()
      notifications.show({
        color: 'red',
        message: t.family.invites.copyFailed,
        closeButtonProps: { 'aria-label': t.common.close },
      })
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title: t.family.invites.shareTitle, url: invite.url })
    } catch {
      // Пользователь закрыл меню «Поделиться» (AbortError) — ничего не делаем.
    }
  }

  return (
    <Stack gap="sm" className={classes.fullWidth}>
      <TextInput
        ref={inputRef}
        size="md"
        readOnly
        label={t.family.invites.linkLabel}
        value={invite.url}
        aria-describedby={hintId}
        onFocus={(e) => e.currentTarget.select()}
      />
      <Text id={hintId} size="sm">
        {t.family.invites.linkHint}
      </Text>
      <Group gap="sm">
        <Button
          size="md"
          variant="light"
          leftSection={<IconCopy size={icons.size.md} stroke={icons.stroke} />}
          onClick={() => void copy()}
        >
          {t.family.invites.copy}
        </Button>
        {canShare && (
          <Button
            size="md"
            variant="default"
            leftSection={<IconShare size={icons.size.md} stroke={icons.stroke} />}
            onClick={() => void share()}
          >
            {t.family.invites.share}
          </Button>
        )}
      </Group>
    </Stack>
  )
}

/** Действующие приглашения: кто создал, до какого числа, «Отозвать». */
function ActiveInvites({ onRevoked }: { onRevoked: (id: string) => void }) {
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
            closeButtonProps: { 'aria-label': t.common.close },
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
        <Skeleton className={classes.skeletonRow} radius="md" aria-hidden />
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
      <ul className={classes.list}>
        {query.data.items.map((invite) => {
          const until = dayOf(invite.expiresAt)
          return (
            <li key={invite.id} className={classes.member}>
              <div className={classes.memberText}>
                <Text className={classes.wrap}>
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
