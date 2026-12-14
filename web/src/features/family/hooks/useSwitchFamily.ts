import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router'

import { getGetMeQueryKey, type Me } from '@/shared/api'
import { paths } from '@/shared/navigation/paths'

/**
 * Пользователь оказался в другой семье (вышел из семьи, принял приглашение): счета,
 * операции, категории и участники — всё другое. Кэш прежней семьи сбрасывается целиком,
 * новый `/me` кладётся сразу (главная откроется без лишнего запроса), переход на главную
 * с заменой записи истории: «Назад» не вернёт на экран прежней семьи или на ссылку
 * с одноразовым токеном.
 */
export function useSwitchFamily() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useCallback(
    (me: Me, message: string) => {
      // removeQueries, а не clear: clear стёр бы и кэш изменений, а мы внутри onSuccess
      // мутации (как в useCompleteSignIn).
      queryClient.removeQueries()
      queryClient.setQueryData(getGetMeQueryKey(), me)
      void navigate(paths.home, { replace: true })
      notifications.show({ message })
    },
    [queryClient, navigate],
  )
}
