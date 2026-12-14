import { Anchor, Text, VisuallyHidden } from '@mantine/core'
import { Link } from 'react-router'

import { useT } from '@/shared/i18n'
import { paths } from '@/shared/navigation/paths'

/**
 * Подпись согласия со ссылками на документы. Документы открываются в новой вкладке:
 * переход в этой же вкладке стёр бы заполненную форму.
 */
export function ConsentLabel() {
  const t = useT()
  const r = t.auth.register
  const docLink = (to: string, text: string) => (
    <Anchor component={Link} to={to} target="_blank" rel="noopener" inherit>
      {text}
      <VisuallyHidden> {r.opensInNewTab}</VisuallyHidden>
    </Anchor>
  )
  return (
    <Text component="span" inherit>
      {r.consentStart}
      {docLink(paths.legalTerms, r.consentTerms)}
      {r.consentMiddle}
      {docLink(paths.legalPrivacy, r.consentPrivacy)}
    </Text>
  )
}
