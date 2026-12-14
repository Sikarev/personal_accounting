import {
  activeTree,
  applyUnarchive,
  archivedEntries,
  toMoveIndex,
} from '@/entities/category/model/categoryTree'
import type { Category, CategoryKind } from '@/shared/api'
import type { CategoryDialog } from '../model/dialog'
import {
  archiveToggleSelector,
  neighbourSelectors,
  restoreSelector,
  rowMenuSelector,
  withChildren,
} from '../model/focusTargets'
import { flattenTree } from '../model/treeProjection'
import type { CategoryAction } from '../model/types'
import type { useCategoryActions } from './useCategoryActions'

/**
 * Действия из меню строки и «Вернуть» из архива: выполнить или открыть окно и перевести
 * фокус с исчезающей строки.
 */
export function useCategoryRowActions({
  categories,
  kind,
  actions,
  openDialog,
  focusFirst,
}: {
  categories: readonly Category[]
  /** Показанный вид: в его архиве ищется строка для фокуса после «Вернуть». */
  kind: CategoryKind
  actions: ReturnType<typeof useCategoryActions>
  openDialog: (dialog: CategoryDialog) => void
  focusFirst: (selectors: string[]) => void
}) {
  const handleAction = (action: CategoryAction, category: Category) => {
    switch (action) {
      case 'rename':
        return openDialog({ type: 'rename', category })
      case 'addSub':
        return openDialog({ type: 'create', kind: category.kind, parent: category })
      case 'move':
        return openDialog({ type: 'move', category })
      case 'merge':
        return openDialog({ type: 'merge', category })
      case 'archive':
        focusFirst(
          neighbourSelectors(
            categories,
            category.kind,
            category.id,
            withChildren(categories, category.id),
          ),
        )
        return actions.archive(category)
      case 'up':
      case 'down': {
        // Порядок без перетаскивания (WCAG 2.5.7): на одно место среди видимых соседей.
        const siblings = flattenTree(activeTree(categories, category.kind)).filter(
          (i) => i.parentId === category.parentId,
        )
        const at = siblings.findIndex((i) => i.id === category.id)
        const visibleIndex = action === 'up' ? at - 1 : at + 1
        actions.move(
          category.id,
          category.parentId,
          toMoveIndex(categories, category.id, category.parentId, visibleIndex),
        )
        // Строка переехала — фокус остаётся на её кнопке меню.
        return focusFirst([rowMenuSelector(category.id)])
      }
    }
  }

  const restore = (id: string) => {
    // Фокус — на соседнюю «Вернуть» (вернувшиеся строки уходят из архива), иначе на
    // заголовок архива, иначе на меню вернувшейся категории.
    const entries = archivedEntries(categories, kind).map((e) => e.category.id)
    const restored = new Set(
      applyUnarchive(categories, id)
        .filter((c) => c.archivedAt === null)
        .map((c) => c.id),
    )
    const at = entries.indexOf(id)
    const next = entries.slice(at + 1).find((e) => !restored.has(e))
    const prev = entries
      .slice(0, Math.max(at, 0))
      .reverse()
      .find((e) => !restored.has(e))
    focusFirst([
      ...[next, prev].flatMap((e) => (e ? [restoreSelector(e)] : [])),
      ...(entries.some((e) => !restored.has(e)) ? [archiveToggleSelector] : []),
      rowMenuSelector(id),
    ])
    actions.unarchive(id)
  }

  return { handleAction, restore }
}
