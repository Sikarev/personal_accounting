import { Alert } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'

import { useT } from '../../i18n'
import { icons } from '../../../theme'

/**
 * Предупреждение закрытого показа: данные вымышленные, стенд могут очистить.
 * Только вид; показывает его экран входа и регистрации, если сборка сделана
 * с `VITE_DEMO_MODE=true` (deploy/deploy.sh).
 */
export function DemoNotice() {
  const t = useT()
  return (
    <Alert
      variant="light"
      mb="md"
      title={t.auth.demo.title}
      icon={<IconInfoCircle size={icons.size.md} stroke={icons.stroke} />}
    >
      {t.auth.demo.text}
    </Alert>
  )
}
