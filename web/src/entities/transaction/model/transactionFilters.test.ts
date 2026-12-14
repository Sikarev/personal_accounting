import { describe, expect, it } from 'vitest'

import {
  EMPTY_FILTERS,
  filtersToSearchParams,
  hasActiveFilters,
  parseFilters,
  toListParams,
  type FeedFilters,
} from './transactionFilters'

const A = '01a1faf8-0000-7000-8000-0000000000a1'
const B = '01a1faf8-0000-7000-8000-0000000000a2'
const C = '01a1faf8-0000-7000-8000-0000000000c1'
const U = '01a1faf8-0000-7000-8000-000000000001'

const parse = (query: string) => parseFilters(new URLSearchParams(query))

describe('parseFilters', () => {
  it('пустой адрес — фильтров нет', () => {
    expect(parse('')).toEqual(EMPTY_FILTERS)
  })

  it('все фильтры, массивы — повторением параметра', () => {
    expect(
      parse(
        `from=2026-11-01&to=2026-11-30&kind=expense&kind=income&accountId=${A}&accountId=${B}&categoryId=${C}&authorId=${U}&q=кофе`,
      ),
    ).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
      kind: ['expense', 'income'],
      accountId: [A, B],
      categoryId: [C],
      authorId: [U],
      q: 'кофе',
    })
  })

  it('повреждённые значения отбрасываются, а не ломают ленту', () => {
    expect(
      parse(
        `from=2026-02-31&to=вчера&kind=refund&kind=expense&kind=expense&accountId=1&accountId=${A}&accountId=${A}`,
      ),
    ).toEqual({ ...EMPTY_FILTERS, kind: ['expense'], accountId: [A] })
  })

  it('поиск длиннее 200 символов обрезается', () => {
    expect(parse(`q=${'а'.repeat(250)}`).q).toHaveLength(200)
  })
})

describe('filtersToSearchParams', () => {
  it('туда и обратно — те же фильтры', () => {
    const filters: FeedFilters = {
      from: '2026-11-01',
      to: null,
      kind: ['transfer', 'adjustment'],
      accountId: [B, A],
      categoryId: [C],
      authorId: [U],
      q: ' молоко ',
    }
    const params = filtersToSearchParams(filters)
    expect(params.getAll('kind')).toEqual(['transfer', 'adjustment'])
    expect(parseFilters(params)).toEqual(filters)
  })

  it('пустые фильтры в адрес не попадают', () => {
    expect(filtersToSearchParams(EMPTY_FILTERS).toString()).toBe('')
  })
})

describe('toListParams', () => {
  it('без пустых, поиск без пробелов по краям', () => {
    expect(toListParams({ ...EMPTY_FILTERS, kind: ['income'], q: '  кофе ' })).toEqual({
      kind: ['income'],
      q: 'кофе',
    })
  })

  it('автор — в параметрах запроса', () => {
    expect(toListParams({ ...EMPTY_FILTERS, authorId: [U] })).toEqual({ authorId: [U] })
  })

  it('поиск из пробелов — без фильтра', () => {
    expect(toListParams({ ...EMPTY_FILTERS, q: '   ' })).toEqual({})
    expect(hasActiveFilters({ ...EMPTY_FILTERS, q: '   ' })).toBe(false)
  })
})

describe('hasActiveFilters', () => {
  it.each<[string, Partial<FeedFilters>]>([
    ['from', { from: '2026-11-01' }],
    ['to', { to: '2026-11-01' }],
    ['kind', { kind: ['expense'] }],
    ['accountId', { accountId: [A] }],
    ['categoryId', { categoryId: [C] }],
    ['authorId', { authorId: [U] }],
    ['q', { q: 'кофе' }],
  ])('%s', (_, patch) => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, ...patch })).toBe(true)
  })

  it('пустые — нет', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false)
  })
})
