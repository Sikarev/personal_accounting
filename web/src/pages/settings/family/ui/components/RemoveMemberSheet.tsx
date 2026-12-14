import { useState } from 'react'

import type { FamilyMember } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { ResponsiveSheet } from '@/shared/ui'
import { RemoveMemberContent } from './RemoveMemberContent'

/**
 * Окно исключения участника: что произойдёт (решение Q2) и красная кнопка. Подтверждение
 * здесь уместно — исключение необратимо, вернуть можно только новым приглашением
 * (ux.md, принцип 4).
 */
export function RemoveMemberSheet({
  member,
  opened,
  onClose,
  onRemoved,
}: {
  member: FamilyMember | null
  opened: boolean
  onClose: () => void
  /** Участник исключён и окно закрылось: его строки больше нет, фокус ставит экран. */
  onRemoved: () => void
}) {
  const t = useT()
  const [removed, setRemoved] = useState(false)

  return (
    <ResponsiveSheet
      opened={opened}
      onClose={onClose}
      title={t.family.remove.title}
      desktopSize="sm"
      // После исключения кнопки меню, открывшей окно, уже нет — фокус ставит экран.
      returnFocus={!removed}
      onExitTransitionEnd={() => {
        if (removed) onRemoved()
        setRemoved(false)
      }}
    >
      {member && (
        <RemoveMemberContent
          key={member.userId}
          member={member}
          onDone={() => {
            setRemoved(true)
            onClose()
          }}
        />
      )}
    </ResponsiveSheet>
  )
}
