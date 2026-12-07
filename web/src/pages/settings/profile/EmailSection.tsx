import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconAlertCircle, IconCircleCheck, IconMailForward } from '@tabler/icons-react'
import { useState, type Ref } from 'react'

import {
  apiErrorText,
  useRequestEmailChange,
  useResendVerificationEmail,
  type MeUser,
} from '../../../shared/api'
import { useT, type Messages } from '../../../shared/i18n'
import { submitErrorState } from '../../../shared/lib/submitErrorState'
import { useFormState, type FormErrors } from '../../../shared/lib/useFormState'
import { PasswordField, PendingButton, SubmitForm } from '../../../shared/ui'
import { icons, semanticColors } from '../../../theme'
import { ProfileSection } from './ProfileSection'
import classes from './profile.module.css'
import { useFocusAfterToggle } from './useFocusAfterToggle'

const EMAIL_MAX = 254

type Values = { email: string; password: string }

function validate(v: Values, t: Messages): FormErrors {
  const errors: FormErrors = {}
  const email = v.email.trim()
  if (!email) errors.email = t.profile.email.emailRequired
  else if (!/^[^\s@]+@[^\s@]+$/.test(email)) errors.email = t.auth.validation.emailInvalid
  if (!v.password) errors.password = t.auth.validation.passwordRequired
  return errors
}

/**
 * E-mail: текущий адрес и статус подтверждения, смена адреса. Смена — по ссылке из письма
 * на новый адрес (`POST /me/email` → 202); до перехода по ссылке адрес прежний, поэтому
 * после отправки показываем, куда ушло письмо, а адрес в профиле не меняем.
 */
export function EmailSection({
  user,
  passwordChanges = 0,
}: {
  user: MeUser
  /** Счётчик смен пароля: смена пароля отменяет ожидающую смену адреса. */
  passwordChanges?: number
}) {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  // Пароль сменили — сервер отменил ожидающую смену адреса, плашка «Письмо отправлено…»
  // больше не верна. Подстройка состояния под пропс прямо в рендере (как в ResponsiveSheet).
  const [seenPasswordChanges, setSeenPasswordChanges] = useState(passwordChanges)
  if (seenPasswordChanges !== passwordChanges) {
    setSeenPasswordChanges(passwordChanges)
    setSentTo(null)
  }
  const { request: requestFocus, fieldRef, toggleRef, resultRef } = useFocusAfterToggle()

  const resend = useResendVerificationEmail({
    mutation: {
      onSuccess: () => notifications.show({ message: t.auth.banner.resent(user.email) }),
      onError: (error) => notifications.show({ color: 'red', message: apiErrorText(error, t) }),
    },
  })

  const open = () => {
    setEditing(true)
    requestFocus('field')
  }
  const close = () => {
    setEditing(false)
    requestFocus('toggle')
  }
  const sent = (email: string) => {
    setEditing(false)
    setSentTo(email)
    requestFocus('result')
  }

  return (
    <ProfileSection title={t.profile.email.title}>
      <Stack gap="xs">
        <Text fw={600} className={classes.wrap}>
          {user.email}
        </Text>
        {user.emailVerified ? (
          <Group gap="xs" wrap="nowrap">
            <IconCircleCheck
              size={icons.size.md}
              stroke={icons.stroke}
              color={semanticColors.income}
              aria-hidden
            />
            <Text size="sm">{t.profile.email.verified}</Text>
          </Group>
        ) : (
          <>
            <Group gap="xs" wrap="nowrap">
              <IconAlertCircle size={icons.size.md} stroke={icons.stroke} aria-hidden />
              <Text size="sm" fw={500}>
                {t.profile.email.notVerified}
              </Text>
            </Group>
            <Text size="sm" c="dimmed">
              {t.profile.email.notVerifiedHint}
            </Text>
            <div>
              <PendingButton
                variant="light"
                size="md"
                pending={resend.isPending}
                onClick={() => resend.mutate()}
              >
                {t.profile.email.resend}
              </PendingButton>
            </div>
          </>
        )}
      </Stack>

      {sentTo && !editing && (
        <Alert
          ref={resultRef}
          tabIndex={-1}
          role="status"
          variant="light"
          title={t.profile.email.sentTitle}
          icon={<IconMailForward size={icons.size.md} stroke={icons.stroke} />}
          className={classes.wrap}
        >
          {t.profile.email.sent(sentTo)}
        </Alert>
      )}

      {editing ? (
        <EmailChangeForm fieldRef={fieldRef} onSent={sent} onCancel={close} />
      ) : (
        <div>
          <Button ref={toggleRef} variant="default" size="md" onClick={open}>
            {t.profile.email.change}
          </Button>
        </div>
      )}
    </ProfileSection>
  )
}

function EmailChangeForm({
  fieldRef,
  onSent,
  onCancel,
}: {
  fieldRef: Ref<HTMLInputElement>
  onSent: (email: string) => void
  onCancel: () => void
}) {
  const t = useT()
  const form = useFormState<Values>({ email: '', password: '' })
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  // gcTime: 0 — пароль из variables не остаётся в кэше мутаций после закрытия формы.
  const request = useRequestEmailChange({ mutation: { gcTime: 0 } })

  const submit = () => {
    const errors = validate(form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return
    const email = form.values.email.trim()
    request.mutate(
      { data: { email, password: form.values.password } },
      {
        onSuccess: () => onSent(email),
        onError: (error) => {
          const state = submitErrorState(error, t, ['email', 'password'], {
            email: {
              required: t.profile.email.emailRequired,
              invalid_format: t.auth.validation.emailInvalid,
            },
            password: { required: t.auth.validation.passwordRequired },
          })
          form.showErrors(state.fieldErrors)
          setFormError(
            state.formError ? { text: state.formError, retryable: state.retryable } : null,
          )
        },
      },
    )
  }

  return (
    <Stack gap="sm">
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={formError?.text ?? null}
        retryable={formError?.retryable}
        submitLabel={t.profile.email.submit}
        pending={request.isPending}
      >
        <TextInput
          ref={fieldRef}
          size="md"
          type="email"
          label={t.profile.email.newEmail}
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={form.values.email}
          onChange={(e) => form.setValue('email', e.currentTarget.value)}
          error={form.errors.email}
        />
        <PasswordField
          label={t.profile.email.password}
          description={t.profile.email.passwordHint}
          autoComplete="current-password"
          maxLength={128}
          value={form.values.password}
          onChange={(e) => form.setValue('password', e.currentTarget.value)}
          error={form.errors.password}
        />
      </SubmitForm>
      <Button variant="subtle" size="md" fullWidth onClick={onCancel}>
        {t.profile.email.cancel}
      </Button>
    </Stack>
  )
}
