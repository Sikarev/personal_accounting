import { Button, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { browserTimezone } from '../../../features/auth/session'
import { getGetMeQueryKey, useUpdateMe, type MeUser } from '../../../shared/api'
import { useT, type Messages } from '../../../shared/i18n'
import { submitErrorState } from '../../../shared/lib/submitErrorState'
import { sameTimezone, timezoneLabel, utcOffsetMinutes } from '../../../shared/lib/timezones'
import { useFormState, type FormErrors } from '../../../shared/lib/useFormState'
import { SubmitForm, TimezoneSelect } from '../../../shared/ui'
import { ProfileSection } from './ProfileSection'
import classes from './profile.module.css'

/** Ограничение длины имени из контракта (`UserName`). */
const NAME_MAX = 100

type Values = { name: string; timezone: string }

function validate(v: Values, t: Messages): FormErrors {
  const errors: FormErrors = {}
  const name = v.name.trim()
  if (!name) errors.name = t.profile.data.nameRequired
  else if (name.length > NAME_MAX) errors.name = t.profile.data.nameTooLong
  return errors
}

/**
 * Имя и часовой пояс: `PATCH /me`, форма ждёт ответа. Ответ — новый `Me` — сразу кладётся
 * в кэш: от пояса зависит «сегодня» (`useToday`) во всём приложении.
 */
export function ProfileDataSection({ user }: { user: MeUser }) {
  const t = useT()
  const queryClient = useQueryClient()
  const form = useFormState<Values>({ name: user.name, timezone: user.timezone })
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  const update = useUpdateMe()

  // Пояс браузера отличается от сохранённого (переехали, в поездке) — предлагаем, но не
  // меняем сами: «сегодня» в операциях сдвинулось бы без ведома пользователя.
  // Пояс, которого Intl не знает, не предлагаем.
  // Считается один раз: пояс браузера за время на экране не меняется.
  const [browser] = useState(() => {
    const zone = browserTimezone()
    return utcOffsetMinutes(zone) === null ? null : zone
  })
  // Сравнение — с учётом синонимов: Chrome называет `Europe/Kyiv` (сохранённый из Firefox)
  // `Europe/Kiev`, и строковое сравнение показывало бы подсказку постоянно.
  const suggestBrowser =
    browser !== null &&
    !sameTimezone(browser, user.timezone) &&
    !sameTimezone(browser, form.values.timezone)

  const submit = () => {
    const errors = validate(form.values, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return

    update.mutate(
      { data: { name: form.values.name.trim(), timezone: form.values.timezone } },
      {
        onSuccess: (me) => {
          queryClient.setQueryData(getGetMeQueryKey(), me)
          // Имя в поле — как сохранил сервер (без пробелов по краям).
          form.setValues({ name: me.user.name, timezone: me.user.timezone })
          notifications.show({ message: t.profile.data.saved })
        },
        onError: (error) => {
          const state = submitErrorState(error, t, ['name', 'timezone'], {
            name: {
              required: t.profile.data.nameRequired,
              too_long: t.profile.data.nameTooLong,
              invalid_format: t.profile.data.nameInvalid,
            },
            timezone: { invalid_value: t.profile.data.timezoneInvalid },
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
    <ProfileSection title={t.profile.data.title}>
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={formError?.text ?? null}
        retryable={formError?.retryable}
        submitLabel={t.profile.data.submit}
        pending={update.isPending}
      >
        <TextInput
          size="md"
          label={t.profile.data.name}
          autoComplete="name"
          maxLength={NAME_MAX}
          value={form.values.name}
          onChange={(e) => form.setValue('name', e.currentTarget.value)}
          error={form.errors.name}
        />
        <TimezoneSelect
          label={t.profile.data.timezone}
          description={t.profile.data.timezoneHint}
          value={form.values.timezone}
          onChange={(timezone) => form.setValue('timezone', timezone)}
          error={form.errors.timezone}
        />
        {suggestBrowser && browser && (
          <div className={classes.hint}>
            <Text size="sm">{t.profile.data.browserTimezone(timezoneLabel(browser, t))}</Text>
            <Button
              variant="default"
              size="md"
              onClick={(event) => {
                // Кнопка с подсказкой сейчас исчезнет — фокус переводим на следующий шаг,
                // «Сохранить», а не теряем на body.
                event.currentTarget.form
                  ?.querySelector<HTMLButtonElement>('button[type="submit"]')
                  ?.focus()
                form.setValue('timezone', browser)
              }}
            >
              {t.profile.data.useBrowserTimezone}
            </Button>
          </div>
        )}
      </SubmitForm>
    </ProfileSection>
  )
}
