import { Box, Button, Paper } from '@mantine/core'
import { IconAlertCircle, IconPlus } from '@tabler/icons-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  activeTree,
  applyUnarchive,
  archivedEntries,
  childrenOf,
  toMoveIndex,
} from '@/entities/category/model/categoryTree'
import { apiErrorText, useListCategories, type Category, type CategoryKind } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { paths } from '@/shared/navigation/paths'
import {
  EmptyState,
  PageHeader,
  PendingButton,
  ResponsiveSheet,
  SegmentedChoice,
} from '@/shared/ui'
import { icons } from '@/theme'
import { useCategoryActions } from '../hooks/useCategoryActions'
import { type Dialog, dialogTitle } from '../model/dialog'
import { archiveToggleSelector, restoreSelector, rowMenuSelector } from '../model/focusTargets'
import { neighbourSelectors, withChildren } from '../model/focusTargets2'
import { flattenTree } from '../model/treeProjection'
import type { CategoryAction } from '../model/types'
import { CategoryNameForm } from './components/CategoryNameForm'
import { CategoryTreeSkeleton } from './components/CategoryTreeSkeleton'
import { KindPanel } from './components/KindPanel'
import { MergeCategoryForm } from './components/MergeCategoryForm'
import { MoveCategoryForm } from './components/MoveCategoryForm'

const KINDS: CategoryKind[] = ['expense', 'income']

/** Вид категорий — в адресе (`?kind=income`): ссылка и «Назад» открывают ту же вкладку. */
function kindFromParams(params: URLSearchParams): CategoryKind {
  return params.get('kind') === 'income' ? 'income' : 'expense'
}

/**
 * «Настройки → Категории»: два дерева (расходы и доходы) — создание, переименование,
 * перетаскивание, «Переместить в…», архив с отменой, удаление слиянием.
 */
export function CategoriesPage() {
  const t = useT()
  const mobile = useMobileLayout()
  const [params, setParams] = useSearchParams()
  const kind = kindFromParams(params)

  const query = useListCategories()
  const showSkeleton = useDelayedLoading(query.isPending)
  const actions = useCategoryActions()

  // Данные окна живут дольше, чем `opened`: окно доигрывает анимацию закрытия с содержимым.
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [opened, setOpened] = useState(false)
  // Новый ключ на каждое открытие — форма начинается с чистого состояния.
  const [dialogKey, setDialogKey] = useState(0)
  // Действие в окне убрало строку, открывшую окно (слияние): фокус ставим сами после
  // закрытия — как на экране «Счета» (`returnFocus` + `onExitTransitionEnd`).
  const [returnFocus, setReturnFocus] = useState(true)
  const afterClose = useRef<(() => void) | null>(null)
  const open = (next: Dialog) => {
    setDialog(next)
    setReturnFocus(true)
    setDialogKey((k) => k + 1)
    setOpened(true)
  }
  const close = () => setOpened(false)

  const categories = useMemo(() => query.data?.items ?? [], [query.data])

  // Фокус после действий, убирающих или переставляющих строку: первый существующий элемент
  // из списка селекторов, после перерисовки (и после того, как меню Mantine закрылось).
  const [focusRequest, setFocusRequest] = useState<{ selectors: string[] } | null>(null)
  useEffect(() => {
    if (!focusRequest) return
    const frame = requestAnimationFrame(() => {
      for (const selector of focusRequest.selectors) {
        const el = document.querySelector<HTMLElement>(selector)
        if (el) return el.focus()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [focusRequest])
  const focusFirst = (selectors: string[]) => setFocusRequest({ selectors })
  const hasCategories = useMemo(() => activeTree(categories, kind).length > 0, [categories, kind])

  const handleAction = (action: CategoryAction, category: Category) => {
    switch (action) {
      case 'rename':
        return open({ type: 'rename', category })
      case 'addSub':
        return open({ type: 'create', kind: category.kind, parent: category })
      case 'move':
        return open({ type: 'move', category })
      case 'merge':
        return open({ type: 'merge', category })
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

  const addButton = (fullWidth: boolean) => (
    <Button
      size="md"
      variant={fullWidth ? 'light' : 'filled'}
      fullWidth={fullWidth}
      leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
      onClick={() => open({ type: 'create', kind, parent: null })}
      data-add-category
    >
      {t.categories.add}
    </Button>
  )

  return (
    <>
      <PageHeader
        title={t.categories.title}
        back={mobile ? { to: paths.settings, label: t.settings.back } : undefined}
        // В пустой вкладке главное действие — в пустом состоянии, второе такое же не нужно.
        actions={!mobile && hasCategories ? addButton(false) : undefined}
      />

      {/* Сегменты, как «Расходы / Доходы» в отчётах: у вкладок Mantine зона касания 24 px.
          replace: переключение не копит записи в истории — «Назад» уводит с экрана. */}
      <Box mb="md">
        <SegmentedChoice
          aria-label={t.categories.tabsLabel}
          value={kind}
          onChange={(value) =>
            setParams(value === 'income' ? { kind: 'income' } : {}, { replace: true })
          }
          options={KINDS.map((k) => ({ value: k, label: t.categories.kinds[k] }))}
        />
      </Box>

      {query.isPending ? (
        showSkeleton && <CategoryTreeSkeleton />
      ) : query.isError ? (
        <Paper withBorder radius="lg">
          <EmptyState
            icon={IconAlertCircle}
            title={t.categories.errorTitle}
            description={apiErrorText(query.error, t)}
            action={
              <PendingButton
                variant="light"
                size="md"
                pending={query.isFetching}
                onClick={() => void query.refetch()}
              >
                {t.errors.retry}
              </PendingButton>
            }
          />
        </Paper>
      ) : (
        <KindPanel
          // Своё состояние у каждого вида, как было у отдельных вкладок.
          key={kind}
          kind={kind}
          categories={categories}
          mobile={mobile}
          addButton={addButton(true)}
          onAction={handleAction}
          onAdd={() => open({ type: 'create', kind, parent: null })}
          onRestore={restore}
          onMove={actions.move}
        />
      )}

      <ResponsiveSheet
        opened={opened}
        onClose={close}
        title={dialog && dialogTitle(dialog, t)}
        // Слиянию нужен простор под выпадающий список категорий: на телефоне — на всю высоту.
        fullHeight={dialog?.type === 'merge'}
        returnFocus={returnFocus}
        onExitTransitionEnd={() => {
          afterClose.current?.()
          afterClose.current = null
        }}
      >
        {dialog?.type === 'create' && (
          <CategoryNameForm
            key={dialogKey}
            submitLabel={
              dialog.parent ? t.categories.form.createSubSubmit : t.categories.form.createSubmit
            }
            onSubmit={async (name) => {
              await actions.create(dialog.kind, dialog.parent?.id ?? null, name)
              close()
            }}
          />
        )}
        {dialog?.type === 'rename' && (
          <CategoryNameForm
            key={dialogKey}
            initialName={dialog.category.name}
            submitLabel={t.categories.form.renameSubmit}
            onSubmit={async (name) => {
              await actions.rename(dialog.category.id, name)
              close()
            }}
          />
        )}
        {dialog?.type === 'move' && (
          <MoveCategoryForm
            key={dialogKey}
            category={dialog.category}
            nodes={activeTree(categories, dialog.category.kind)}
            // Считаются и архивные подкатегории: с ними сервер тоже не даст вложить.
            hasChildren={childrenOf(categories, dialog.category.id).length > 0}
            onSubmit={(parentId) => {
              close()
              // В конец нового родителя: индекс больше числа соседей — «в конец» (api.md).
              const index = toMoveIndex(categories, dialog.category.id, parentId, Infinity)
              actions.move(dialog.category.id, parentId, index)
            }}
          />
        )}
        {dialog?.type === 'merge' && (
          <MergeCategoryForm
            key={dialogKey}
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
              setReturnFocus(false)
              afterClose.current = () => focusFirst(focusTo)
              close()
            }}
          />
        )}
      </ResponsiveSheet>
    </>
  )
}
