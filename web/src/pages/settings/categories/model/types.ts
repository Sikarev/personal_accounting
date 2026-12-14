export type CategoryAction = 'rename' | 'addSub' | 'up' | 'down' | 'move' | 'archive' | 'merge'

export type CategoryMove = {
  id: string
  parentId: string | null
  /** Позиция среди видимых (активных) соседей у нового родителя. */
  visibleIndex: number
}
