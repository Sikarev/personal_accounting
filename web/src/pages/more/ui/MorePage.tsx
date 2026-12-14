import { Box } from '@mantine/core'
import { IconLogout } from '@tabler/icons-react'

import { ApiStatus } from '@/features/api-status/ui/ApiStatus'
import { useLogoutAction } from '@/features/auth/hooks/useLogoutAction'
import { useT } from '@/shared/i18n'
import { moreItems } from '@/shared/navigation/menu'
import { PageHeader, SectionMenu, SectionMenuButton, SectionMenuLink } from '@/shared/ui'

/** Экран «Ещё» (mobile): разделы, которым не хватило места в нижней панели. */
export function MorePage() {
  const t = useT()
  const { logout, isPending: loggingOut, showLoader: logoutLoader } = useLogoutAction()
  const descriptions: Record<string, string> = {
    accounts: t.pages.more.accountsDescription,
    settings: t.pages.more.settingsDescription,
  }

  return (
    <>
      <PageHeader title={t.nav.more} />
      <SectionMenu>
        {moreItems.map((item) => (
          <SectionMenuLink
            key={item.to}
            to={item.to}
            label={t.nav[item.label]}
            description={descriptions[item.label]}
            icon={item.icon}
          />
        ))}
      </SectionMenu>
      <SectionMenu mt="lg">
        <SectionMenuButton
          label={t.auth.logout}
          icon={IconLogout}
          onClick={logout}
          pending={loggingOut}
          showLoader={logoutLoader}
        />
      </SectionMenu>
      {import.meta.env.DEV && (
        <Box mt="lg">
          <ApiStatus />
        </Box>
      )}
    </>
  )
}
