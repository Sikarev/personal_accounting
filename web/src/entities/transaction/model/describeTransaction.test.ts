import { describe, expect, it } from 'vitest'

import { ru as t } from '@/shared/i18n/ru'
import { authorLabel } from './describeTransaction'

const anna = { id: 'u1', name: 'Анна' }
const ivan = { id: 'u2', name: 'Иван' }

describe('authorLabel', () => {
  it('чужая операция — имя автора, своя — без подписи', () => {
    expect(authorLabel({ author: ivan, counterparty: null }, 'u1', t)).toBe('Иван')
    expect(authorLabel({ author: anna, counterparty: null }, 'u1', t)).toBeNull()
  })

  it('удалённый автор — «Удалённый участник»', () => {
    expect(authorLabel({ author: null, counterparty: null }, 'u1', t)).toBe(
      t.feed.row.deletedAuthor,
    )
  })

  it('перевод с личным счётом автора — имя уже в названии', () => {
    expect(authorLabel({ author: ivan, counterparty: ivan }, 'u1', t)).toBeNull()
  })

  it('без текущего пользователя — автора не показываем', () => {
    expect(authorLabel({ author: ivan, counterparty: null }, undefined, t)).toBeNull()
  })
})
