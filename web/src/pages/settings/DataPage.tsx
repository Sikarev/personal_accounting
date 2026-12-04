import { Anchor, Button, Paper, Stack, Text, Title } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import { useId } from 'react'
import { Link } from 'react-router'

import { paths } from '../../app/navigation'
import { DownloadButtonIcon } from '../../features/export/DownloadButtonIcon'
import { useDownload } from '../../features/export/useDownload'
import { getExportAllUrl, useGetMe } from '../../shared/api'
import { useT } from '../../shared/i18n'
import { useMobileLayout } from '../../shared/lib/useMobileLayout'
import { PageHeader } from '../../shared/ui'
import classes from './DataPage.module.css'

/**
 * «Настройки → Данные» (requirements 5.11): полный архив своих данных — zip со счетами,
 * категориями и операциями (docs/api.md → «Экспорт»). Данных экран не грузит, поэтому
 * состояний загрузки и пустоты нет; ошибки скачивания — тостом (`useDownload`).
 * Выгрузка части операций — в ленте («Скачать CSV»), сюда ведёт ссылка.
 */
export function DataPage() {
  const t = useT()
  const mobile = useMobileLayout()
  const me = useGetMe()
  const { download, loading } = useDownload()
  const titleId = useId()
  // Про чужие личные счета — только в семье, где они могут быть.
  const inFamily = (me.data?.family.memberCount ?? 1) > 1

  return (
    <>
      <PageHeader
        title={t.data.title}
        back={mobile ? { to: paths.settings, label: t.settings.back } : undefined}
      />
      <Stack gap="lg" className={classes.content}>
        <Paper
          withBorder
          radius="lg"
          p={mobile ? 'md' : 'lg'}
          component="section"
          aria-labelledby={titleId}
        >
          <Title id={titleId} order={2} size="lg" mb="sm">
            {t.data.archiveTitle}
          </Title>
          <Stack gap="sm">
            <Text>{t.data.archiveText}</Text>
            {inFamily && <Text>{t.data.familyNote}</Text>}
          </Stack>
          <Button
            size="md"
            mt="lg"
            fullWidth={mobile}
            className={classes.touchButton}
            // На телефоне кнопка во всю ширину и без иконки: при крупном шрифте иконка
            // отнимала место у слова «Скачать», и оно обрезалось (техдолг №24).
            // Индикатор — свой, не `loading` Mantine: тот выключал бы кнопку и терял фокус.
            leftSection={
              mobile && !loading ? undefined : (
                <DownloadButtonIcon icon={IconDownload} loading={loading} />
              )
            }
            aria-busy={loading || undefined}
            onClick={() => download({ url: getExportAllUrl(), fallbackName: 'export.zip' })}
          >
            {t.data.download}
          </Button>
          <Text size="sm" c="dimmed" mt="sm">
            {t.data.limit}
          </Text>
        </Paper>
        <Text size="sm">
          {t.data.feedHint}{' '}
          <Anchor component={Link} to={paths.transactions} inherit underline="always">
            {t.data.feedLink}
          </Anchor>
        </Text>
      </Stack>
    </>
  )
}
