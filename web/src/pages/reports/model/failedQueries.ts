export type FailingQuery = {
  data?: unknown
  isPlaceholderData: boolean
  isError: boolean
  errorUpdateCount: number
  error: unknown
  isFetching: boolean
  refetch: () => Promise<unknown>
}

/**
 * Запросы, из-за которых показывать нечего. Ошибка — только когда данных нет: при фоновой
 * ошибке остаются прежние данные. Отчёт с новыми фильтрами не загрузился — прежний
 * (placeholder) на экране не оставляем: он выдавал бы себя за отчёт по новым фильтрам.
 * Счётчик ошибок держит блок ошибки на месте во время «Повторить» (как на главной).
 */
export function failedQueries(queries: readonly FailingQuery[]): FailingQuery[] {
  return queries.filter(
    (q) => (!q.data || q.isPlaceholderData) && (q.isError || q.errorUpdateCount > 0),
  )
}
