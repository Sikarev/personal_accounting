import { Alert, Button, Group, List, Stack, Text } from '@mantine/core'
import { IconAlertCircle, IconDownload } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { DownloadButtonIcon } from '../../../features/export/DownloadButtonIcon'
import { useDownload } from '../../../features/export/useDownload'
import { useSwitchFamily } from '../../../features/family/useSwitchFamily'
import {
  ApiError,
  getExportAllUrl,
  getGetMeQueryOptions,
  useLeaveFamily,
  type FamilyMember,
} from '../../../shared/api'
import { useT } from '../../../shared/i18n'
import { BusyButton, ResponsiveSheet } from '../../../shared/ui'
import { icons } from '../../../theme'
import { ProfileSection } from '../profile/ProfileSection'
import { familyErrorText, isNotFound } from './familyErrors'
import classes from './family.module.css'
import profileClasses from '../profile/profile.module.css'

/**
 * Выход из семьи (решение Q2). Блок показывается, только если в семье есть кто-то ещё:
 * единственному участнику выходить некуда (409 `sole_member`). Единственному владельцу —
 * объяснение вместо кнопки (иначе 409 `last_owner`), как в удалении аккаунта.
 */
export function LeaveSection({
  members,
  meId,
  isOwner,
}: {
  members: readonly FamilyMember[] | undefined
  meId: string
  isOwner: boolean
}) {
  const t = useT()
  const [opened, setOpened] = useState(false)
  // Пока список не загрузился, кнопка есть: сервер всё равно ответит 409 с тем же текстом.
  const soleOwner =
    isOwner &&
    !!members &&
    members.filter((m) => m.role === 'owner' && m.userId !== meId).length === 0

  return (
    <ProfileSection title={t.family.leave.title}>
      <Text>{t.family.leave.text}</Text>
      {soleOwner ? (
        <Text fw={500}>{t.family.leave.soleOwner}</Text>
      ) : (
        <Group>
          <Button
            variant="default"
            size="md"
            className={profileClasses.danger}
            onClick={() => setOpened(true)}
          >
            {t.family.leave.open}
          </Button>
        </Group>
      )}
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.family.leave.sheetTitle}
        desktopSize="sm"
      >
        <LeaveContent />
      </ResponsiveSheet>
    </ProfileSection>
  )
}

/**
 * Содержимое окна: последствия, предложение сначала скачать архив и красная кнопка.
 *
 * Двойное нажатие не отправит второй запрос (`BusyButton`). Если выход всё же уже
 * состоялся, перечитываем `/me` и ведём себя как после успеха. Сервер отвечает так:
 * - 409 `sole_member` — выход из другой вкладки: семья берётся из БД на каждый запрос,
 *   и эта вкладка уже в новой семье, где пользователь один;
 * - 404 — два запроса выхода одновременно (второй не нашёл членства).
 */
function LeaveContent() {
  const t = useT()
  const queryClient = useQueryClient()
  const switchFamily = useSwitchFamily()
  const { download, loading } = useDownload()
  const [error, setError] = useState<string | null>(null)
  const leave = useLeaveFamily()

  const submit = async () => {
    setError(null)
    try {
      const me = await leave.mutateAsync()
      switchFamily(me, t.family.leave.done)
    } catch (e) {
      const alreadyLeft = isNotFound(e) || (e instanceof ApiError && e.code === 'sole_member')
      if (!alreadyLeft) {
        setError(familyErrorText(e, t, 'leave'))
        return
      }
      try {
        // staleTime: 0 — `/me` в кэше свежий, но про прежнюю семью: нужен запрос.
        const me = await queryClient.fetchQuery({ ...getGetMeQueryOptions(), staleTime: 0 })
        switchFamily(me, t.family.leave.done)
      } catch (refetchError) {
        setError(familyErrorText(refetchError, t, 'leave'))
      }
    }
  }

  return (
    <Stack gap="md">
      <List spacing="xs" className={classes.consequences}>
        <List.Item>{t.family.leave.newFamily}</List.Item>
        <List.Item>{t.family.leave.personal}</List.Item>
        <List.Item>{t.family.leave.transfers}</List.Item>
        <List.Item>{t.family.leave.back}</List.Item>
      </List>
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {t.family.leave.exportHint}
        </Text>
        {/* Индикатор — свой, не `loading` Mantine: тот выключал бы кнопку и терял фокус. */}
        <Button
          variant="default"
          size="md"
          leftSection={<DownloadButtonIcon icon={IconDownload} loading={loading} />}
          aria-busy={loading || undefined}
          onClick={() => download({ url: getExportAllUrl(), fallbackName: 'export.zip' })}
        >
          {t.family.leave.download}
        </Button>
      </Stack>
      {error && (
        <Alert
          color="red"
          variant="light"
          role="alert"
          icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
        >
          {error}
        </Alert>
      )}
      <BusyButton size="md" fullWidth color="red.9" onClick={submit}>
        {t.family.leave.submit}
      </BusyButton>
    </Stack>
  )
}
