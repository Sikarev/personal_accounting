import { Paper } from '@mantine/core'
import type { ReactNode } from 'react'

import classes from './SectionMenu.module.css'

export type SectionMenuProps = {
  /** Пункты: `SectionMenuLink`, `SectionMenuButton`. */
  children: ReactNode
  /** Отступ сверху — у второго списка на экране. */
  mt?: 'lg'
}

/** Список разделов карточкой: «Ещё» на mobile и «Настройки». */
export function SectionMenu({ children, mt }: SectionMenuProps) {
  return (
    <Paper withBorder radius="lg" mt={mt} className={classes.list}>
      {children}
    </Paper>
  )
}
