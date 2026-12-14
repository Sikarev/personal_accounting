import { Button, Group, Stack, Text } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { useListFamilyMembers, type MeFamily } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { ResponsiveSheet } from '@/shared/ui'
import { icons } from '@/theme'
import { SettingsSection } from '../../../ui/components/SettingsSection'
import { DeleteAccountForm } from './DeleteAccountForm'
import { FamilyLink } from './FamilyLink'
import common from '../../../ui/settings.module.css'

/**
 * Удаление аккаунта — внизу экрана, спокойно: что произойдёт, предложение сначала скачать
 * данные и кнопка, открывающая окно подтверждения с паролем. Подтверждение здесь уместно:
 * действие необратимо (ux.md, принцип 4).
 */
export function DeleteAccountSection({ family }: { family: MeFamily }) {
  const t = useT()
  const [opened, setOpened] = useState(false)

  // Единственный владелец при других участниках удалить аккаунт не может (409
  // owner_must_transfer, Q3). Узнаём это заранее, а не после ввода пароля: владельцу
  // семьи из нескольких человек запрашиваем участников. Пока список грузится или
  // не загрузился, кнопка остаётся — сервер всё равно ответит 409 с тем же текстом.
  const mayBeSoleOwner = family.role === 'owner' && family.memberCount > 1
  const members = useListFamilyMembers({ query: { enabled: mayBeSoleOwner } })
  const soleOwner =
    mayBeSoleOwner &&
    !!members.data &&
    members.data.items.filter((m) => m.role === 'owner').length <= 1

  return (
    <SettingsSection title={t.profile.delete.title}>
      <Stack gap="xs">
        <Text>{t.profile.delete.intro}</Text>
        <Text>{family.memberCount > 1 ? t.profile.delete.withFamily : t.profile.delete.alone}</Text>
      </Stack>
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {t.profile.delete.exportHint}
        </Text>
        {/* Скачивание архива — на экране «Данные» (feat/web-data). */}
        <Button
          component={Link}
          to={paths.settingsData}
          variant="default"
          size="md"
          leftSection={<IconDownload size={icons.size.md} stroke={icons.stroke} aria-hidden />}
        >
          {t.profile.delete.export}
        </Button>
      </Stack>
      {soleOwner ? (
        <Stack gap="xs" align="flex-start">
          <Text fw={500}>{t.profile.delete.soleOwner}</Text>
          <FamilyLink />
        </Stack>
      ) : (
        <Group>
          <Button
            variant="default"
            size="md"
            className={common.danger}
            onClick={() => setOpened(true)}
          >
            {t.profile.delete.open}
          </Button>
        </Group>
      )}
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.profile.delete.sheetTitle}
        desktopSize="sm"
      >
        <DeleteAccountForm />
      </ResponsiveSheet>
    </SettingsSection>
  )
}
