import { Button, Group, Text } from '@mantine/core'
import { useState } from 'react'

import type { FamilyMember } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { ResponsiveSheet } from '@/shared/ui'
import { ProfileSection } from '../../../ui/components/SettingsSection'
import { LeaveContent } from './LeaveContent'
import profileClasses from '../../../ui/profile.module.css'

/**
 * Выход из семьи (решение Q2). Блок показывается, только если в семье есть кто-то ещё:
 * единственному участнику выходить некуда (409 `sole_member`). Единственному владельцу —
 * объяснение вместо кнопки (иначе 409 `last_owner`), как в удалении аккаунта.
 */
export function LeaveSection({
  members,
  meId,
  isOwner,
}: {
  members: readonly FamilyMember[] | undefined
  meId: string
  isOwner: boolean
}) {
  const t = useT()
  const [opened, setOpened] = useState(false)
  // Пока список не загрузился, кнопка есть: сервер всё равно ответит 409 с тем же текстом.
  const soleOwner =
    isOwner &&
    !!members &&
    members.filter((m) => m.role === 'owner' && m.userId !== meId).length === 0

  return (
    <ProfileSection title={t.family.leave.title}>
      <Text>{t.family.leave.text}</Text>
      {soleOwner ? (
        <Text fw={500}>{t.family.leave.soleOwner}</Text>
      ) : (
        <Group>
          <Button
            variant="default"
            size="md"
            className={profileClasses.danger}
            onClick={() => setOpened(true)}
          >
            {t.family.leave.open}
          </Button>
        </Group>
      )}
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.family.leave.sheetTitle}
        desktopSize="sm"
      >
        <LeaveContent />
      </ResponsiveSheet>
    </ProfileSection>
  )
}
