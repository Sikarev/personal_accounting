import { Component, type ReactNode } from 'react'

import { LoadError } from './LoadError'

/** Перехват ошибки рендера возможен только классовым компонентом (так устроен React). */
export class LoadErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <LoadError /> : this.props.children
  }
}
