import { Paper, Text } from '@mantine/core'
import { IconWifiOff } from '@tabler/icons-react'

import { useT } from '../../i18n'
import { icons } from '../../../theme'
import classes from './OfflineBanner.module.css'

/**
 * Плашка «Нет соединения» (ux.md, §4): что случилось и что это значит для пользователя.
 * Только вид — когда и где её показывать, решает оболочка (`app/layout/NetworkBanner`):
 * там же живая область `role="status"`, которая объявляет её диктору.
 */
export function OfflineBanner() {
  const t = useT()
  return (
    <Paper withBorder shadow="md" radius="lg" className={classes.root}>
      <IconWifiOff
        aria-hidden
        size={icons.size.md}
        stroke={icons.stroke}
        className={classes.icon}
      />
      <Text size="sm">
        <Text span fw={600} size="sm">
          {t.network.offlineTitle}.
        </Text>{' '}
        {t.network.offlineDescription}
      </Text>
    </Paper>
  )
}
