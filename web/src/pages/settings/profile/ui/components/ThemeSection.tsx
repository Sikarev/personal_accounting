import { Text, useMantineColorScheme, type MantineColorScheme } from '@mantine/core'

import { useT } from '@/shared/i18n'
import { SegmentedChoice } from '@/shared/ui'
import { SettingsSection } from '../../../ui/components/SettingsSection'

const SCHEMES: readonly MantineColorScheme[] = ['auto', 'light', 'dark']

/**
 * Тема оформления — настройка устройства, а не профиля: хранится в `localStorage` менеджером
 * цветовой схемы Mantine (`MantineProvider`, `defaultColorScheme="auto"`) и применяется сразу.
 * При загрузке страницы тему до бандла выставляет `public/theme-init.js` — без светлой вспышки.
 */
export function ThemeSection() {
  const t = useT()
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  return (
    <SettingsSection title={t.profile.theme.title}>
      {(titleId) => (
        <>
          <SegmentedChoice
            aria-labelledby={titleId}
            value={colorScheme}
            onChange={setColorScheme}
            options={SCHEMES.map((value) => ({ value, label: t.profile.theme[value] }))}
          />
          <Text size="sm" c="dimmed">
            {t.profile.theme.hint}
          </Text>
        </>
      )}
    </SettingsSection>
  )
}
