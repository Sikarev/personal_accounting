import { Paper, Stack, Text, Title } from '@mantine/core'
import { useId, type ReactNode } from 'react'

import classes from './profile.module.css'

/**
 * Блок экрана профиля: карточка с заголовком h2 — по заголовкам диктор и клавиатура
 * быстро переходят между блоками. `children` получает id заголовка — для `aria-labelledby`
 * группы внутри (тема).
 */
export function ProfileSection({
  title,
  description,
  children,
}: {
  title: string
  description?: ReactNode
  children: ReactNode | ((titleId: string) => ReactNode)
}) {
  const titleId = useId()
  return (
    <Paper component="section" aria-labelledby={titleId} withBorder radius="lg" p="md">
      <Stack gap="md">
        <Stack gap="xs">
          <Title id={titleId} order={2} size="lg" className={classes.title}>
            {title}
          </Title>
          {description && (
            <Text size="sm" c="dimmed">
              {description}
            </Text>
          )}
        </Stack>
        {typeof children === 'function' ? children(titleId) : children}
      </Stack>
    </Paper>
  )
}
