import { Loader } from '@mantine/core'
import type { Icon } from '@tabler/icons-react'

import { icons } from '../../theme'

/**
 * Иконка кнопки скачивания, на время долгой выгрузки — индикатор на её месте.
 *
 * Свой индикатор вместо пропа `loading` у `Button`/`ActionIcon`: Mantine с `loading` делает
 * кнопку `disabled`, фокус с неё уходит на `body` и не возвращается после скачивания.
 * Кнопка остаётся активной (повторное нажатие отсекает `useDownload`), занятость для
 * диктора — `aria-busy` на самой кнопке. Размер тот же, что у иконки: подпись не прыгает.
 */
export function DownloadButtonIcon({
  icon: IconComponent,
  loading,
  size = 'md',
}: {
  icon: Icon
  loading: boolean
  size?: keyof typeof icons.size
}) {
  if (loading) {
    return <Loader size={icons.size[size]} color="currentColor" aria-hidden />
  }
  return <IconComponent size={icons.size[size]} stroke={icons.stroke} />
}
