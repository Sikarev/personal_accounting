import { Button, Checkbox, Chip, NativeSelect, Radio, Stack, Text, TextInput } from '@mantine/core'
import { IconChevronDown } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState, type ReactNode } from 'react'

import { minorUnitsOf } from '@/entities/account/model/accounts'
import { accountMutationOptions, upsertAccount } from '@/entities/account/model/accountsCache'
import { AccountColorPicker } from '@/entities/account/ui'
import {
  AccountType,
  useCreateAccount,
  useUpdateAccount,
  type Account,
  type AccountVisibility,
  type Currency,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState } from '@/shared/lib/useFormState'
import { SubmitForm } from '@/shared/ui'
import { icons } from '@/theme'
import { NAME_MAX_LENGTH, FIELDS, type Values, initialValues, validate } from '../model/accountForm'
import { ReadOnlyFacts } from './components/ReadOnlyFacts'
import classes from './AccountForm.module.css'

/** Быстрый вариант нового счёта: чип, который заполняет название и тип. */
export type AccountPreset = {
  label: string
  name: string
  type: AccountType
}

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
  const presetsLabelId = useId()
  const moreId = useId()
  const [moreOpened, setMoreOpened] = useState(false)
  const qc = useQueryClient()
  const form = useFormState<Values>(initialValues(account, currencies))
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  const mutation = accountMutationOptions(qc)
  const create = useCreateAccount(mutation)
  const update = useUpdateAccount(mutation)
  const v = form.values
  const minorUnits = minorUnitsOf(v.currency, currencies)

  const onError = (error: unknown) => {
    const state = submitErrorState(error, t, FIELDS, {
      name: { required: t.accounts.form.nameRequired, too_short: t.accounts.form.nameRequired },
      initialBalance: { too_large: t.moneyInput.tooLarge, too_small: t.moneyInput.tooLarge },
    })
    form.showErrors(state.fieldErrors)
    setFormError(state.formError ? { text: state.formError, retryable: state.retryable } : null)
  }

  const onSuccess = (saved: Account) => {
    upsertAccount(qc, saved)
    onDone()
  }

  const submit = () => {
    const { errors, initialBalance } = validate(v, minorUnits, t)
    form.showErrors(errors)
    setFormError(null)
    if (Object.keys(errors).length > 0) return

    const common = {
      name: v.name.trim(),
      type: v.type,
      initialBalance,
      includeInTotal: v.includeInTotal,
      color: v.color,
    }
    if (account) {
      update.mutate({ accountId: account.id, data: common }, { onSuccess, onError })
    } else {
      create.mutate(
        { data: { ...common, currency: v.currency, visibility: v.visibility } },
        { onSuccess, onError },
      )
    }
  }

  const typeOptions = Object.values(AccountType).map((type) => ({
    value: type,
    label: t.accounts.types[type],
  }))
  // Чип выбран, пока название и тип совпадают с вариантом; правка названия снимает выбор.
  const presetIndex = presets?.findIndex((p) => p.name === v.name.trim() && p.type === v.type) ?? -1
  const applyPreset = (index: string) => {
    const preset = presets?.[Number(index)]
    if (!preset) return
    form.setValue('name', preset.name)
    form.setValue('type', preset.type)
  }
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
        <Radio.Group
          size="md"
          label={t.accounts.form.visibility}
          value={v.visibility}
          onChange={(value) => form.setValue('visibility', value as AccountVisibility)}
          error={form.errors.visibility}
        >
          <Stack gap="sm" mt="xs">
            <Radio
              value="shared"
              label={t.accounts.form.visibilityShared}
              description={t.accounts.form.visibilitySharedHint}
              // Radio.Group не помечает радиокнопки при ошибке, а SubmitForm ставит фокус на первое
              // поле с aria-invalid — помечаем сами, чтобы фокус попал к ошибке.
              aria-invalid={form.errors.visibility ? true : undefined}
            />
            <Radio
              value="private"
              label={t.accounts.form.visibilityPrivate}
              description={t.accounts.form.visibilityPrivateHint}
              aria-invalid={form.errors.visibility ? true : undefined}
            />
          </Stack>
        </Radio.Group>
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
        pending={create.isPending || update.isPending}
      >
        {!account && presets && presets.length > 0 && (
          <div role="group" aria-labelledby={presetsLabelId}>
            <Text id={presetsLabelId} size="sm" fw={500} mb="xs">
              {t.accounts.form.presetsLabel}
            </Text>
            <Chip.Group
              value={presetIndex >= 0 ? String(presetIndex) : null}
              onChange={applyPreset}
            >
              <div className={classes.chips}>
                {presets.map((preset, index) => (
                  <Chip
                    key={preset.label}
                    value={String(index)}
                    size="md"
                    classNames={{ root: classes.chipRoot, label: classes.chipLabel }}
                  >
                    {preset.label}
                  </Chip>
                ))}
              </div>
            </Chip.Group>
          </div>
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
