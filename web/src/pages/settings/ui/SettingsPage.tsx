import { IconCategory, IconDownload, IconUserCircle, IconUsers } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { PageHeader, SectionMenu, SectionMenuLink } from '@/shared/ui'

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
      <SectionMenu>
        {sections.map((item) => (
          <SectionMenuLink key={item.to} {...item} />
        ))}
      </SectionMenu>
    </>
  )
}
