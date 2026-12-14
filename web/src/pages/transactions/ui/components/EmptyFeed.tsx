import { Button, Paper } from '@mantine/core'
import { IconListDetails, IconPlus, IconSearch } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import { icons } from '@/theme'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'

/** Операций нет: под фильтрами — «ничего не найдено», без них — предложение внести первую. */
export function EmptyFeed({
  filtered,
  onResetFilters,
}: {
  filtered: boolean
  onResetFilters: () => void
}) {
  const t = useT()
  const quickAdd = useQuickAdd()
  return filtered ? (
    <Paper withBorder radius="lg">
      <EmptyState
        icon={IconSearch}
        title={t.feed.nothingFoundTitle}
        description={t.feed.nothingFoundDescription}
        action={
          <Button variant="default" size="md" onClick={onResetFilters}>
            {t.feed.resetFilters}
          </Button>
        }
      />
    </Paper>
  ) : (
    <Paper withBorder radius="lg">
      <EmptyState
        icon={IconListDetails}
        title={t.feed.emptyTitle}
        description={t.feed.emptyDescription}
        action={
          <Button
            variant="light"
            size="md"
            leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
            onClick={() => quickAdd.open()}
          >
            {t.nav.addTransaction}
          </Button>
        }
      />
    </Paper>
  )
}
