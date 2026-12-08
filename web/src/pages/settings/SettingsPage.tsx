import { NavLink, Paper, ThemeIcon } from '@mantine/core'
import {
  IconCategory,
  IconChevronRight,
  IconDownload,
  IconUserCircle,
  IconUsers,
} from '@tabler/icons-react'
import { Link } from 'react-router'

import { paths } from '../../app/navigation'
import { useT } from '../../shared/i18n'
import { PageHeader } from '../../shared/ui'
import { icons } from '../../theme'
// Тот же вид списка разделов, что на экране «Ещё».
import classes from '../MorePage.module.css'

/** Меню настроек: «Профиль», «Семья», «Категории» и «Данные». */
export function SettingsPage() {
  const t = useT()
  const sections = [
    {
      to: paths.settingsProfile,
      label: t.profile.title,
      description: t.settings.profileDescription,
      icon: IconUserCircle,
    },
    {
      to: paths.settingsFamily,
      label: t.family.title,
      description: t.settings.familyDescription,
      icon: IconUsers,
    },
    {
      to: paths.settingsCategories,
      label: t.categories.title,
      description: t.settings.categoriesDescription,
      icon: IconCategory,
    },
    {
      to: paths.settingsData,
      label: t.data.title,
      description: t.settings.dataDescription,
      icon: IconDownload,
    },
  ]

  return (
    <>
      <PageHeader title={t.nav.settings} />
      <Paper withBorder radius="lg" className={classes.list}>
        {sections.map((item) => (
          <NavLink
            key={item.to}
            component={Link}
            to={item.to}
            label={item.label}
            description={item.description}
            leftSection={
              <ThemeIcon variant="light" size="lg" radius="md" aria-hidden>
                <item.icon size={icons.size.md} stroke={icons.stroke} />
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
        ))}
      </Paper>
    </>
  )
}
