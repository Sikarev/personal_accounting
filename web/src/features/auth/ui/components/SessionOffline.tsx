import { IconWifiOff } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { AuthLayout, EmptyState } from '@/shared/ui'

/** Страница открыта без сети, а вход ещё не проверен (оболочка из кэша service worker). */
export function SessionOffline() {
  const t = useT()
  return (
    <AuthLayout>
      <EmptyState
        icon={IconWifiOff}
        titleOrder={1}
        title={t.network.offlineTitle}
        description={t.network.sessionOffline}
      />
    </AuthLayout>
  )
}
