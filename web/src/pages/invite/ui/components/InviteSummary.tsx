import { Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { IconUsersGroup } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import { dayOf } from '@/entities/session/hooks/useDayOf'
import type { InvitePreview } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import classes from '../invite.module.css'

/** Шапка приглашения: в какую семью, кто пригласил, до какого числа. */
export function InviteSummary({
  preview,
  timezone,
  children,
}: {
  preview: InvitePreview
  /** Пояс из профиля, у гостя — браузера. Пропсом, а не `useTimezone`: лишний наблюдатель
   * `/me` у гостя (там 401) перезапрашивал бы его при каждом монтировании. */
  timezone: string
  children: ReactNode
}) {
  const t = useT()
  const details = [
    preview.invitedBy ? t.invite.invitedBy(preview.invitedBy) : null,
    t.invite.until(dayOf(preview.expiresAt, timezone)),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <Stack gap="lg">
      <Stack gap="sm" align="center">
        <ThemeIcon size={icons.badgeSize} radius="xl" variant="light" aria-hidden>
          <IconUsersGroup size={icons.size.xl} stroke={icons.stroke} />
        </ThemeIcon>
        <Title order={1} size="lg" ta="center" className={classes.wrap}>
          {t.invite.title(preview.familyName)}
        </Title>
        <Text ta="center" className={classes.wrap}>
          {details}
        </Text>
        <Text size="sm" c="dimmed" ta="center">
          {t.invite.about}
        </Text>
      </Stack>
      {children}
    </Stack>
  )
}
