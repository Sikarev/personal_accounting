import { Anchor, Text } from '@mantine/core'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'

/**
 * Приглашение недействительно: сообщение и «Зарегистрироваться без приглашения».
 *
 * Ссылка — без параметров: та же форма, но обычная регистрация. Введённое сохранится —
 * маршрут тот же, компонент тот же, поэтому сообщение снимает `onContinue`, он же переводит
 * фокус с исчезающей ссылки в первое поле. Цвет — текста сообщения: цвет ссылки на красной
 * подложке не проходит AA.
 */
export function InviteFormError({ text, onContinue }: { text: string; onContinue: () => void }) {
  const t = useT()
  return (
    <>
      <Text inherit>{text}</Text>
      <Anchor
        component={Link}
        to={paths.register}
        replace
        underline="always"
        c="inherit"
        onClick={onContinue}
      >
        {t.invite.registerWithout}
      </Anchor>
    </>
  )
}
