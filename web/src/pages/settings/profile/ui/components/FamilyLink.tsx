import { Anchor } from '@mantine/core'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import classes from '../../../ui/profile.module.css'

/**
 * Ссылка на «Настройки → Семья», где назначают другого владельца. Из открытого окна —
 * с заменой записи истории (см. `ResponsiveSheet`).
 */
export function FamilyLink({ fromSheet = false }: { fromSheet?: boolean }) {
  const t = useT()
  return (
    <Anchor
      component={Link}
      to={paths.settingsFamily}
      replace={fromSheet}
      underline="always"
      // В сообщении об ошибке — цвет его текста: цвет ссылки на красной подложке ниже AA.
      c={fromSheet ? 'inherit' : undefined}
      className={classes.link}
    >
      {t.profile.delete.toFamily}
    </Anchor>
  )
}
