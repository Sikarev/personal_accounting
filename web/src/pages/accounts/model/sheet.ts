import type { Account } from '@/shared/api'
import type { Messages } from '@/shared/i18n'

/** Что показано в окне экрана «Счета». Счёт — по id: сам он берётся из кэша, всегда свежий. */
export type Sheet =
  { kind: 'create' } | { kind: 'edit'; id: string } | { kind: 'adjust'; id: string }

/** Запустить действие, после которого строки счёта на прежнем месте не будет. */
export type ActFromSheet = (account: Account, run: (account: Account) => unknown) => void

export function sheetTitle(sheet: Sheet | null, t: Messages) {
  if (!sheet) return ''
  if (sheet.kind === 'create') return t.accounts.form.createTitle
  if (sheet.kind === 'adjust') return t.accounts.adjust.title
  return t.accounts.form.editTitle
}
