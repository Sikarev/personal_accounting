import { Button } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'

import { useT } from '@/shared/i18n'
import { SettingsSection } from '../../../ui/components/SettingsSection'
import { useFocusAfterToggle } from '../../hooks/useFocusAfterToggle'
import { PasswordChangeForm } from './PasswordChangeForm'

/**
 * Смена пароля: текущий + новый → `POST /me/password` (204). Сервер завершает остальные
 * сессии — об этом говорит описание блока и тост.
 */
export function PasswordSection({ onChanged }: { onChanged?: () => void }) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const { request: requestFocus, fieldRef, toggleRef } = useFocusAfterToggle()

  const close = () => {
    setEditing(false)
    requestFocus('toggle')
  }

  return (
    <SettingsSection title={t.profile.password.title} description={t.profile.password.description}>
      {editing ? (
        <PasswordChangeForm
          fieldRef={fieldRef}
          onChanged={() => {
            notifications.show({ message: t.profile.password.changed })
            close()
            onChanged?.()
          }}
          onCancel={close}
        />
      ) : (
        <div>
          <Button
            ref={toggleRef}
            variant="default"
            size="md"
            onClick={() => {
              setEditing(true)
              requestFocus('field')
            }}
          >
            {t.profile.password.change}
          </Button>
        </div>
      )}
    </SettingsSection>
  )
}
