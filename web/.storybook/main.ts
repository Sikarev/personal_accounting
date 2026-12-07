import type { StorybookConfig } from '@storybook/react-vite'
import type { PluginOption } from 'vite'

// Витрина базовых компонентов (ux.md, раздел 9: «каждый показан в изоляции во всех состояниях»).
// Сборка Vite берётся из vite.config.ts проекта, PostCSS-настройки Mantine — из postcss.config.cjs.
const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  // a11y — панель axe прямо в Storybook: контраст и подписи видны во время разработки.
  addons: ['@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
  // Service worker и манифест PWA витрине не нужны: без фильтра vite-plugin-pwa
  // из vite.config.ts собирал бы их и в storybook-static.
  viteFinal: (config) => ({
    ...config,
    plugins: withoutPwa(config.plugins ?? []),
  }),
}

/** Плагины без vite-plugin-pwa (он возвращает массив плагинов с именами `vite-plugin-pwa…`). */
function withoutPwa(plugins: PluginOption[]): PluginOption[] {
  return plugins.flatMap((p) => {
    if (Array.isArray(p)) return [withoutPwa(p)]
    const name = p && typeof p === 'object' && 'name' in p ? p.name : ''
    return name.startsWith('vite-plugin-pwa') ? [] : [p]
  })
}

export default config
