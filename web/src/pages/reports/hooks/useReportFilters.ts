import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'

import {
  applyPatch,
  parseReportFilters,
  reportFiltersToSearchParams,
  type ReportDefaultPreset,
  type ReportFilters,
  type ReportFiltersPatch,
} from '../model/reportFilters'

/**
 * Фильтры — в адресе страницы, как у ленты. Меняются с `replace`: фильтр — вид отчёта,
 * а не переход, и «Назад» уводит с экрана, а не перебирает периоды. Период вкладки
 * по умолчанию в адрес не пишется — у каждой вкладки он свой.
 */
export function useReportFilters(
  today: string,
  defaultPreset: ReportDefaultPreset,
): [ReportFilters, (patch: ReportFiltersPatch) => void] {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = useMemo(
    () => parseReportFilters(searchParams, today, defaultPreset),
    [searchParams, today, defaultPreset],
  )
  const setFilters = useCallback(
    (patch: ReportFiltersPatch) =>
      setSearchParams(
        (prev) =>
          reportFiltersToSearchParams(
            applyPatch(parseReportFilters(prev, today, defaultPreset), patch, today, defaultPreset),
            today,
            defaultPreset,
          ),
        { replace: true },
      ),
    [setSearchParams, today, defaultPreset],
  )
  return [filters, setFilters]
}
