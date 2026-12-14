import { Loader, NavLink, ThemeIcon } from '@mantine/core'
import type { Icon } from '@tabler/icons-react'

import { icons } from '@/theme'
import classes from './SectionMenu.module.css'

export type SectionMenuButtonProps = {
  label: string
  icon: Icon
  onClick: () => void
  /** Запрос идёт: пункт не `disabled` — фокус остаётся на нём (техдолг №63). */
  pending?: boolean
  /** Показать индикатор на месте иконки (запрос дольше 300 мс). */
  showLoader?: boolean
}

/** Пункт `SectionMenu` — действие («Выйти»): без стрелки, иконка серая. */
export function SectionMenuButton({
  label,
  icon: ItemIcon,
  onClick,
  pending,
  showLoader,
}: SectionMenuButtonProps) {
  return (
    <NavLink
      component="button"
      type="button"
      label={label}
      onClick={onClick}
      aria-busy={pending || undefined}
      leftSection={
        <ThemeIcon variant="light" color="gray" size="lg" radius="md" aria-hidden>
          {showLoader ? (
            <Loader size={icons.size.md} color="currentColor" />
          ) : (
            <ItemIcon size={icons.size.md} stroke={icons.stroke} />
          )}
        </ThemeIcon>
      }
      className={classes.item}
      // Без classes.section: иконка видна и при крупном шрифте — на её месте индикатор,
      // иначе зрячий не видел бы, что запрос идёт.
      classNames={{ body: classes.body, label: classes.label }}
    />
  )
}
