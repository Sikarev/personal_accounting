import { Alert, Anchor, Checkbox, Group, Text, TextInput, VisuallyHidden } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useRef } from 'react'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'
import { AuthLayout, DemoNotice, PasswordField, SubmitForm } from '@/shared/ui'
import { icons } from '@/theme'
import { useAuthForm } from '../hooks/useAuthForm'
import { MAX_LENGTH, type AuthMode } from '../model/authForm'
import { AuthModeSwitch } from './components/AuthModeSwitch'
import { ConsentLabel } from './components/ConsentLabel'
import { InviteFormError } from './components/InviteFormError'
import classes from './AuthPage.module.css'

/** Сборка для закрытого показа (deploy/web.Dockerfile). Обычная сборка плашки не содержит. */
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'

/**
 * Вход и регистрация — одна форма с переключателем (roadmap, этап 1) на двух адресах,
 * `/login` и `/register`, чтобы на каждый можно было дать ссылку. Оба маршрута рисуют
 * этот компонент на одном месте дерева, поэтому при переключении введённые e-mail
 * и пароль сохраняются.
 *
 * По приглашению в семью (`?invite=1&next=/invite`, ссылки с экрана приглашения): токен
 * берётся из хранилища вкладки, куда его положил экран приглашения (в адресе токена нет),
 * регистрация отправляет `inviteToken` и сразу ведёт на главную — человек уже в семье; вход
 * возвращает к приглашению (`next`). Переключатель сохраняет параметры, поэтому режим
 * приглашения не теряется.
 */

export function AuthPage({ mode }: { mode: AuthMode }) {
  const t = useT()
  const { form, formError, clearError, resetErrors, submit, pending, inviteToken, inviteLost } =
    useAuthForm(mode)
  const nameRef = useRef<HTMLInputElement>(null)
  const isRegister = mode === 'register'

  const title = isRegister ? t.auth.register.title : t.auth.login.title

  return (
    <AuthLayout>
      <VisuallyHidden component="h1">{title}</VisuallyHidden>
      {DEMO_MODE && <DemoNotice />}
      <AuthModeSwitch mode={mode} onSwitch={resetErrors} />

      {inviteToken && (
        <Text size="sm" mb="md">
          {isRegister ? t.invite.registerNote : t.invite.loginNote}
        </Text>
      )}
      {inviteLost && (
        <Alert
          variant="light"
          mb="md"
          icon={<IconInfoCircle size={icons.size.md} stroke={icons.stroke} />}
        >
          {t.invite.linkLost}
        </Alert>
      )}

      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={
          formError?.invite ? (
            <InviteFormError
              text={formError.text}
              onContinue={() => {
                clearError()
                nameRef.current?.focus()
              }}
            />
          ) : (
            (formError?.text ?? null)
          )
        }
        retryable={formError?.retryable}
        submitLabel={isRegister ? t.auth.register.submit : t.auth.login.submit}
        pending={pending}
      >
        {isRegister && (
          <TextInput
            ref={nameRef}
            size="md"
            label={t.auth.fields.name}
            autoComplete="name"
            autoCapitalize="words"
            maxLength={MAX_LENGTH.name}
            required
            withAsterisk={false}
            value={form.values.name}
            onChange={(e) => form.setValue('name', e.currentTarget.value)}
            error={form.errors.name}
          />
        )}
        <TextInput
          size="md"
          label={t.auth.fields.email}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={MAX_LENGTH.email}
          required
          withAsterisk={false}
          value={form.values.email}
          onChange={(e) => form.setValue('email', e.currentTarget.value)}
          error={form.errors.email}
        />
        <div>
          <PasswordField
            label={t.auth.fields.password}
            description={isRegister ? t.auth.fields.passwordHint : undefined}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            maxLength={MAX_LENGTH.password}
            required
            withAsterisk={false}
            value={form.values.password}
            onChange={(e) => form.setValue('password', e.currentTarget.value)}
            error={form.errors.password}
          />
          {!isRegister && (
            <Group justify="flex-end">
              <Anchor
                component={Link}
                to={paths.forgotPassword}
                // E-mail переносится в форму восстановления — не вводить его второй раз.
                state={{ email: form.values.email.trim() }}
                size="sm"
                className={classes.forgot}
              >
                {t.auth.login.forgotPassword}
              </Anchor>
            </Group>
          )}
        </div>
        {isRegister && (
          <Checkbox
            size="md"
            checked={form.values.acceptTerms}
            onChange={(e) => form.setValue('acceptTerms', e.currentTarget.checked)}
            error={form.errors.acceptTerms}
            aria-invalid={!!form.errors.acceptTerms || undefined}
            label={<ConsentLabel />}
            classNames={{ label: classes.consentLabel }}
          />
        )}
      </SubmitForm>
    </AuthLayout>
  )
}
