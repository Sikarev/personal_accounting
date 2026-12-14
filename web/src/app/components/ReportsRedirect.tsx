import { Navigate, useLocation } from 'react-router'

import { paths } from '@/shared/navigation/paths'

/** `/reports` — на первую вкладку; фильтры из адреса сохраняются. */
export function ReportsRedirect() {
  const { search } = useLocation()
  return <Navigate to={{ pathname: paths.reportsCategories, search }} replace />
}
