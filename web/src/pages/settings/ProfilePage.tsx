import { Stack } from '@mantine/core'

import { paths } from '../../app/navigation'
import { useGetMe } from '../../shared/api'
import { useT } from '../../shared/i18n'
import { useMobileLayout } from '../../shared/lib/useMobileLayout'
import { PageHeader } from '../../shared/ui'
import { DeleteAccountSection } from './profile/DeleteAccountSection'
import { EmailSection } from './profile/EmailSection'
import { PasswordSection } from './profile/PasswordSection'
import { ProfileDataSection } from './profile/ProfileDataSection'
import classes from './profile/profile.module.css'
import { ThemeSection } from './profile/ThemeSection'

/**
 * «Настройки → Профиль»: личные данные (имя, часовой пояс), тема, e-mail, пароль
 * и удаление аккаунта. Блоки независимы: у каждого своя форма и свои ошибки.
 *
 * `/me` внутри оболочки всегда в кэше (без него `RequireAuth` не пускает дальше),
 * поэтому загрузки и пустого состояния у экрана нет.
 */
export function ProfilePage() {
  const t = useT()
  const mobile = useMobileLayout()
  const me = useGetMe()
  if (!me.data) return null
  const { user, family } = me.data

  return (
    <>
      <PageHeader
        title={t.profile.title}
        back={mobile ? { to: paths.settings, label: t.settings.back } : undefined}
      />
      <Stack gap="lg" className={classes.column}>
        {/* key: после смены пользователя (выход и вход другим) формы не держат чужие значения. */}
        <ProfileDataSection key={user.id} user={user} />
        <ThemeSection />
        <EmailSection key={`email-${user.id}`} user={user} />
        <PasswordSection />
        <DeleteAccountSection family={family} />
      </Stack>
    </>
  )
}
