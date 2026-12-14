import { activeTree, childrenOf, toMoveIndex } from '@/entities/category/model/categoryTree'
import type { Category } from '@/shared/api'
import { useT } from '@/shared/i18n'
import type { useCategoryActions } from '../../hooks/useCategoryActions'
import type { CategoryDialog } from '../../model/dialog'
import { neighbourSelectors, withChildren } from '../../model/focusTargets'
import { CategoryNameForm } from './CategoryNameForm'
import { MergeCategoryForm } from './MergeCategoryForm'
import { MoveCategoryForm } from './MoveCategoryForm'

/** Содержимое окна: создание, переименование, «Переместить в…» или слияние. */
export function CategoryDialogContent({
  dialog,
  categories,
  actions,
  onClose,
  onCloseAndFocus,
}: {
  dialog: CategoryDialog
  categories: readonly Category[]
  actions: ReturnType<typeof useCategoryActions>
  onClose: () => void
  /** Закрыть окно и перевести фокус: строки, открывшей окно, больше нет. */
  onCloseAndFocus: (selectors: string[]) => void
}) {
  const t = useT()
  switch (dialog.type) {
    case 'create':
      return (
        <CategoryNameForm
          submitLabel={
            dialog.parent ? t.categories.form.createSubSubmit : t.categories.form.createSubmit
          }
          onSubmit={async (name) => {
            await actions.create(dialog.kind, dialog.parent?.id ?? null, name)
            onClose()
          }}
        />
      )
    case 'rename':
      return (
        <CategoryNameForm
          initialName={dialog.category.name}
          submitLabel={t.categories.form.renameSubmit}
          onSubmit={async (name) => {
            await actions.rename(dialog.category.id, name)
            onClose()
          }}
        />
      )
    case 'move':
      return (
        <MoveCategoryForm
          category={dialog.category}
          nodes={activeTree(categories, dialog.category.kind)}
          // Считаются и архивные подкатегории: с ними сервер тоже не даст вложить.
          hasChildren={childrenOf(categories, dialog.category.id).length > 0}
          onSubmit={(parentId) => {
            onClose()
            // В конец нового родителя: индекс больше числа соседей — «в конец» (api.md).
            const index = toMoveIndex(categories, dialog.category.id, parentId, Infinity)
            actions.move(dialog.category.id, parentId, index)
          }}
        />
      )
    case 'merge':
      return (
        <MergeCategoryForm
          category={dialog.category}
          categories={categories}
          onSubmit={async (targetId) => {
            const { category } = dialog
            const focusTo = neighbourSelectors(
              categories,
              category.kind,
              category.id,
              withChildren(categories, category.id),
            )
            await actions.merge(category, targetId)
            // Окно вернуло бы фокус на удалённую строку — ведём его к соседней.
            onCloseAndFocus(focusTo)
          }}
        />
      )
  }
}
