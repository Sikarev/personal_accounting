import { Radio, Stack } from '@mantine/core'
import type { ReactNode } from 'react'

import type { AccountVisibility } from '@/shared/api'
import { useT } from '@/shared/i18n'

/** Видимость нового счёта: общий или личный (после создания не меняется). */
export function VisibilityField({
  value,
  onChange,
  error,
}: {
  value: AccountVisibility
  onChange: (value: AccountVisibility) => void
  error?: ReactNode
}) {
  const t = useT()
  return (
    <Radio.Group
      size="md"
      label={t.accounts.form.visibility}
      value={value}
      onChange={(next) => onChange(next as AccountVisibility)}
      error={error}
    >
      <Stack gap="sm" mt="xs">
        <Radio
          value="shared"
          label={t.accounts.form.visibilityShared}
          description={t.accounts.form.visibilitySharedHint}
          // Radio.Group не помечает радиокнопки при ошибке, а SubmitForm ставит фокус на первое
          // поле с aria-invalid — помечаем сами, чтобы фокус попал к ошибке.
          aria-invalid={error ? true : undefined}
        />
        <Radio
          value="private"
          label={t.accounts.form.visibilityPrivate}
          description={t.accounts.form.visibilityPrivateHint}
          aria-invalid={error ? true : undefined}
        />
      </Stack>
    </Radio.Group>
  )
}
