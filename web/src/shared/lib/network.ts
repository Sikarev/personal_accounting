import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

/**
 * Есть ли сеть, по мнению браузера: `navigator.onLine` и события `online`/`offline`.
 *
 * Единственный источник для плашки «Нет соединения», блокировки отправки форм и
 * TanStack Query (`syncQueryOnlineManager`): все три всегда согласны между собой.
 *
 * Браузер говорит «нет сети» надёжно, а «есть сеть» — не всегда (Wi-Fi без интернета,
 * сервер недоступен). Такие случаи ловят сами запросы: `NetworkError` показывается у формы
 * («Нет связи с сервером» и «Повторить») или блока экрана. Отдельный флаг «связи нет до
 * первого успешного ответа» здесь сознательно не ведётся: снять его мог бы только новый
 * запрос, а формы, заблокированные этим же флагом, запросов не отправляют.
 */
export function isOnline(): boolean {
  // Вне браузера (юнит-тесты, renderToString) считаем, что сеть есть.
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

/** Подписка на смену состояния сети; возвращает функцию отписки. */
export function subscribeOnline(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener('online', listener)
  window.addEventListener('offline', listener)
  return () => {
    window.removeEventListener('online', listener)
    window.removeEventListener('offline', listener)
  }
}

/** `true`, пока браузер считает, что сеть есть. Перерисовывает компонент при смене. */
export function useOnline(): boolean {
  // useSyncExternalStore — штатный способ React читать внешнее изменяемое значение:
  // подписка + чтение текущего значения, без рассинхрона между рендерами.
  return useSyncExternalStore(subscribeOnline, isOnline, () => true)
}

/**
 * TanStack Query — на тот же источник. Его `onlineManager` по умолчанию слушает те же
 * события, но стартует с «сеть есть», даже если страница открыта без сети: тогда запросы
 * падали бы с ошибкой, а при появлении сети не повторялись бы (состояние не менялось).
 * С начальным `navigator.onLine` запросы без сети ставятся на паузу (`fetchStatus:
 * 'paused'`) и сами выполняются, когда сеть появится. Изменения на паузу не ставятся
 * (`mutations.networkMode: 'always'` в `createQueryClient`): без сети они сразу падают
 * с `NetworkError` — откат и тост «Нет связи»; формы без сети не отправляются вовсе.
 */
export function syncQueryOnlineManager(): void {
  onlineManager.setEventListener((setOnline) => {
    setOnline(isOnline())
    return subscribeOnline(() => setOnline(isOnline()))
  })
}
