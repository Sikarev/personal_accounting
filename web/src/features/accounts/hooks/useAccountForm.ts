import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { minorUnitsOf } from '@/entities/account/model/accounts'
import { accountMutationOptions, upsertAccount } from '@/entities/account/model/accountsCache'
import { useCreateAccount, useUpdateAccount, type Account, type Currency } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { submitErrorState } from '@/shared/lib/submitErrorState'
import { useFormState } from '@/shared/lib/useFormState'
import {
  ACCOUNT_FORM_FIELDS,
  accountFormValues,
  validateAccountForm,
  type AccountFormValues,
} from '../model/accountForm'

/** Значения, проверка и отправка формы счёта: создание (`account: null`) или правка. */
export function useAccountForm({
  account,
  currencies,
  onDone,
}: {
  account: Account | null
  currencies: readonly Currency[]
  onDone: () => void
}) {
  const t = useT()
  const qc = useQueryClient()
  const form = useFormState<AccountFormValues>(accountFormValues(account, currencies))
  const [formError, setFormError] = useState<{ text: string; retryable: boolean } | null>(null)
  const mutation = accountMutationOptions(qc)
  const create = useCreateAccount(mutation)
  const update = useUpdateAccount(mutation)
  const v = form.values
  const minorUnits = minorUnitsOf(v.currency, currencies)

  const onError = (error: unknown) => {
    const state = submitErrorState(error, t, ACCOUNT_FORM_FIELDS, {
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
    const { errors, initialBalance } = validateAccountForm(v, minorUnits, t)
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

  return { form, formError, submit, pending: create.isPending || update.isPending }
}
