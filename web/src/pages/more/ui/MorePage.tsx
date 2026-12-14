import { Box, Loader, NavLink, Paper, ThemeIcon } from '@mantine/core'
import { IconChevronRight, IconLogout } from '@tabler/icons-react'
import { Link } from 'react-router'

import { ApiStatus } from '@/features/api-status/ui/ApiStatus'
import { useLogoutAction } from '@/features/auth/hooks/useLogoutAction'
import { useT } from '@/shared/i18n'
import { moreItems } from '@/shared/navigation/menu'
import { PageHeader } from '@/shared/ui'
import { icons } from '@/theme'
import classes from '@/shared/ui/SectionMenu/SectionMenu.module.css'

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
      <Paper withBorder radius="lg" className={classes.list}>
        {moreItems.map((item) => (
          <NavLink
            key={item.to}
            component={Link}
            to={item.to}
            label={t.nav[item.label]}
            description={descriptions[item.label]}
            leftSection={
              <ThemeIcon variant="light" size="lg" radius="md" aria-hidden>
                <item.icon size={icons.size.md} stroke={icons.stroke} />
              </ThemeIcon>
            }
            rightSection={
              <IconChevronRight
                size={icons.size.md}
                stroke={icons.stroke}
                className={classes.chevron}
                aria-hidden
              />
            }
            className={classes.item}
            classNames={{
              body: classes.body,
              label: classes.label,
              description: classes.description,
              section: classes.section,
            }}
          />
        ))}
      </Paper>
      <Paper withBorder radius="lg" mt="lg" className={classes.list}>
        <NavLink
          component="button"
          type="button"
          label={t.auth.logout}
          onClick={logout}
          // Не disabled: фокус остаётся на пункте (useLogoutAction, техдолг №63).
          aria-busy={loggingOut || undefined}
          leftSection={
            <ThemeIcon variant="light" color="gray" size="lg" radius="md" aria-hidden>
              {logoutLoader ? (
                <Loader size={icons.size.md} color="currentColor" />
              ) : (
                <IconLogout size={icons.size.md} stroke={icons.stroke} />
              )}
            </ThemeIcon>
          }
          className={classes.item}
          // Без classes.section: иконка «Выйти» видна и при крупном шрифте — на её месте
          // индикатор выхода (useLogoutAction), иначе зрячий не видел бы, что выход идёт.
          classNames={{ body: classes.body, label: classes.label }}
        />
      </Paper>
      {import.meta.env.DEV && (
        <Box mt="lg">
          <ApiStatus />
        </Box>
      )}
    </>
  )
}
