import { Box } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'

import { DemoNotice } from './DemoNotice'

const meta = {
  title: 'UI/DemoNotice',
  component: DemoNotice,
} satisfies Meta<typeof DemoNotice>

export default meta

type Story = StoryObj<typeof meta>

/** Плашка над формой входа и регистрации на демо-стенде. */
export const Default: Story = {
  decorators: [
    (Story) => (
      <Box maw={420}>
        <Story />
      </Box>
    ),
  ],
}

/** Узкий экран телефона: текст переносится. */
export const Mobile: Story = {
  globals: { viewport: { value: 'mobile1', isRotated: false } },
}
