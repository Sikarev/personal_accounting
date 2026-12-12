import { Alert, Anchor, Checkbox, Group, Text, TextInput, VisuallyHidden } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useRef, useState } from 'react'
import { notifications } from '@mantine/notifications'
import { Link, useLocation, useSearchParams } from 'react-router'

import { paths } from '../../app/navigation'
import { browserTimezone, useCompleteSignIn } from '../../features/auth/session'
import { ApiError, useLogin, useRegister } from '../../shared/api'
import { useT, type Messages } from '../../shared/i18n'
import { forgetLinkToken, readLinkToken } from '../../shared/lib/linkToken'
import { safeNextPath } from '../../shared/lib/safeNext'
import { submitErrorState } from '../../shared/lib/submitErrorState'
import { useFormState, type FormErrors } from '../../shared/lib/useFormState'
import { AuthLayout, DemoNotice, PasswordField, SubmitForm } from '../../shared/ui'
import { icons } from '../../theme'
import classes from './AuthPage.module.css'

export type AuthMode = 'login' | 'register'

/** Ограничения длины из контракта (`RegisterRequest`): браузер не даст ввести больше. */
const MAX_LENGTH = { name: 100, email: 254, password: 128 } as const
const MIN_PASSWORD = 8

/** Сборка для закрытого показа (deploy/web.Dockerfile). Обычная сборка плашки не содержит. */
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'

type Values = { name: string; email: string; password: string; acceptTerms: boolean }

/** Клиентская проверка — только очевидное; остальное проверит сервер. */
function validate(mode: AuthMode, v: Values, t: Messages): FormErrors {
  const errors: FormErrors = {}
  if (mode === 'register' && !v.name.trim()) errors.name = t.auth.validation.nameRequired
  if (!v.email.trim()) errors.email = t.auth.validation.emailRequired
  if (!v.password) errors.password = t.auth.validation.passwordRequired
  else if (mode === 'register' && v.password.length < MIN_PASSWORD) {
    errors.password = t.auth.validation.passwordTooShort
  }
  if (mode === 'register' && !v.acceptTerms) errors.acceptTerms = t.auth.validation.consentRequired
  return errors
}

/** Ошибка регистрации из-за приглашения (недействительно, неверной длины). */
function isInviteError(error: unknown): boolean {
  return (
    error instanceof ApiError && !!error.problem?.errors?.some((e) => e?.field === 'inviteToken')
  )
}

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
  const location = useLocation()
  const [params] = useSearchParams()
  const completeSignIn = useCompleteSignIn()
  const form = useFormState<Values>({ name: '', email: '', password: '', acceptTerms: false })
  const [formError, setFormError] = useState<{
    text: string
    retryable: boolean
    /** Приглашение недействительно: со ссылкой «Зарегистрироваться без приглашения». */
    invite?: boolean
  } | null>(null)

  const nameRef = useRef<HTMLInputElement>(null)
  const login = useLogin()
  const register = useRegister()
  const pending = login.isPending || register.isPending
  const isRegister = mode === 'register'
  // Токен приглашения читается из хранилища один раз: если сервер ответит «недействительно»,
  // токен забывается, а экран остаётся в режиме приглашения со своим сообщением об ошибке.
  const [storedInvite] = useState(() => readLinkToken('invite'))
  const inviteRequested = params.has('invite')
  const inviteToken = (inviteRequested && storedInvite) || null
  // `?invite=1` без токена — вход или регистрацию открыли в другой вкладке, где ссылки-
  // приглашения не открывали. Тогда это обычный вход: `next=/invite` вёл бы на
  // «приглашение недействительно», поэтому он не учитывается.
  const inviteLost = inviteRequested && !inviteToken
  const next = safeNextPath(
    inviteLost ? null : (params.get('next') ?? (inviteToken ? paths.invite : null)),
  )

  const fieldOverrides = {
    email: {
      email_taken: t.auth.validation.emailTaken,
      invalid_format: t.auth.validation.emailInvalid,
      required: t.auth.validation.emailRequired,
    },
    password: {
      too_short: t.auth.validation.passwordTooShort,
      too_long: t.auth.validation.passwordTooLong,
      required: t.auth.validation.passwordRequired,
    },
    name: { required: t.auth.validation.nameRequired },
  }

  const onError = (error: unknown) => {
    if (isRegister && isInviteError(error)) {
      forgetLinkToken('invite')
      form.showErrors({})
      setFormError({ text: t.invite.invalidOnRegister, retryable: false, invite: true })
      return
    }
    const fields = isRegister ? ['name', 'email', 'password'] : ['email', 'password']
    const state = submitErrorState(error, t, fields, fieldOverrides)
    form.showErrors(state.fieldErrors)
    setFormError(state.formError ? { text: state.formError, retryable: state.retryable } : null)
  }

  const submit = () => {
    const errors = validate(mode, form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return

    const { name, email, password } = form.values
    if (isRegister) {
      register.mutate(
        {
          data: {
            name: name.trim(),
            email: email.trim(),
            password,
            timezone: browserTimezone(),
            acceptTerms: true,
            ...(inviteToken ? { inviteToken } : {}),
          },
        },
        {
          onSuccess: (me) => {
            if (!inviteToken) return completeSignIn(me, next)
            forgetLinkToken('invite')
            // По приглашению человек уже в семье: на главную, а не обратно к приглашению.
            completeSignIn(me, paths.home)
            notifications.show({ message: t.invite.joined(me.family.name) })
          },
          onError,
        },
      )
    } else {
      login.mutate(
        { data: { email: email.trim(), password } },
        { onSuccess: (me) => completeSignIn(me, next), onError },
      )
    }
  }

  // Переключение режима сбрасывает ошибки: они относились к другой форме.
  const resetErrors = () => {
    form.setErrors({})
    setFormError(null)
  }

  const title = isRegister ? t.auth.register.title : t.auth.login.title

  return (
    <AuthLayout>
      <VisuallyHidden component="h1">{title}</VisuallyHidden>
      {DEMO_MODE && <DemoNotice />}
      <nav aria-label={t.auth.modeLabel} className={classes.switch}>
        {(['login', 'register'] as const).map((m) => (
          <Link
            key={m}
            // Параметры (в том числе next) сохраняются: после регистрации тоже вернёмся туда.
            to={{ pathname: m === 'login' ? paths.login : paths.register, search: location.search }}
            replace
            className={classes.switchItem}
            data-active={m === mode || undefined}
            aria-current={m === mode ? 'page' : undefined}
            onClick={m === mode ? undefined : resetErrors}
          >
            {m === 'login' ? t.auth.login.tab : t.auth.register.tab}
          </Link>
        ))}
      </nav>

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
            <>
              <Text inherit>{formError.text}</Text>
              {/* Без параметров: та же форма, но обычная регистрация. Введённое сохранится —
                  маршрут тот же, компонент тот же, поэтому сообщение снимаем сами, а фокус
                  с исчезающей ссылки переводим в первое поле. Цвет — текста сообщения: цвет
                  ссылки на красной подложке не проходит AA. */}
              <Anchor
                component={Link}
                to={paths.register}
                replace
                underline="always"
                c="inherit"
                onClick={() => {
                  setFormError(null)
                  nameRef.current?.focus()
                }}
              >
                {t.invite.registerWithout}
              </Anchor>
            </>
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

/**
 * Подпись согласия со ссылками на документы. Документы открываются в новой вкладке:
 * переход в этой же вкладке стёр бы заполненную форму.
 */
function ConsentLabel() {
  const t = useT()
  const r = t.auth.register
  const docLink = (to: string, text: string) => (
    <Anchor component={Link} to={to} target="_blank" rel="noopener" inherit>
      {text}
      <VisuallyHidden> {r.opensInNewTab}</VisuallyHidden>
    </Anchor>
  )
  return (
    <Text component="span" inherit>
      {r.consentStart}
      {docLink(paths.legalTerms, r.consentTerms)}
      {r.consentMiddle}
      {docLink(paths.legalPrivacy, r.consentPrivacy)}
    </Text>
  )
}
