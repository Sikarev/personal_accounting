import { NavLink, ThemeIcon } from '@mantine/core'
import { IconChevronRight, type Icon } from '@tabler/icons-react'
import { Link } from 'react-router'

import { icons } from '@/theme'
import classes from './SectionMenu.module.css'

export type SectionMenuLinkProps = {
  to: string
  label: string
  description?: string
  icon: Icon
}

/** Пункт `SectionMenu` — ссылка на раздел: иконка, название с пояснением, стрелка. */
export function SectionMenuLink({ to, label, description, icon: ItemIcon }: SectionMenuLinkProps) {
  return (
    <NavLink
      component={Link}
      to={to}
      label={label}
      description={description}
      leftSection={
        <ThemeIcon variant="light" size="lg" radius="md" aria-hidden>
          <ItemIcon size={icons.size.md} stroke={icons.stroke} />
        </ThemeIcon>
      }
      rightSection={
        <IconChevronRight
          size={icons.size.md}
          stroke={icons.stroke}
          className={classes.chevron}
          aria-hidden
        />
      }
      className={classes.item}
      classNames={{
        body: classes.body,
        label: classes.label,
        description: classes.description,
        section: classes.section,
      }}
    />
  )
}
