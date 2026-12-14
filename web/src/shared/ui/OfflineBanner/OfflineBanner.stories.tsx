import { Box } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { OfflineBanner } from './OfflineBanner'

const meta = {
  title: 'UI/OfflineBanner',
  component: OfflineBanner,
} satisfies Meta<typeof OfflineBanner>

export default meta

type Story = StoryObj<typeof meta>

/**
 * Плашка «Нет соединения». В приложении стоит внизу экрана: на телефоне — над нижней
 * панелью, на desktop — по центру области контента. Появляется и исчезает по событиям
 * `online`/`offline` браузера (`app/layout/NetworkBanner`).
 */
export const Default: Story = {
  decorators: [
    (Story) => (
      <Box maw={420}>
        <Story />
      </Box>
    ),
  ],
}

/** Узкий экран телефона: текст переносится, иконка остаётся у первой строки. */
export const Mobile: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}
