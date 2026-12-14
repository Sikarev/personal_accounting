import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router'

import { getGetMeQueryKey, type Me } from '@/shared/api'
import { resetVerifyBannerDismissal } from '../model/verifyBannerDismissal'

/**
 * Завершить вход: вход, регистрация и сброс пароля возвращают `Me` и ставят cookie.
 * Кэш прежней сессии сбрасывается (там могли остаться данные другого пользователя
 * или ошибка 401), `/me` кладётся в кэш сразу — главная откроется без лишнего запроса.
 */
export function useCompleteSignIn() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useCallback(
    (me: Me, to: string) => {
      resetVerifyBannerDismissal()
      // removeQueries, а не clear: clear стёр бы и кэш изменений, а мы внутри onSuccess
      // мутации входа.
      queryClient.removeQueries()
      queryClient.setQueryData(getGetMeQueryKey(), me)
      navigate(to, { replace: true })
    },
    [queryClient, navigate],
  )
}
