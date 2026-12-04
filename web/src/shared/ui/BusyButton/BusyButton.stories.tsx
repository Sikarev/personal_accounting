import { Stack, Text } from '@mantine/core'
import { IconLogout } from '@tabler/icons-react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'

import { icons } from '../../../theme'
import { BusyButton } from './BusyButton'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Счётчик запусков: видно, что двойной щелчок запускает действие один раз. */
function Demo({ delay, fail = false }: { delay: number; fail?: boolean }) {
  const [runs, setRuns] = useState(0)
  return (
    <Stack align="flex-start">
      <BusyButton
        size="md"
        color="red.9"
        leftSection={<IconLogout size={icons.size.md} stroke={icons.stroke} />}
        onClick={async () => {
          setRuns((n) => n + 1)
          await wait(delay)
          if (fail) throw new Error('ошибка')
        }}
      >
        Выйти из семьи
      </BusyButton>
      <Text size="sm" data-testid="runs">
        Запусков: {runs}
      </Text>
    </Stack>
  )
}

const meta = {
  title: 'UI/BusyButton',
  component: Demo,
  parameters: {
    docs: {
      description: {
        component:
          'Кнопка действия с запросом. Пока действие идёт, повторные нажатия игнорируются; ' +
          'индикатор — на месте иконки и только если дольше 300 мс; кнопка не выключается ' +
          'и не теряет фокус, занятость — `aria-busy`.',
      },
    },
  },
} satisfies Meta<typeof Demo>

export default meta
type Story = StoryObj<typeof meta>

/** Быстрый ответ: индикатор не мигает. */
export const Fast: Story = { args: { delay: 100 } }

/** Долгий ответ (3 с): индикатор вместо иконки, `aria-busy`, фокус остаётся на кнопке. */
export const Slow: Story = {
  args: { delay: 3000 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Выйти из семьи' })
    await userEvent.dblClick(button)
    await expect(button).toHaveAttribute('aria-busy', 'true')
    await expect(button).toHaveFocus()
    await expect(canvas.getByTestId('runs')).toHaveTextContent('Запусков: 1')
  },
}

/** Действие завершилось ошибкой: кнопка снова доступна (ошибку показывает экран). */
export const Failed: Story = { args: { delay: 500, fail: true } }
