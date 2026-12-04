import type { QueryClient } from '@tanstack/react-query'

import { ApiError, apiErrorText, getGetMeQueryKey } from '../../../shared/api'
import type { Messages } from '../../../shared/i18n'

/** Где случилась ошибка: от этого зависит текст у общих кодов (404, `last_owner`). */
export type FamilyErrorContext = 'member' | 'leave' | 'invite'

/**
 * Текст ошибки действий «Семьи». Коды семьи (`last_owner`, `not_owner`, …) — общими текстами
 * из `apiErrorText`; уточняется только то, что в этом месте значит другое:
 * - 404 при действии с участником — его уже нет в семье (исключил другой владелец);
 * - `last_owner` при выходе — «назначьте другого владельца», а не про понижение роли.
 */
export function familyErrorText(error: unknown, t: Messages, context: FamilyErrorContext): string {
  if (error instanceof ApiError) {
    if (context === 'member' && error.status === 404) return t.family.members.gone
    if (context === 'leave' && error.code === 'last_owner') return t.family.leave.soleOwner
  }
  return apiErrorText(error, t)
}

/** 404: объекта (участника, семьи) уже нет. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/**
 * 403 `not_owner`: пользователя понизил другой владелец, а `/me` в кэше ещё со старой ролью.
 * Перечитываем `/me` — меню участников и «Приглашения» пропадут, и следующее действие
 * не получит снова 403.
 */
export function refreshRoleIfNotOwner(error: unknown, queryClient: QueryClient): void {
  if (error instanceof ApiError && error.code === 'not_owner') {
    void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() })
  }
}
