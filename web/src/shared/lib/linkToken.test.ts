import { describe, expect, it } from 'vitest'

import { extractLinkToken } from './linkToken'

describe('extractLinkToken', () => {
  it('берёт токен из фрагмента', () => {
    expect(extractLinkToken('', '#token=abc_-1')).toEqual({ token: 'abc_-1', search: '' })
  })

  it('принимает старые ссылки с токеном в query', () => {
    expect(extractLinkToken('?token=old', '')).toEqual({ token: 'old', search: '' })
  })

  it('фрагмент важнее query, остальные параметры сохраняются', () => {
    expect(extractLinkToken('?a=1&token=old&b=2', '#token=new')).toEqual({
      token: 'new',
      search: '?a=1&b=2',
    })
  })

  it('пустой токен убирается из адреса, но токеном не считается', () => {
    expect(extractLinkToken('?token=', '')).toEqual({ token: '', search: '' })
    expect(extractLinkToken('', '#token=')).toEqual({ token: '', search: '' })
  })

  it('без токена в адресе — null', () => {
    expect(extractLinkToken('', '')).toBeNull()
    expect(extractLinkToken('?next=%2F', '#other=1')).toBeNull()
  })
})
