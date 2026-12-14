import { useDisclosure } from '@mantine/hooks'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'

import { ChunkLoadBoundary } from '@/features/transactions/ui/ChunkLoadBoundary'
import { TransactionFormSkeleton } from '@/features/transactions/ui/TransactionFormSkeleton'
import {
  getGetTransactionDefaultsQueryOptions,
  getListCategoriesQueryOptions,
  getListCurrenciesQueryOptions,
  type Transaction,
} from '@/shared/api'
import { useT } from '@/shared/i18n'
import { ResponsiveSheet } from '@/shared/ui'
import {
  QuickAddContext,
  type QuickAddApi,
  type QuickAddOpenOptions,
} from '../model/quickAddContext'

// Содержимое окна — отдельным чанком (техдолг №37): форма операции с пикерами
// не входит в первую загрузку. Загрузка начинается сразу после первой отрисовки оболочки,
// когда браузер свободен (requestIdleCallback), а не по наведению на «+»: на телефоне
// наведения нет, а между касанием и открытием окна чанк уже не успел бы загрузиться —
// фокус в сумму пришёл бы с задержкой. Повторный `import()` того же модуля браузер
// не загружает заново.
const loadContent = () => import('./components/QuickAddContent')
const QuickAddContent = lazy(() => loadContent().then((m) => ({ default: m.QuickAddContent })))

/** Подождать, пока браузер освободится (в Safari нет requestIdleCallback — тогда таймер). */
function whenIdle(callback: () => void): () => void {
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(callback, { timeout: 3000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = setTimeout(callback, 1500)
  return () => clearTimeout(id)
}

/**
 * Держит состояние окна быстрого ввода. Окно одно на приложение,
 * открыть его можно откуда угодно через `useQuickAdd().open()`.
 */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [opened, { open, close }] = useDisclosure(false)
  // Образец для дублирования. Сбрасывается, когда окно доиграло закрытие: раньше —
  // форма на глазах сменилась бы на пустую.
  const [template, setTemplate] = useState<Transaction | null>(null)
  // Явная цель фокуса после закрытия (`open(template, { returnFocus })`): кнопка, с которой
  // открыли окно, к этому моменту могла исчезнуть (форма правки закрылась).
  const [returnFocus, setReturnFocus] = useState<(() => void) | null>(null)
  const api = useMemo<QuickAddApi>(
    () => ({
      open: (next?: Transaction, options?: QuickAddOpenOptions) => {
        setTemplate(next ?? null)
        // Функция в состоянии — через обёртку: иначе React вызвал бы её как «следующее
        // значение из предыдущего».
        setReturnFocus(() => options?.returnFocus ?? null)
        open()
      },
    }),
    [open],
  )
  const t = useT()
  const queryClient = useQueryClient()

  useEffect(
    () =>
      whenIdle(() => {
        // Ошибку загрузки здесь не показываем: при открытии окна lazy() попробует снова
        // и покажет её в окне.
        loadContent().catch(() => {})
        // Данные формы — заранее, теми же ключами и функциями, что у хуков orval: первое
        // открытие окна не ждёт сети. Счета обычно уже в кэше (главная, онбординг).
        // prefetchQuery ошибок не бросает; при открытии хуки запросят заново.
        void queryClient.prefetchQuery(getListCategoriesQueryOptions())
        void queryClient.prefetchQuery(getListCurrenciesQueryOptions())
        void queryClient.prefetchQuery(getGetTransactionDefaultsQueryOptions())
      }),
    [queryClient],
  )

  return (
    <QuickAddContext.Provider value={api}>
      {children}
      {/* fullHeight: на телефоне быстрый ввод — на всю высоту, клавиатура сразу (ux.md, §3).
          Заодно Select категорий не зацикливает ResizeObserver: высота окна не зависит
          от выпадающего списка (техдолг №36). */}
      <ResponsiveSheet
        opened={opened}
        onClose={close}
        title={t.quickAdd.title}
        fullHeight
        returnFocus={returnFocus === null}
        onExitTransitionEnd={() => {
          setTemplate(null)
          returnFocus?.()
          setReturnFocus(null)
        }}
      >
        <ChunkLoadBoundary>
          {/* Чанк не успел загрузиться заранее — скелетон формы (если дольше 300 мс). */}
          <Suspense fallback={<TransactionFormSkeleton />}>
            <QuickAddContent onClose={close} template={template} />
          </Suspense>
        </ChunkLoadBoundary>
      </ResponsiveSheet>
    </QuickAddContext.Provider>
  )
}
