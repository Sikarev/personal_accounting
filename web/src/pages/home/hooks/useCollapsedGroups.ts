import { useCallback, useState } from 'react'

import { type AccountGroupKey, type CollapsedGroups, read, write } from '../model/collapsedGroups'

/** Какие группы свёрнуты и переключатель; состояние читается из хранилища один раз. */
export function useCollapsedGroups(): [CollapsedGroups, (group: AccountGroupKey) => void] {
  const [collapsed, setCollapsed] = useState(read)
  const toggle = useCallback((group: AccountGroupKey) => {
    setCollapsed((prev) => {
      const next = { ...prev, [group]: !prev[group] }
      write(next)
      return next
    })
  }, [])
  return [collapsed, toggle]
}
