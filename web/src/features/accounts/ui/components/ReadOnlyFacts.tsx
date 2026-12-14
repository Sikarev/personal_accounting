import { Stack, Text } from '@mantine/core'

import type { Account } from '@/shared/api'
import { useT } from '@/shared/i18n'
import classes from './ReadOnlyFacts.module.css'

/** Валюта и видимость существующего счёта: только для чтения. */
export function ReadOnlyFacts({ account }: { account: Account }) {
  const t = useT()
  const visibility =
    account.visibility === 'shared'
      ? `${t.accounts.form.visibilityShared} · ${t.accounts.form.visibilitySharedHint.toLowerCase()}`
      : `${t.accounts.form.visibilityPrivate} · ${t.accounts.form.visibilityPrivateHint.toLowerCase()}`
  return (
    <Stack gap="xs">
      <dl className={classes.facts}>
        <Text component="dt" size="sm" c="dimmed">
          {t.accounts.form.currency}
        </Text>
        <Text component="dd">{account.currency}</Text>
        <Text component="dt" size="sm" c="dimmed">
          {t.accounts.form.visibility}
        </Text>
        <Text component="dd">{visibility}</Text>
      </dl>
      <Text size="xs" c="dimmed">
        {t.accounts.form.readOnlyHint}
      </Text>
    </Stack>
  )
}
