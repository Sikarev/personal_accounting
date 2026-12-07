import { Anchor, Button, Group, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { IconDownload } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'

import { paths } from '../../../app/navigation'
import { resetVerifyBannerDismissal } from '../../../features/auth/verifyBannerDismissal'
import { ApiError, useDeleteMe, useListFamilyMembers, type MeFamily } from '../../../shared/api'
import { useT } from '../../../shared/i18n'
import { forgetAllLinkTokens } from '../../../shared/lib/linkToken'
import { submitErrorState } from '../../../shared/lib/submitErrorState'
import { useFormState } from '../../../shared/lib/useFormState'
import { PasswordField, ResponsiveSheet, SubmitForm } from '../../../shared/ui'
import { icons } from '../../../theme'
import { ProfileSection } from './ProfileSection'
import classes from './profile.module.css'

/**
 * Удаление аккаунта — внизу экрана, спокойно: что произойдёт, предложение сначала скачать
 * данные и кнопка, открывающая окно подтверждения с паролем. Подтверждение здесь уместно:
 * действие необратимо (ux.md, принцип 4).
 */
export function DeleteAccountSection({ family }: { family: MeFamily }) {
  const t = useT()
  const [opened, setOpened] = useState(false)

  // Единственный владелец при других участниках удалить аккаунт не может (409
  // owner_must_transfer, Q3). Узнаём это заранее, а не после ввода пароля: владельцу
  // семьи из нескольких человек запрашиваем участников. Пока список грузится или
  // не загрузился, кнопка остаётся — сервер всё равно ответит 409 с тем же текстом.
  const mayBeSoleOwner = family.role === 'owner' && family.memberCount > 1
  const members = useListFamilyMembers({ query: { enabled: mayBeSoleOwner } })
  const soleOwner =
    mayBeSoleOwner &&
    !!members.data &&
    members.data.items.filter((m) => m.role === 'owner').length <= 1

  return (
    <ProfileSection title={t.profile.delete.title}>
      <Stack gap="xs">
        <Text>{t.profile.delete.intro}</Text>
        <Text>{family.memberCount > 1 ? t.profile.delete.withFamily : t.profile.delete.alone}</Text>
      </Stack>
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {t.profile.delete.exportHint}
        </Text>
        {/* Скачивание архива — на экране «Данные» (feat/web-data). */}
        <Button
          component={Link}
          to={paths.settingsData}
          variant="default"
          size="md"
          leftSection={<IconDownload size={icons.size.md} stroke={icons.stroke} aria-hidden />}
        >
          {t.profile.delete.export}
        </Button>
      </Stack>
      {soleOwner ? (
        <Stack gap="xs" align="flex-start">
          <Text fw={500}>{t.profile.delete.soleOwner}</Text>
          <FamilyLink />
        </Stack>
      ) : (
        <Group>
          <Button
            variant="default"
            size="md"
            className={classes.danger}
            onClick={() => setOpened(true)}
          >
            {t.profile.delete.open}
          </Button>
        </Group>
      )}
      <ResponsiveSheet
        opened={opened}
        onClose={() => setOpened(false)}
        title={t.profile.delete.sheetTitle}
        desktopSize="sm"
      >
        <DeleteAccountForm />
      </ResponsiveSheet>
    </ProfileSection>
  )
}

/**
 * Форма в окне: пароль → `DELETE /me`. После 204 сервер уже стёр cookie — дальше как при
 * выходе: на экран входа (с заменой записи истории — ссылка из открытого окна, см.
 * `ResponsiveSheet`), кэш сбрасывается, тост объясняет, что произошло.
 */
function DeleteAccountForm() {
  const t = useT()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const form = useFormState({ password: '' })
  const [formError, setFormError] = useState<{
    text: string
    retryable: boolean
    /** Ошибка `owner_must_transfer`: со ссылкой на «Семью», где назначают владельца. */
    toFamily?: boolean
  } | null>(null)
  // gcTime: 0 — пароль из variables не остаётся в кэше мутаций после закрытия формы.
  const remove = useDeleteMe({ mutation: { gcTime: 0 } })

  const submit = () => {
    setFormError(null)
    if (!form.values.password) {
      form.showErrors({ password: t.auth.validation.passwordRequired })
      return
    }
    form.setErrors({})
    remove.mutate(
      { data: { password: form.values.password } },
      {
        onSuccess: () => {
          resetVerifyBannerDismissal()
          forgetAllLinkTokens()
          // Сначала уходим с защищённого экрана, потом чистим кэш — иначе экран успел бы
          // перезапросить данные и получить 401 (как в useLogoutAction).
          void navigate(paths.login, { replace: true })
          queryClient.clear()
          notifications.show({ message: t.profile.delete.deleted, autoClose: 8000 })
        },
        onError: (error) => {
          // 409 owner_must_transfer — текстом над формой (apiErrorText), полей у него нет.
          const state = submitErrorState(error, t, ['password'], {
            password: { required: t.auth.validation.passwordRequired },
          })
          form.showErrors(state.fieldErrors)
          setFormError(
            state.formError
              ? {
                  text: state.formError,
                  retryable: state.retryable,
                  toFamily: error instanceof ApiError && error.code === 'owner_must_transfer',
                }
              : null,
          )
        },
      },
    )
  }

  return (
    <Stack gap="md">
      <Text>{t.profile.delete.sheetText}</Text>
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={
          formError?.toFamily ? (
            <>
              <Text inherit>{formError.text}</Text>
              <FamilyLink fromSheet />
            </>
          ) : (
            (formError?.text ?? null)
          )
        }
        retryable={formError?.retryable}
        submitLabel={t.profile.delete.submit}
        submitColor="red.9"
        pending={remove.isPending}
      >
        <PasswordField
          label={t.profile.delete.password}
          autoComplete="current-password"
          maxLength={128}
          data-autofocus
          value={form.values.password}
          onChange={(e) => form.setValue('password', e.currentTarget.value)}
          error={form.errors.password}
        />
      </SubmitForm>
    </Stack>
  )
}

/**
 * Ссылка на «Настройки → Семья», где назначают другого владельца. Из открытого окна —
 * с заменой записи истории (см. `ResponsiveSheet`).
 */
function FamilyLink({ fromSheet = false }: { fromSheet?: boolean }) {
  const t = useT()
  return (
    <Anchor
      component={Link}
      to={paths.settingsFamily}
      replace={fromSheet}
      underline="always"
      // В сообщении об ошибке — цвет его текста: цвет ссылки на красной подложке ниже AA.
      c={fromSheet ? 'inherit' : undefined}
      className={classes.link}
    >
      {t.profile.delete.toFamily}
    </Anchor>
  )
}
