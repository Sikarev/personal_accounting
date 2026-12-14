import { Box, Button, Paper } from '@mantine/core'
import { IconAlertCircle, IconPlus } from '@tabler/icons-react'
import { useMemo } from 'react'
import { useSearchParams } from 'react-router'

import { activeTree } from '@/entities/category/model/categoryTree'
import { apiErrorText, useListCategories, type CategoryKind } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { useDelayedLoading } from '@/shared/lib/useDelayedLoading'
import { useMobileLayout } from '@/shared/lib/useMobileLayout'
import { useSheetState } from '@/shared/lib/useSheetState'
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
import { useCategoryRowActions } from '../hooks/useCategoryRowActions'
import { useFocusRequest } from '../hooks/useFocusRequest'
import { dialogTitle, type CategoryDialog } from '../model/dialog'
import { CategoryDialogContent } from './components/CategoryDialogContent'
import { CategoryTreeSkeleton } from './components/CategoryTreeSkeleton'
import { KindPanel } from './components/KindPanel'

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

  const sheet = useSheetState<CategoryDialog>()
  const dialog = sheet.content
  const focusFirst = useFocusRequest()

  const categories = useMemo(() => query.data?.items ?? [], [query.data])

  const hasCategories = useMemo(() => activeTree(categories, kind).length > 0, [categories, kind])

  const { handleAction, restore } = useCategoryRowActions({
    categories,
    kind,
    actions,
    openDialog: sheet.open,
    focusFirst,
  })

  const addButton = (fullWidth: boolean) => (
    <Button
      size="md"
      variant={fullWidth ? 'light' : 'filled'}
      fullWidth={fullWidth}
      leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
      onClick={() => sheet.open({ type: 'create', kind, parent: null })}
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
          onAdd={() => sheet.open({ type: 'create', kind, parent: null })}
          onRestore={restore}
          onMove={actions.move}
        />
      )}

      <ResponsiveSheet
        opened={sheet.opened}
        onClose={sheet.close}
        title={dialog && dialogTitle(dialog, t)}
        // Слиянию нужен простор под выпадающий список категорий: на телефоне — на всю высоту.
        fullHeight={dialog?.type === 'merge'}
        returnFocus={sheet.returnFocus}
        onExitTransitionEnd={sheet.handleClosed}
      >
        {dialog && (
          <CategoryDialogContent
            key={sheet.openKey}
            dialog={dialog}
            categories={categories}
            actions={actions}
            onClose={sheet.close}
            onCloseAndFocus={(selectors) => sheet.closeThen(() => focusFirst(selectors))}
          />
        )}
      </ResponsiveSheet>
    </>
  )
}
