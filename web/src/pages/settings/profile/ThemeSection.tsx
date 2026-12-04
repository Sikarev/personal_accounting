import { Text, useMantineColorScheme, type MantineColorScheme } from '@mantine/core'

import { useT } from '../../../shared/i18n'
import { SegmentedChoice } from '../../../shared/ui'
import { ProfileSection } from './ProfileSection'

const SCHEMES: readonly MantineColorScheme[] = ['auto', 'light', 'dark']

/**
 * Тема оформления — настройка устройства, а не профиля: хранится в `localStorage` менеджером
 * цветовой схемы Mantine (`MantineProvider`, `defaultColorScheme="auto"`) и применяется сразу.
 * Ранней установки темы до загрузки скрипта нет (техдолг №4): при выбранной тёмной теме
 * возможна короткая светлая вспышка.
 */
export function ThemeSection() {
  const t = useT()
  const { colorScheme, setColorScheme } = useMantineColorScheme()
  return (
    <ProfileSection title={t.profile.theme.title}>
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
    </ProfileSection>
  )
}
