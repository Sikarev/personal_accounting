import { Alert } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'

import { icons } from '@/theme'

/** Ошибка вступления над кнопкой; `role="alert"` — диктор объявляет её сразу. */
export function InviteError({ text }: { text: string }) {
  return (
    <Alert
      color="red"
      variant="light"
      role="alert"
      icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
    >
      {text}
    </Alert>
  )
}
