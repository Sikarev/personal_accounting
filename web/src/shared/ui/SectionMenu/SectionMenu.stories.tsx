import { Box } from '@mantine/core'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { IconLogout, IconSettings, IconWallet } from '@tabler/icons-react'
import { MemoryRouter } from 'react-router'

import { SectionMenu } from './SectionMenu'
import { SectionMenuButton } from './SectionMenuButton'
import { SectionMenuLink } from './SectionMenuLink'

const meta = {
  title: 'UI/SectionMenu',
  component: SectionMenu,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Box maw={420}>
          <Story />
        </Box>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof SectionMenu>

export default meta

type Story = StoryObj<typeof meta>

/** Ссылки на разделы с пояснениями — экраны «Ещё» и «Настройки». */
export const Links: Story = {
  args: {
    children: (
      <>
        <SectionMenuLink
          to="/accounts"
          label="Счета"
          description="Карты, наличные, вклады"
          icon={IconWallet}
        />
        <SectionMenuLink to="/settings" label="Настройки" icon={IconSettings} />
      </>
    ),
  },
}

/** Действие вместо ссылки — «Выйти». */
export const Action: Story = {
  args: { children: <SectionMenuButton label="Выйти" icon={IconLogout} onClick={() => {}} /> },
}

/** Запрос идёт: индикатор на месте иконки, пункт остаётся в фокусе. */
export const ActionPending: Story = {
  args: {
    children: (
      <SectionMenuButton label="Выйти" icon={IconLogout} onClick={() => {}} pending showLoader />
    ),
  },
}
