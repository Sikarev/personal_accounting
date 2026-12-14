import type { Category, CategoryKind } from '@/shared/api'
import { useT } from '@/shared/i18n'

export type Dialog =
  | { type: 'create'; kind: CategoryKind; parent: Category | null }
  | { type: 'rename'; category: Category }
  | { type: 'move'; category: Category }
  | { type: 'merge'; category: Category }

export function dialogTitle(dialog: Dialog, t: ReturnType<typeof useT>): string {
  switch (dialog.type) {
    case 'create':
      return dialog.parent
        ? t.categories.form.createSubTitle(dialog.parent.name)
        : t.categories.form.createTitle
    case 'rename':
      return t.categories.form.renameTitle
    case 'move':
      return t.categories.move.title(dialog.category.name)
    case 'merge':
      return t.categories.merge.title(dialog.category.name)
  }
}
