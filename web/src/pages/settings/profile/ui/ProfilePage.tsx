import { Stack } from '@mantine/core'
import { useState } from 'react'

import { useGetMe } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { paths } from '@/shared/navigation/paths'
import { PageHeader } from '@/shared/ui'
import { DeleteAccountSection } from './components/DeleteAccountSection'
import { EmailSection } from './components/EmailSection'
import { PasswordSection } from './components/PasswordSection'
import { ProfileDataSection } from './components/ProfileDataSection'
import { ThemeSection } from './components/ThemeSection'
import classes from '../../ui/profile.module.css'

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
  // Смена пароля отменяет ожидающую смену e-mail (docs/api.md → «Профиль»): счётчик
  // смен пароля сбрасывает в блоке e-mail плашку «Письмо отправлено…».
  const [passwordChanges, setPasswordChanges] = useState(0)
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
        <EmailSection key={`email-${user.id}`} user={user} passwordChanges={passwordChanges} />
        <PasswordSection onChanged={() => setPasswordChanges((n) => n + 1)} />
        <DeleteAccountSection family={family} />
      </Stack>
    </>
  )
}
