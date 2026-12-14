import { Button, Checkbox, NativeSelect, Stack, Text, TextInput } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { useId, useState, type ReactNode } from 'react'

import { AccountColorPicker } from '@/entities/account/ui'
import { AccountType, type Account, type Currency } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { SubmitForm } from '@/shared/ui'
import { icons } from '@/theme'
import { useAccountForm } from '../hooks/useAccountForm'
import { NAME_MAX_LENGTH, type AccountPreset } from '../model/accountForm'
import { AccountPresetChips } from './components/AccountPresetChips'
import { ReadOnlyFacts } from './components/ReadOnlyFacts'
import { VisibilityField } from './components/VisibilityField'
import classes from './AccountForm.module.css'

export type AccountFormProps = {
  /** Редактируемый счёт; `null` — создание нового. */
  account: Account | null
  /** Активные валюты (`GET /currencies`). */
  currencies: readonly Currency[]
  /** Счёт сохранён — закрыть окно. */
  onDone: () => void
  /** Дополнительные действия под формой (корректировка, архив, удаление). */
  footer?: ReactNode
  /** Только для нового счёта: чипы над названием, заполняют название и тип. */
  presets?: readonly AccountPreset[]
  /**
   * Компактная форма нового счёта (онбординг): видимость, «учитывать в балансе» и цвет
   * свёрнуты под «Ещё настройки» — у них хорошие значения по умолчанию, а в семье
   * из одного человека видимость пока ничего не меняет.
   */
  compact?: boolean
}

/**
 * Создание и редактирование счёта. Валюту и видимость после создания поменять нельзя
 * (API их не меняет) — при редактировании они показаны текстом.
 * Ошибка сети не стирает введённое: сообщение над формой с кнопкой «Повторить».
 */
export function AccountForm({
  account,
  currencies,
  onDone,
  footer,
  presets,
  compact,
}: AccountFormProps) {
  const t = useT()
  const moreId = useId()
  const [moreOpened, setMoreOpened] = useState(false)
  const { form, formError, submit, pending } = useAccountForm({ account, currencies, onDone })
  const v = form.values

  const typeOptions = Object.values(AccountType).map((type) => ({
    value: type,
    label: t.accounts.types[type],
  }))
  // Ошибка сервера у свёрнутого поля — раскрываем, иначе фокус на ошибку некуда поставить.
  // Пока ошибка есть, переключатель скрыт: свернуть блок с ошибкой всё равно нельзя.
  const moreForced = Boolean(form.errors.visibility)
  const showMore = !compact || moreOpened || moreForced

  // Пока справочник валют грузится (или не загрузился), доступна выбранная — рубли.
  const currencyOptions = (
    currencies.length > 0 ? currencies : [{ code: v.currency, name: '' }]
  ).map((c) => ({ value: c.code, label: c.name ? `${c.code} — ${c.name}` : c.code }))

  const moreFields = (
    <>
      {account ? (
        <ReadOnlyFacts account={account} />
      ) : (
        <VisibilityField
          value={v.visibility}
          onChange={(visibility) => form.setValue('visibility', visibility)}
          error={form.errors.visibility}
        />
      )}
      <Checkbox
        size="md"
        label={t.accounts.form.includeInTotal}
        checked={v.includeInTotal}
        onChange={(e) => form.setValue('includeInTotal', e.currentTarget.checked)}
      />
      <AccountColorPicker value={v.color} onChange={(color) => form.setValue('color', color)} />
    </>
  )

  return (
    <Stack gap="lg">
      <SubmitForm
        onSubmit={submit}
        errorsShown={form.errorsShown}
        error={formError?.text ?? null}
        retryable={formError?.retryable}
        submitLabel={account ? t.accounts.form.submitEdit : t.accounts.form.submitCreate}
        pending={pending}
      >
        {!account && presets && presets.length > 0 && (
          <AccountPresetChips
            presets={presets}
            name={v.name}
            type={v.type}
            onSelect={(preset) => {
              form.setValue('name', preset.name)
              form.setValue('type', preset.type)
            }}
          />
        )}
        <TextInput
          size="md"
          label={t.accounts.form.name}
          maxLength={NAME_MAX_LENGTH}
          required
          withAsterisk={false}
          // Новый счёт — сразу печатать название; при правке клавиатуру не поднимаем.
          data-autofocus={account ? undefined : true}
          value={v.name}
          onChange={(e) => form.setValue('name', e.currentTarget.value)}
          error={form.errors.name}
        />
        <NativeSelect
          size="md"
          label={t.accounts.form.type}
          data={typeOptions}
          value={v.type}
          onChange={(e) => form.setValue('type', e.currentTarget.value as AccountType)}
          error={form.errors.type}
        />
        {!account && (
          <NativeSelect
            size="md"
            label={t.accounts.form.currency}
            data={currencyOptions}
            value={v.currency}
            onChange={(e) => form.setValue('currency', e.currentTarget.value)}
            error={form.errors.currency}
          />
        )}
        <TextInput
          size="md"
          label={t.accounts.form.initialBalance}
          description={t.accounts.form.initialBalanceHint}
          inputMode="decimal"
          autoComplete="off"
          value={v.initialBalance}
          onChange={(e) => form.setValue('initialBalance', e.currentTarget.value)}
          error={form.errors.initialBalance}
          rightSection={
            <Text size="sm" c="dimmed" aria-hidden>
              {v.currency}
            </Text>
          }
          rightSectionPointerEvents="none"
        />
        {compact && !moreForced && (
          <Button
            variant="subtle"
            size="md"
            className={classes.moreToggle}
            aria-expanded={showMore}
            aria-controls={moreId}
            rightSection={
              <IconChevronDown
                size={icons.size.md}
                stroke={icons.stroke}
                className={classes.chevron}
                data-open={showMore || undefined}
              />
            }
            onClick={() => setMoreOpened((o) => !o)}
          >
            {t.accounts.form.moreSettings}
          </Button>
        )}
        {compact
          ? showMore && (
              <Stack gap="md" id={moreId}>
                {moreFields}
              </Stack>
            )
          : moreFields}
      </SubmitForm>
      {footer}
    </Stack>
  )
}
