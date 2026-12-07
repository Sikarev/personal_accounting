import { Stack, Text } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, userEvent, within } from 'storybook/test'

import { PendingButton } from './PendingButton'

/** «Повторить» с запросом, который идёт `delay` мс: счётчик показывает, сколько раз он ушёл. */
function Demo({ delay, variant }: { delay: number; variant: 'filled' | 'default' | 'light' }) {
  const [pending, setPending] = useState(false)
  const [runs, setRuns] = useState(0)
  return (
    <Stack align="flex-start">
      <PendingButton
        size="md"
        variant={variant}
        pending={pending}
        onClick={() => {
          setRuns((n) => n + 1)
          setPending(true)
          setTimeout(() => setPending(false), delay)
        }}
      >
        Повторить
      </PendingButton>
      <Text size="sm" data-testid="runs">
        Запросов: {runs}
      </Text>
    </Stack>
  )
}

const meta = {
  title: 'UI/PendingButton',
  component: Demo,
  args: { variant: 'default' },
  parameters: {
    docs: {
      description: {
        component:
          'Кнопка, состояние запроса которой известно снаружи (`isPending` мутации, ' +
          '`isFetching` запроса): отправка формы, «Повторить». Пока `pending`, нажатия ' +
          'игнорируются (у `type="submit"` — и отправка формы), кнопка остаётся в фокусе ' +
          '(`aria-busy`, не `disabled`), индикатор — на месте иконки после 300 мс.',
      },
    },
  },
} satisfies Meta<typeof Demo>

export default meta
type Story = StoryObj<typeof meta>

/** Быстрый ответ: индикатор не мигает. */
export const Fast: Story = { args: { delay: 100 } }

/** Долгий запрос (3 с): индикатор, `aria-busy`, второе нажатие не уходит, фокус на месте. */
export const Slow: Story = {
  args: { delay: 3000 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = canvas.getByRole('button', { name: 'Повторить' })
    await userEvent.click(button)
    await userEvent.click(button)
    await expect(button).toHaveAttribute('aria-busy', 'true')
    await expect(button).toHaveFocus()
    await expect(canvas.getByTestId('runs')).toHaveTextContent('Запросов: 1')
  },
}

/** Основная кнопка отправки формы во время запроса. */
export const SubmitPending: Story = {
  args: { delay: 3000, variant: 'filled' },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Повторить' }))
  },
}
