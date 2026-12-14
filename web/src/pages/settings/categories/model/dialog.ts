import type { Category, CategoryKind } from '@/shared/api'
import type { Messages } from '@/shared/i18n'

/** Что показано в окне экрана «Категории». */
export type CategoryDialog =
  | { type: 'create'; kind: CategoryKind; parent: Category | null }
  | { type: 'rename'; category: Category }
  | { type: 'move'; category: Category }
  | { type: 'merge'; category: Category }

export function dialogTitle(dialog: CategoryDialog, t: Messages): string {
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
