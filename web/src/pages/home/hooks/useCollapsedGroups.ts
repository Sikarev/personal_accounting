import { useCallback, useState } from 'react'

import {
  readCollapsedGroups,
  writeCollapsedGroups,
  type AccountGroupKey,
  type CollapsedGroups,
} from '../model/collapsedGroups'

/** Какие группы свёрнуты и переключатель; состояние читается из хранилища один раз. */
export function useCollapsedGroups(): [CollapsedGroups, (group: AccountGroupKey) => void] {
  const [collapsed, setCollapsed] = useState(readCollapsedGroups)
  const toggle = useCallback((group: AccountGroupKey) => {
    setCollapsed((prev) => {
      const next = { ...prev, [group]: !prev[group] }
      writeCollapsedGroups(next)
      return next
    })
  }, [])
  return [collapsed, toggle]
}
