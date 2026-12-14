import { Box, Button, Paper } from '@mantine/core'
import { IconCategory, IconPlus } from '@tabler/icons-react'
import { useMemo, type ReactNode } from 'react'

import { activeTree, archivedEntries, toMoveIndex } from '@/entities/category/model/categoryTree'
import type { Category, CategoryKind } from '@/shared/api'
import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import { icons } from '@/theme'
import type { CategoryAction } from '../../model/types'
import { CategoryTree } from '../CategoryTree/CategoryTree'
import { ArchiveSection } from './ArchiveSection'

export function KindPanel({
  kind,
  categories,
  mobile,
  addButton,
  onAction,
  onAdd,
  onRestore,
  onMove,
}: {
  kind: CategoryKind
  categories: readonly Category[]
  mobile: boolean
  addButton: ReactNode
  onAction: (action: CategoryAction, category: Category) => void
  onAdd: () => void
  onRestore: (id: string) => void
  onMove: (id: string, parentId: string | null, index: number) => void
}) {
  const t = useT()
  const nodes = useMemo(() => activeTree(categories, kind), [categories, kind])
  const archived = useMemo(() => archivedEntries(categories, kind), [categories, kind])

  return (
    <>
      {nodes.length === 0 ? (
        <Paper withBorder radius="lg">
          <EmptyState
            icon={IconCategory}
            title={t.categories.emptyTitle[kind]}
            description={t.categories.emptyDescription}
            action={
              <Button
                variant="light"
                leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
                onClick={onAdd}
                data-add-category
              >
                {t.categories.add}
              </Button>
            }
          />
        </Paper>
      ) : (
        <>
          {mobile && <Box mb="md">{addButton}</Box>}
          <Paper withBorder radius="lg">
            <CategoryTree
              nodes={nodes}
              label={t.categories.treeLabel[kind]}
              onAction={onAction}
              onMove={({ id, parentId, visibleIndex }) =>
                onMove(id, parentId, toMoveIndex(categories, id, parentId, visibleIndex))
              }
            />
          </Paper>
        </>
      )}
      <ArchiveSection entries={archived} onRestore={onRestore} />
    </>
  )
}
