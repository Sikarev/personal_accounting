import { Paper, Stack, Text, Title } from '@mantine/core'
import { useId, type ReactNode, type Ref } from 'react'

import classes from './SettingsSection.module.css'

/**
 * Блок экрана профиля: карточка с заголовком h2 — по заголовкам диктор и клавиатура
 * быстро переходят между блоками. `children` получает id заголовка — для `aria-labelledby`
 * группы внутри (тема). Общий для «Профиля» и «Семьи».
 */
export function SettingsSection({
  title,
  description,
  children,
  titleRef,
}: {
  title: string
  description?: ReactNode
  /** Ссылка на заголовок: экран ставит на него фокус, когда элемент с фокусом исчез. */
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode | ((titleId: string) => ReactNode)
}) {
  const titleId = useId()
  return (
    <Paper component="section" aria-labelledby={titleId} withBorder radius="lg" p="md">
      <Stack gap="md">
        <Stack gap="xs">
          <Title
            id={titleId}
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
            order={2}
            size="lg"
            className={classes.title}
          >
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
