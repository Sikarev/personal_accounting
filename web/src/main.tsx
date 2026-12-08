// Шрифт Inter — свой subset из сборки, а не Google Fonts (ux.md, раздел 2: 152-ФЗ);
// @font-face — в app/fonts/inter.css (генерирует scripts/subset-font.py), preload — в index.html.
import './app/fonts/inter.css'
// Слойные версии стилей Mantine (@layer mantine): наши CSS-модули перекрывают их
// без гонки специфичности и без !important.
import '@mantine/core/styles.layer.css'
import '@mantine/notifications/styles.layer.css'
import './app/global.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import { App } from './app/App'
import { AppProviders } from './app/AppProviders'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProviders>
        <App />
      </AppProviders>
    </BrowserRouter>
  </StrictMode>,
)
