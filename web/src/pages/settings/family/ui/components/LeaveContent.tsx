import { Alert, Button, List, Stack, Text } from '@mantine/core'
import { IconAlertCircle, IconDownload } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useDownload } from '@/features/export/hooks/useDownload'
import { DownloadButtonIcon } from '@/features/export/ui/DownloadButtonIcon'
import { useSwitchFamily } from '@/features/family/hooks/useSwitchFamily'
import { ApiError, getExportAllUrl, getGetMeQueryOptions, useLeaveFamily } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { BusyButton } from '@/shared/ui'
import { icons } from '@/theme'
import { familyErrorText, isNotFound } from '../../model/familyErrors'
import classes from '../family.module.css'

/**
 * Содержимое окна: последствия, предложение сначала скачать архив и красная кнопка.
 *
 * Двойное нажатие не отправит второй запрос (`BusyButton`). Если выход всё же уже
 * состоялся, перечитываем `/me` и ведём себя как после успеха. Сервер отвечает так:
 * - 409 `sole_member` — выход из другой вкладки: семья берётся из БД на каждый запрос,
 *   и эта вкладка уже в новой семье, где пользователь один;
 * - 404 — два запроса выхода одновременно (второй не нашёл членства).
 */
export function LeaveContent() {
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
