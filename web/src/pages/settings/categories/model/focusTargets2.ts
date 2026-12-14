import { activeTree, childrenOf } from '@/entities/category/model/categoryTree'
import type { Category, CategoryKind } from '@/shared/api'
import { addCategorySelector, rowMenuSelector } from './focusTargets'
import { flattenTree } from './treeProjection'

/**
 * Куда перевести фокус, когда строки `removed` исчезают из дерева (архив, слияние): на меню
 * следующей строки, иначе предыдущей, иначе на «Добавить категорию» — а не в никуда (BODY).
 */
export function neighbourSelectors(
  categories: readonly Category[],
  kind: CategoryKind,
  id: string,
  removed: ReadonlySet<string>,
): string[] {
  const flat = flattenTree(activeTree(categories, kind))
  const at = flat.findIndex((i) => i.id === id)
  const next = flat.slice(at + 1).find((i) => !removed.has(i.id))
  const prev = flat
    .slice(0, Math.max(at, 0))
    .reverse()
    .find((i) => !removed.has(i.id))
  return [next, prev].flatMap((i) => (i ? [rowMenuSelector(i.id)] : [])).concat(addCategorySelector)
}

/** Строки, уходящие вместе с категорией: она и её подкатегории. */
export function withChildren(categories: readonly Category[], id: string): Set<string> {
  return new Set([id, ...childrenOf(categories, id).map((c) => c.id)])
}
