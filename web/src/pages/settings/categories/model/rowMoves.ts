import type { CategoryNode } from '@/entities/category/model/categoryTree'
import type { Category } from '@/shared/api'
import type { FlatItem } from './treeProjection'

/** Какие перемещения без перетаскивания доступны строке — для пунктов меню. */
export type RowMoves = { up: boolean; down: boolean; moveTo: boolean }

export function availableMoves(
  flat: readonly FlatItem[],
  nodes: readonly CategoryNode[],
  item: FlatItem,
): RowMoves {
  const siblings = flat.filter((i) => i.parentId === item.parentId && i.depth === item.depth)
  const at = siblings.indexOf(item)
  // «Переместить в…» — только если есть куда: подкатегорию — на верхний уровень или к другому
  // родителю; категорию верхнего уровня — внутрь другой (если у неё нет подкатегорий).
  const moveTo = item.depth === 1 || (!item.hasChildren && nodes.some((n) => n.id !== item.id))
  return { up: at > 0, down: at < siblings.length - 1, moveTo }
}

export function nodeById(nodes: readonly CategoryNode[], id: string): Category {
  for (const node of nodes) {
    if (node.id === id) return node
    const child = node.children.find((c) => c.id === id)
    if (child) return child
  }
  throw new Error(`category ${id} not in tree`)
}
