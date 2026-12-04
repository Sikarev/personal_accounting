import { useCallback } from 'react'

import { formatDate, todayIn } from '../../shared/lib/date'
import { useTimezone } from '../auth/session'

/** День момента времени (`expiresAt` приглашения) в поясе `timezone`: «11 декабря». */
export function dayOf(instant: string, timezone: string): string {
  return formatDate(todayIn(timezone, new Date(instant)), todayIn(timezone))
}

/** `dayOf` в поясе пользователя из профиля — внутри приложения, где `/me` уже в кэше. */
export function useDayOf(): (instant: string) => string {
  const timezone = useTimezone()
  return useCallback((instant: string) => dayOf(instant, timezone), [timezone])
}
