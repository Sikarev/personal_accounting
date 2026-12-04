import { Box } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'

import { TimezoneSelect } from './TimezoneSelect'

function Demo({
  initial = 'Europe/Moscow',
  error,
  zones,
}: {
  initial?: string
  error?: string
  zones?: readonly string[]
}) {
  const [value, setValue] = useState(initial)
  return (
    <TimezoneSelect
      label="Часовой пояс"
      description="По нему считается «сегодня» в операциях и отчётах"
      value={value}
      onChange={setValue}
      error={error}
      zones={zones}
    />
  )
}

const meta = {
  title: 'UI/TimezoneSelect',
  component: Demo,
  parameters: {
    docs: {
      description: {
        component:
          'Часовой пояс профиля: список IANA с поиском. Подписи — «Москва (UTC+3)»: русские ' +
          'названия для популярных поясов, остальные — город латиницей. Сначала пояса России, ' +
          'потом остальные по смещению. Поиск — по названию, идентификатору и смещению («+3»).',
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

/** Обычное состояние: Москва. */
export const Default: Story = {}

/** Пояс без русского названия — город из идентификатора. */
export const ForeignZone: Story = { args: { initial: 'America/Argentina/Buenos_Aires' } }

/** Устаревший идентификатор, которого нет в списке браузера, всё равно показан. */
export const UnlistedZone: Story = {
  args: { initial: 'Europe/Kiev', zones: ['Europe/Moscow', 'Europe/Kyiv', 'UTC'] },
}

/** Ошибка от сервера у поля. */
export const WithError: Story = { args: { error: 'Выберите пояс из списка' } }
