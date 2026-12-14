import { Alert, List, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertCircle } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useRemoveFamilyMember, type FamilyMember } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { BusyButton } from '@/shared/ui'
import { icons } from '@/theme'
import { familyErrorText, isNotFound, refreshRoleIfNotOwner } from '../../model/familyErrors'
import classes from '../family.module.css'

export function RemoveMemberContent({
  member,
  onDone,
}: {
  member: FamilyMember
  onDone: () => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const remove = useRemoveFamilyMember()

  const submit = () => {
    setError(null)
    return remove.mutateAsync(
      { userId: member.userId },
      {
        onSuccess: () => {
          // Состав семьи изменился: участники, `memberCount` в `/me`, а у операций
          // с переводами ушедшего — `editable`. Перечитываем всё активное.
          void queryClient.invalidateQueries()
          notifications.show({ message: t.family.remove.done(member.name) })
          onDone()
        },
        onError: (e) => {
          setError(familyErrorText(e, t, 'member'))
          // Участника уже нет — список устарел.
          if (isNotFound(e)) void queryClient.invalidateQueries()
          refreshRoleIfNotOwner(e, queryClient)
        },
      },
    )
  }

  return (
    <Stack gap="md">
      <Text className={classes.wrap}>{t.family.remove.lead(member.name)}</Text>
      <List spacing="xs" className={classes.consequences}>
        <List.Item>{t.family.remove.personal}</List.Item>
        <List.Item>{t.family.remove.transfers}</List.Item>
        <List.Item>{t.family.remove.operations}</List.Item>
      </List>
      <Text>{t.family.remove.back}</Text>
      {error && (
        <Alert
          color="red"
          variant="light"
          role="alert"
          icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
        >
          {error}
        </Alert>
      )}
      <BusyButton size="md" fullWidth color="red.9" onClick={submit}>
        {t.family.remove.submit}
      </BusyButton>
    </Stack>
  )
}
