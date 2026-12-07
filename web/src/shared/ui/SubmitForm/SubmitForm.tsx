import { Alert, Button, Stack, type MantineColor } from '@mantine/core'
import { IconAlertCircle } from '@tabler/icons-react'
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'

import { useT } from '../../i18n'
import { icons } from '../../../theme'
import classes from './SubmitForm.module.css'
import { useOfflineSubmit } from './useOfflineSubmit'

/**
 * Каркас формы с отправкой (вход, регистрация, восстановление пароля, формы счёта):
 * сообщение об ошибке над формой (с «Повторить» при ошибке сети), фокус на первом поле
 * с ошибкой, кнопка отправки во всю ширину. Без сети форма не отправляется: кнопка
 * неактивна, под ней пояснение (`useOfflineSubmit`).
 *
 * Форма с `noValidate`: проверку и тексты ошибок даём сами (из словаря), а не
 * всплывающие подсказки браузера на его языке.
 */
export type SubmitFormProps = {
  onSubmit: () => void
  /**
   * Счётчик показов ошибок (`useFormState().errorsShown`): при его смене фокус переходит
   * на первое поле с ошибкой — и пользователь клавиатуры, и экранный диктор сразу попадают
   * туда, что нужно исправить.
   */
  errorsShown: number
  /** Сообщение над формой (неверный пароль, лимит, нет связи); может содержать ссылку. */
  error: ReactNode
  /** Показать у сообщения кнопку «Повторить» (ошибка сети). */
  retryable?: boolean
  submitLabel: string
  /** Идёт отправка: повторная отправка (второй Enter) игнорируется. */
  pending: boolean
  /**
   * Показывать индикатор на кнопке. По умолчанию — всё время `pending`; форма быстрого
   * ввода передаёт `useDelayedLoading(pending)`, чтобы быстрый ответ не мигал (ux.md, §4).
   */
  loading?: boolean
  /**
   * Кнопка закреплена внизу прокручиваемого окна (sticky), содержимое прокручивается над ней:
   * быстрый ввод на телефоне — «Сохранить» видна, даже когда чипы и комментарий ниже экрана.
   */
  stickySubmit?: boolean
  /**
   * Цвет кнопки отправки. По умолчанию основной; `red.9` — необратимое действие
   * («Удалить аккаунт навсегда»): белый на red.9 — 5,5:1 в обеих темах.
   */
  submitColor?: MantineColor
  children: ReactNode
}

export function SubmitForm({
  onSubmit,
  errorsShown,
  error,
  retryable,
  submitLabel,
  pending,
  loading = pending,
  stickySubmit = false,
  submitColor,
  children,
}: SubmitFormProps) {
  const t = useT()
  const formRef = useRef<HTMLFormElement>(null)
  const offline = useOfflineSubmit()

  useEffect(() => {
    if (errorsShown === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errorsShown])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending || offline.blocked()) return
    onSubmit()
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        {error && (
          <Alert
            color="red"
            variant="light"
            role="alert"
            icon={<IconAlertCircle size={icons.size.md} stroke={icons.stroke} />}
          >
            <Stack gap="sm" align="flex-start">
              {error}
              {retryable && (
                <Button
                  variant="default"
                  size="md"
                  onClick={() => formRef.current?.requestSubmit()}
                  {...offline.buttonProps}
                >
                  {t.errors.retry}
                </Button>
              )}
            </Stack>
          </Alert>
        )}
        {children}
        <div className={stickySubmit ? classes.sticky : undefined}>
          <Button
            type="submit"
            size="md"
            fullWidth
            loading={loading}
            color={submitColor}
            {...offline.buttonProps}
          >
            {submitLabel}
          </Button>
          {offline.note && <div className={classes.note}>{offline.note}</div>}
        </div>
      </Stack>
    </form>
  )
}
