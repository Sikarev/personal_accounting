import { Alert, Button, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import {
  IconAlertCircle,
  IconCircleCheck,
  IconCloudOff,
  IconDownload,
  IconLinkOff,
  IconMailCheck,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'

import { inviteAuthSearch, paths } from '../../app/navigation'
import { DownloadButtonIcon } from '../../features/export/DownloadButtonIcon'
import { useDownload } from '../../features/export/useDownload'
import { timezoneOf } from '../../features/auth/session'
import { dayOf } from '../../features/family/useDayOf'
import { useSwitchFamily } from '../../features/family/useSwitchFamily'
import {
  ApiError,
  apiErrorText,
  getExportAllUrl,
  useAcceptInvite,
  useGetMe,
  usePreviewInvite,
  type InvitePreview,
  type Me,
} from '../../shared/api'
import { useT } from '../../shared/i18n'
import { forgetLinkToken, isInvalidTokenError, useLinkToken } from '../../shared/lib/linkToken'
import { useDelayedLoading } from '../../shared/lib/useDelayedLoading'
import { AuthLayout, BusyButton, EmptyState, ResponsiveSheet } from '../../shared/ui'
import { icons } from '../../theme'
import authClasses from '../auth/auth.module.css'

/** Приглашение недействительно: `invalid_token` (или неверная длина) у поля `token`. */
function isInvalidToken(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 422 &&
    !!error.problem?.errors?.some((e) => e?.field === 'token')
  )
}

/**
 * Экран ссылки-приглашения (`/invite#token=…`, requirements 5.3, решение Q1). Публичный:
 * его открывают и гость, и вошедший. Токен сразу убирается из адреса и хранится во вкладке
 * (`useLinkToken`): ни на этом экране, ни на входе и регистрации по приглашению его в адресе
 * нет (техдолг №55), а после входа экран берёт его из того же хранилища.
 *
 * Сначала `POST /invites/preview` — в какую семью и кто пригласил (токен в теле, а не
 * в адресе запроса: так он не попадает в логи прокси). Дальше:
 * - гость — «Зарегистрироваться» (сразу в семью) или «У меня есть аккаунт» (после входа —
 *   обратно сюда);
 * - вошедший — «Вступить в семью» (`POST /invites/accept`), с подтверждением, если в его
 *   нынешней семье есть данные.
 * После вступления — главная; сохранённый токен забывается.
 */
export function InvitePage() {
  const t = useT()
  const token = useLinkToken('invite')
  const me = useGetMe()
  const preview = usePreviewInvite({
    mutation: {
      onError: (error) => {
        if (isInvalidTokenError(error)) forgetLinkToken('invite')
      },
    },
  })

  // Один запрос на токен, и в StrictMode (ref переживает повторный запуск эффекта).
  const startedFor = useRef<string | null>(null)
  const { mutate } = preview
  useEffect(() => {
    if (!token || startedFor.current === token) return
    startedFor.current = token
    mutate({ data: { token } })
  }, [token, mutate])

  // Вошёл ли пользователь — узнаём один раз. Без данных повторный запрос `/me` (возврат
  // во вкладку) снова переводит его в `pending`: экран не должен мигать «Проверяем…».
  const [meSettled, setMeSettled] = useState(!me.isPending)
  if (!meSettled && !me.isPending) setMeSettled(true)

  const checking = !!token && (preview.isIdle || preview.isPending || !meSettled)
  const showChecking = useDelayedLoading(checking)

  if (!token || isInvalidToken(preview.error)) return <InvalidInvite signedIn={!!me.data} />

  if (checking) {
    if (!showChecking) return null
    return (
      <AuthLayout>
        <div role="status">
          <EmptyState icon={IconMailCheck} titleOrder={1} title={t.invite.checking} />
        </div>
      </AuthLayout>
    )
  }

  if (!preview.data) {
    // Сеть, лимит, сервер: ссылка, возможно, в порядке — даём повторить.
    return (
      <AuthLayout>
        <EmptyState
          icon={IconCloudOff}
          titleOrder={1}
          title={t.invite.errorTitle}
          description={apiErrorText(preview.error, t)}
          action={
            <Button variant="light" size="md" onClick={() => mutate({ data: { token } })}>
              {t.errors.retry}
            </Button>
          }
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      {me.data ? (
        <SignedInInvite token={token} preview={preview.data} me={me.data} />
      ) : (
        // `/me` ответил 401 (гость) или не ответил вовсе — предлагаем войти или
        // зарегистрироваться: без связи вход сам покажет понятную ошибку.
        <InviteSummary preview={preview.data} timezone={timezoneOf(undefined)}>
          <Stack gap="sm">
            <Button
              component={Link}
              to={{ pathname: paths.register, search: inviteAuthSearch }}
              size="md"
              fullWidth
            >
              {t.invite.register}
            </Button>
            <Button
              component={Link}
              to={{ pathname: paths.login, search: inviteAuthSearch }}
              variant="default"
              size="md"
              fullWidth
            >
              {t.invite.haveAccount}
            </Button>
          </Stack>
        </InviteSummary>
      )}
    </AuthLayout>
  )
}

/** Шапка приглашения: в какую семью, кто пригласил, до какого числа. */
function InviteSummary({
  preview,
  timezone,
  children,
}: {
  preview: InvitePreview
  /** Пояс из профиля, у гостя — браузера. Пропсом, а не `useTimezone`: лишний наблюдатель
   * `/me` у гостя (там 401) перезапрашивал бы его при каждом монтировании. */
  timezone: string
  children: ReactNode
}) {
  const t = useT()
  const details = [
    preview.invitedBy ? t.invite.invitedBy(preview.invitedBy) : null,
    t.invite.until(dayOf(preview.expiresAt, timezone)),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <Stack gap="lg">
      <Stack gap="sm" align="center">
        <ThemeIcon size={icons.badgeSize} radius="xl" variant="light" aria-hidden>
          <IconUsersGroup size={icons.size.xl} stroke={icons.stroke} />
        </ThemeIcon>
        <Title order={1} size="lg" ta="center" className={authClasses.wrap}>
          {t.invite.title(preview.familyName)}
        </Title>
        <Text ta="center" className={authClasses.wrap}>
          {details}
        </Text>
        <Text size="sm" c="dimmed" ta="center">
          {t.invite.about}
        </Text>
      </Stack>
      {children}
    </Stack>
  )
}

type Outcome = 'invalid' | 'already' | 'notSole' | null

/**
 * Вошедший пользователь: «Вступить в семью». Ответы сервера (решение Q1):
 * - `already_member` — уже в этой семье, ведём на главную;
 * - `not_sole_member` — в его семье есть другие, сначала выйти («Семья»);
 * - `family_has_data` — окно с предложением скачать архив и подтверждением удаления;
 * - `invalid_token` — приглашение успели использовать или отозвать.
 */
function SignedInInvite({
  token,
  preview,
  me: current,
}: {
  token: string
  preview: InvitePreview
  me: Me
}) {
  const { user } = current
  const t = useT()
  const switchFamily = useSwitchFamily()
  const accept = useAcceptInvite()
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [error, setError] = useState<string | null>(null)
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [confirmOpened, setConfirmOpened] = useState(false)

  const join = async (confirmDataLoss: boolean) => {
    setError(null)
    setSheetError(null)
    try {
      const me = await accept.mutateAsync({
        data: confirmDataLoss ? { token, confirmDataLoss: true } : { token },
      })
      forgetLinkToken('invite')
      switchFamily(me, t.invite.joined(me.family.name))
    } catch (e) {
      const code = e instanceof ApiError ? e.code : null
      if (code === 'family_has_data') {
        setConfirmOpened(true)
        return
      }
      const next: Outcome = isInvalidToken(e)
        ? 'invalid'
        : code === 'already_member'
          ? 'already'
          : code === 'not_sole_member'
            ? 'notSole'
            : null
      if (next === 'invalid') forgetLinkToken('invite')
      if (next) {
        setConfirmOpened(false)
        setOutcome(next)
      } else if (confirmDataLoss) {
        setSheetError(apiErrorText(e, t))
      } else {
        setError(apiErrorText(e, t))
      }
    }
  }

  if (outcome === 'invalid') return <InvalidInviteContent signedIn />
  if (outcome === 'already') {
    return (
      <EmptyState
        icon={IconCircleCheck}
        titleOrder={1}
        title={t.invite.alreadyMemberTitle}
        description={t.invite.alreadyMemberText}
        action={
          <Button component={Link} to={paths.home} replace variant="light" size="md">
            {t.invite.toHome}
          </Button>
        }
      />
    )
  }
  if (outcome === 'notSole') {
    return (
      <EmptyState
        icon={IconUsers}
        titleOrder={1}
        title={t.invite.notSoleMemberTitle}
        description={t.invite.notSoleMemberText}
        action={
          <Button component={Link} to={paths.settingsFamily} variant="light" size="md">
            {t.invite.toFamily}
          </Button>
        }
      />
    )
  }

  return (
    <InviteSummary preview={preview} timezone={timezoneOf(current)}>
      <Stack gap="md">
        <Text size="sm" ta="center" className={authClasses.wrap}>
          {t.invite.signedInAs(user.name, user.email)}
        </Text>
        {error && <ErrorAlert text={error} />}
        <BusyButton size="md" fullWidth onClick={() => join(false)}>
          {t.invite.accept}
        </BusyButton>
      </Stack>
      <ResponsiveSheet
        opened={confirmOpened}
        onClose={() => setConfirmOpened(false)}
        title={t.invite.dataTitle}
        desktopSize="sm"
      >
        <ConfirmDataLoss error={sheetError} onConfirm={() => join(true)} />
      </ResponsiveSheet>
    </InviteSummary>
  )
}

/**
 * Окно `family_has_data`: данные нынешней семьи будут удалены (решение Q1) — сначала
 * предлагаем скачать архив, потом явное «Удалить мои данные и вступить».
 */
function ConfirmDataLoss({
  error,
  onConfirm,
}: {
  error: string | null
  onConfirm: () => Promise<void>
}) {
  const t = useT()
  const { download, loading } = useDownload()
  return (
    <Stack gap="md">
      <Text>{t.invite.dataText}</Text>
      <Stack gap="xs" align="flex-start">
        <Text size="sm" c="dimmed">
          {t.invite.dataExport}
        </Text>
        {/* Индикатор — свой, не `loading` Mantine: тот выключал бы кнопку и терял фокус. */}
        <Button
          variant="default"
          size="md"
          leftSection={<DownloadButtonIcon icon={IconDownload} loading={loading} />}
          aria-busy={loading || undefined}
          onClick={() => download({ url: getExportAllUrl(), fallbackName: 'export.zip' })}
        >
          {t.invite.download}
        </Button>
      </Stack>
      {error && <ErrorAlert text={error} />}
      <BusyButton size="md" fullWidth color="red.9" onClick={onConfirm}>
        {t.invite.confirm}
      </BusyButton>
    </Stack>
  )
}

function ErrorAlert({ text }: { text: string }) {
  return (
    <Alert
      color="red"
      variant="light"
      role="alert"
      icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
    >
      {text}
    </Alert>
  )
}

function InvalidInvite({ signedIn }: { signedIn: boolean }) {
  return (
    <AuthLayout>
      <InvalidInviteContent signedIn={signedIn} />
    </AuthLayout>
  )
}

function InvalidInviteContent({ signedIn }: { signedIn: boolean }) {
  const t = useT()
  return (
    <EmptyState
      icon={IconLinkOff}
      titleOrder={1}
      title={t.invite.invalidTitle}
      description={t.invite.invalidDescription}
      action={
        signedIn ? (
          <Button component={Link} to={paths.home} replace variant="light" size="md">
            {t.invite.toHome}
          </Button>
        ) : (
          <Button component={Link} to={paths.login} replace variant="light" size="md">
            {t.auth.verify.toLogin}
          </Button>
        )
      }
    />
  )
}
