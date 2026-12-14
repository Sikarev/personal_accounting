import { useState } from 'react'

import { useSwitchFamily } from '@/features/family/hooks/useSwitchFamily'
import { ApiError, apiErrorText, useAcceptInvite } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { forgetLinkToken } from '@/shared/lib/linkToken'
import { joinOutcome, type JoinOutcome } from '../model/joinOutcome'

/**
 * Вступление в семью по приглашению. Ответы сервера (решение Q1):
 * - `already_member` — уже в этой семье, ведём на главную;
 * - `not_sole_member` — в его семье есть другие, сначала выйти («Семья»);
 * - `family_has_data` — окно с предложением скачать архив и подтверждением удаления;
 * - `invalid_token` — приглашение успели использовать или отозвать.
 */
export function useJoinFamily(token: string) {
  const t = useT()
  const switchFamily = useSwitchFamily()
  const accept = useAcceptInvite()
  const [outcome, setOutcome] = useState<JoinOutcome | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirmOpened, setConfirmOpened] = useState(false)

  const join = async (confirmDataLoss: boolean) => {
    setError(null)
    setConfirmError(null)
    try {
      const me = await accept.mutateAsync({
        data: confirmDataLoss ? { token, confirmDataLoss: true } : { token },
      })
      forgetLinkToken('invite')
      switchFamily(me, t.invite.joined(me.family.name))
    } catch (e) {
      if (e instanceof ApiError && e.code === 'family_has_data') {
        setConfirmOpened(true)
        return
      }
      const next = joinOutcome(e)
      if (next === 'invalid') forgetLinkToken('invite')
      if (next) {
        setConfirmOpened(false)
        setOutcome(next)
      } else if (confirmDataLoss) {
        setConfirmError(apiErrorText(e, t))
      } else {
        setError(apiErrorText(e, t))
      }
    }
  }

  return {
    join: () => join(false),
    /** Повтор после `family_has_data`: пользователь согласен потерять данные. */
    joinWithDataLoss: () => join(true),
    outcome,
    error,
    /** Окно подтверждения потери данных и ошибка в нём. */
    confirmOpened,
    confirmError,
    closeConfirm: () => setConfirmOpened(false),
  }
}
