import { Button, Paper } from '@mantine/core'
import { IconListDetails, IconPlus } from '@tabler/icons-react'

import { useT } from '@/shared/i18n'
import { EmptyState } from '@/shared/ui'
import { icons } from '@/theme'
import { useQuickAdd } from '@/widgets/quick-add/model/quickAddContext'
import { focusHomeForm, HOME_PRIMARY_ACTION } from '../../model/focusTargets'

/** Операций ещё нет: `withForm` — форма рядом на странице, иначе ведём в окно быстрого ввода. */
export function RecentEmpty({ withForm }: { withForm: boolean }) {
  const t = useT()
  const quickAdd = useQuickAdd()
  return (
    <Paper withBorder radius="lg">
      <EmptyState
        icon={IconListDetails}
        titleOrder={3}
        title={t.home.emptyTitle}
        description={withForm ? t.home.emptyDescriptionDesktop : t.home.emptyDescriptionMobile}
        action={
          !withForm ? (
            <Button
              variant="light"
              size="md"
              leftSection={<IconPlus size={icons.size.md} stroke={icons.stroke} />}
              onClick={() => quickAdd.open()}
              aria-haspopup="dialog"
              {...{ [HOME_PRIMARY_ACTION]: true }}
            >
              {t.nav.addTransaction}
            </Button>
          ) : (
            <Button
              variant="light"
              size="md"
              onClick={focusHomeForm}
              {...{ [HOME_PRIMARY_ACTION]: true }}
            >
              {t.home.focusForm}
            </Button>
          )
        }
      />
    </Paper>
  )
}
