import { Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconCopy, IconShare } from '@tabler/icons-react'
import { useEffect, useId, useRef } from 'react'

import type { FamilyInviteCreated } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { icons } from '@/theme'
import classes from '../family.module.css'

/**
 * Только что созданная ссылка: поле только для чтения (фокус в него — диктор прочитает
 * ссылку, текст выделен для ручного копирования), «Скопировать» и на телефоне «Поделиться»
 * системным меню, если браузер его умеет.
 */
export function CreatedLink({ invite }: { invite: FamilyInviteCreated }) {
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
