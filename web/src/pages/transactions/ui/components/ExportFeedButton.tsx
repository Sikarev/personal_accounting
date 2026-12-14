import { ActionIcon, Button, Menu } from '@mantine/core'
import { IconDots, IconDownload } from '@tabler/icons-react'

import { useDownload } from '@/features/export/hooks/useDownload'
import { DownloadButtonIcon } from '@/features/export/ui/DownloadButtonIcon'
import { getExportTransactionsUrl, type ExportTransactionsParams } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { icons } from '@/theme'
import common from '../transactions.module.css'
import classes from './ExportFeedButton.module.css'

/**
 * «Скачать CSV» — операции ленты с текущими фильтрами (те же параметры, что у списка).
 *
 * Desktop — кнопка с подписью в заголовке экрана. Mobile — пункт меню «Ещё действия» в
 * заголовке: действие редкое, а кнопка с подписью рядом с «Операции» при крупном шрифте
 * не поместилась бы в строку; кнопка-иконка в 44 px помещается всегда. В окне фильтров
 * действие не ищут — оно не про фильтры, а про результат.
 */
export function ExportFeedButton({
  params,
  mobile,
}: {
  params: ExportTransactionsParams
  mobile: boolean
}) {
  const t = useT()
  const { download, loading } = useDownload()
  const start = () =>
    download({ url: getExportTransactionsUrl(params), fallbackName: 'operations.csv' })

  if (!mobile) {
    return (
      <Button
        variant="default"
        size="md"
        className={common.touchButton}
        leftSection={<DownloadButtonIcon icon={IconDownload} loading={loading} />}
        aria-busy={loading || undefined}
        onClick={start}
      >
        {t.feed.exportCsv}
      </Button>
    )
  }

  return (
    // Без портала: меню остаётся внутри <main> (axe: всё содержимое — в ориентирах).
    <Menu position="bottom-end" withinPortal={false}>
      <Menu.Target>
        <ActionIcon
          variant="subtle"
          color="gray"
          radius="xl"
          className={classes.headerMenu}
          aria-label={t.feed.moreActions}
          aria-busy={loading || undefined}
        >
          <DownloadButtonIcon icon={IconDots} loading={loading} size="lg" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<IconDownload size={icons.size.md} stroke={icons.stroke} />}
          onClick={start}
        >
          {t.feed.exportCsv}
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  )
}
