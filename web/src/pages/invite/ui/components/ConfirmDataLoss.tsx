import { Button, Stack, Text } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'

import { useDownload } from '@/features/export/hooks/useDownload'
import { DownloadButtonIcon } from '@/features/export/ui/DownloadButtonIcon'
import { getExportAllUrl } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { BusyButton } from '@/shared/ui'
import { InviteError } from './InviteError'

/**
 * Окно `family_has_data`: данные нынешней семьи будут удалены (решение Q1) — сначала
 * предлагаем скачать архив, потом явное «Удалить мои данные и вступить».
 */
export function ConfirmDataLoss({
  error,
  onConfirm,
}: {
  error: string | null
  onConfirm: () => Promise<void>
}) {
  const t = useT()
  const { download, loading } = useDownload()
  return (
    <Stack gap="md">
      <Text>{t.invite.dataText}</Text>
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {t.invite.dataExport}
        </Text>
        {/* Индикатор — свой, не `loading` Mantine: тот выключал бы кнопку и терял фокус. */}
        <Button
          variant="default"
          size="md"
          leftSection={<DownloadButtonIcon icon={IconDownload} loading={loading} />}
          aria-busy={loading || undefined}
          onClick={() => download({ url: getExportAllUrl(), fallbackName: 'export.zip' })}
        >
          {t.invite.download}
        </Button>
      </Stack>
      {error && <InviteError text={error} />}
      <BusyButton size="md" fullWidth color="red.9" onClick={onConfirm}>
        {t.invite.confirm}
      </BusyButton>
    </Stack>
  )
}
