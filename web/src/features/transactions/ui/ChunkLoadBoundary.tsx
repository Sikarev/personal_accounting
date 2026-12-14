import { Component, type ReactNode } from 'react'

import { ChunkLoadError } from './components/ChunkLoadError'

/**
 * Ленивый чанк формы операции не загрузился (нет сети, вышла новая версия) — объяснение
 * и «Обновить страницу» вместо пустого места. Для окна быстрого ввода, окна правки
 * и формы на главной; экраны целиком ловит `RouteBoundary`.
 */
export class ChunkLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <ChunkLoadError /> : this.props.children
  }
}
