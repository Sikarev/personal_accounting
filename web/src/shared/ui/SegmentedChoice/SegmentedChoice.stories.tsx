import { Box } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'

import { SegmentedChoice } from './SegmentedChoice'

type Theme = 'auto' | 'light' | 'dark'

const options = [
  { value: 'auto', label: 'Как в системе' },
  { value: 'light', label: 'Светлая' },
  { value: 'dark', label: 'Тёмная' },
] as const

function Demo({ initial = 'auto' }: { initial?: Theme }) {
  const [value, setValue] = useState<Theme>(initial)
  return <SegmentedChoice aria-label="Тема" value={value} onChange={setValue} options={options} />
}

const meta = {
  title: 'UI/SegmentedChoice',
  component: Demo,
  parameters: {
    docs: {
      description: {
        component:
          'Выбор одного варианта сегментами (радиокнопки). Не помещается в строку — ' +
          'сегмент переносится целиком, слово не рвётся. Стрелки переключают вариант.',
      },
    },
  },
  decorators: [
    (Story) => (
      <Box maw={420}>
        <Story />
      </Box>
    ),
  ],
} satisfies Meta<typeof Demo>

export default meta

type Story = StoryObj<typeof meta>

/** Выбран первый вариант. */
export const Default: Story = {}

/** Выбран другой вариант: подложка, акцентный текст и рамка. */
export const Selected: Story = { args: { initial: 'dark' } }

/** Узкое место: сегменты переносятся целиком. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <Box maw={220}>
        <Story />
      </Box>
    ),
  ],
}

/** Клавиатура: стрелка вправо выбирает следующий вариант. */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole('radio', { name: 'Как в системе' }))
    await userEvent.keyboard('{ArrowRight}')
    await expect(canvas.getByRole('radio', { name: 'Светлая' })).toBeChecked()
  },
}
