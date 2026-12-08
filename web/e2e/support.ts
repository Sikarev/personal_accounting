import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Page, type Route } from '@playwright/test'

// Общее для e2e-тестов: подмена API (под `vite preview` бэкенда нет), axe, проверки вёрстки.

/**
 * `test` и `expect` для всех спеков — отсюда, а не из `@playwright/test`: каждый тест
 * проверяет, что на странице не было нарушений CSP. `vite preview` отдаёт заголовки
 * из `security-headers.json` (vite.config.ts → `preview.headers`), то есть e2e идут
 * под той же CSP, что и production. Chromium сообщает о нарушении ошибкой в консоли
 * («Refused to … because it violates the following Content Security Policy directive»);
 * слушаем консоль всего контекста — так видны и страницы, открытые самим тестом.
 *
 * `cspViolations` — собранные нарушения; тест, который вызывает нарушение намеренно
 * (проверка самой защиты), очищает массив сам.
 */
export const test = base.extend<{ cspViolations: string[] }>({
  cspViolations: [
    async ({ context }, use) => {
      const violations: string[] = []
      context.on('console', (message) => {
        if (/Content Security Policy/i.test(message.text())) violations.push(message.text())
      })
      await use(violations)
      expect(violations, 'нарушения CSP на странице').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

/**
 * Ответ `GET /me` (схема `Me` контракта). Своя копия: сгенерированные типы импортируют
 * друг друга без расширений, а e2e проверяется в режиме Node (nodenext), где так нельзя.
 */
export type Me = {
  user: { id: string; email: string; name: string; timezone: string; emailVerified: boolean }
  family: { id: string; name: string; role: 'owner' | 'member'; memberCount: number }
}

export const API = '/api/v1'

export function meFixture(overrides: Partial<Me['user']> = {}): Me {
  return {
    user: {
      id: '01a1faf8-0000-7000-8000-000000000001',
      email: 'anna@example.com',
      name: 'Анна',
      timezone: 'Europe/Moscow',
      emailVerified: true,
      ...overrides,
    },
    family: {
      id: '01a1faf8-0000-7000-8000-000000000002',
      name: 'Семья',
      role: 'owner',
      memberCount: 1,
    },
  }
}

/** Ответ об ошибке в формате API (docs/api.md → «Ошибки»). */
export function problem(
  route: Route,
  status: number,
  code: string,
  options: {
    errors?: { field: string; code: string; message: string }[]
    retryAfter?: number
  } = {},
) {
  return route.fulfill({
    status,
    contentType: 'application/problem+json',
    headers: options.retryAfter !== undefined ? { 'Retry-After': String(options.retryAfter) } : {},
    body: JSON.stringify({
      type: 'about:blank',
      title: 'Error',
      status,
      code,
      ...(options.errors ? { errors: options.errors } : {}),
    }),
  })
}

/**
 * Счёт по умолчанию у вошедшего пользователя (схема `Account` контракта).
 * Нужен, чтобы главная показывала обычный экран, а не онбординг первого счёта.
 */
export const existingAccount = {
  id: '01a1faf8-0000-7000-8000-0000000000a1',
  name: 'Карта',
  type: 'card',
  currency: 'RUB',
  visibility: 'shared',
  initialBalance: 0,
  balance: 0,
  includeInTotal: true,
  color: null,
  sortOrder: 0,
  archivedAt: null,
  hasTransactions: false,
  // Остаток в рублях (базовой валюте): у рублёвого счёта равен `balance`. Меняешь `balance`
  // или валюту в своей копии — поменяй и его (иначе общий баланс на главной будет другим).
  baseBalance: 0 as number | null,
}

/**
 * Пользователь вошёл: `/me` отвечает профилем, а `GET /accounts` — одним счётом
 * (без счетов главная показывает онбординг, см. onboarding.spec.ts). Главной нужны и
 * остальные справочники: операций нет (`GET /transactions` — пустой список), категорий нет,
 * валюты и `defaults` — как у нового пользователя (форма быстрого ввода на desktop).
 * Свой мок, зарегистрированный позже, перекрывает этот: Playwright проверяет обработчики
 * с последнего добавленного. `me` может быть функцией — профиль, меняющийся по ходу теста.
 */
export async function mockSignedIn(page: Page, me: Me | (() => Me) = meFixture()) {
  await page.route(`**${API}/me`, (route) =>
    route.fulfill({ json: typeof me === 'function' ? me() : me }),
  )
  await page.route(`**${API}/accounts`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { items: [existingAccount] } })
      : route.fallback(),
  )
  await page.route(`**${API}/currencies`, (route) => route.fulfill({ json: currenciesFixture }))
  await page.route(`**${API}/categories`, (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: { items: [] } }) : route.fallback(),
  )
  // Лента с любыми параметрами (`?limit=10` у главной): адрес без учёта строки запроса.
  await page.route(
    (url) => url.pathname === `${API}/transactions`,
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { items: [], days: [] } })
        : route.fallback(),
  )
  await page.route(`**${API}/transactions/defaults`, (route) =>
    route.fulfill({ json: emptyDefaults }),
  )
}

/** `GET /transactions/defaults` нового пользователя: умных значений ещё нет. */
export const emptyDefaults = {
  expenseAccountId: null,
  incomeAccountId: null,
  transfer: null,
  frequentCategories: { expense: [], income: [] },
}

/** Пользователь не вошёл: `/me` отвечает 401. */
export async function mockSignedOut(page: Page) {
  await page.route(`**${API}/me`, (route) => problem(route, 401, 'unauthorized'))
}

// ——— Операции ———

/** Схема `Transaction` контракта (своя копия — см. комментарий к `Me`). */
export type Transaction = {
  id: string
  kind: 'expense' | 'income' | 'transfer' | 'adjustment'
  date: string
  accountId: string | null
  amount: number | null
  currency: string | null
  toAccountId: string | null
  toAmount: number | null
  toCurrency: string | null
  categoryId: string | null
  comment: string
  author: { id: string; name: string } | null
  counterparty: { id: string; name: string } | null
  editable: boolean
  createdAt: string
  updatedAt: string
}

/** Схема `Category` контракта. */
export type Category = {
  id: string
  kind: 'expense' | 'income'
  parentId: string | null
  name: string
  sortOrder: number
  archivedAt: string | null
}

let transactionSeq = 0

/**
 * Операция для моков. id растут с каждым вызовом (как uuidv7 — с моментом создания):
 * в ленте с одинаковой датой выше та, что создана позже.
 */
export function transaction(
  overrides: Partial<Transaction> & Pick<Transaction, 'date'>,
): Transaction {
  transactionSeq += 1
  return {
    id: `01a1faf8-0000-7000-9000-${String(transactionSeq).padStart(12, '0')}`,
    kind: 'expense',
    accountId: existingAccount.id,
    amount: 10_000,
    currency: 'RUB',
    toAccountId: null,
    toAmount: null,
    toCurrency: null,
    categoryId: null,
    comment: '',
    author: { id: meFixture().user.id, name: meFixture().user.name },
    counterparty: null,
    editable: true,
    createdAt: '2026-11-23T10:00:00Z',
    updatedAt: '2026-11-23T10:00:00Z',
    ...overrides,
  }
}

type CurrencyTotal = { currency: string; expense: number; income: number }

/** Итоги по валютам, как считает API: только расходы и доходы, по коду валюты. */
function totalsOf(items: Transaction[]): CurrencyTotal[] {
  const byCurrency = new Map<string, CurrencyTotal>()
  for (const item of items) {
    if ((item.kind !== 'expense' && item.kind !== 'income') || item.amount === null) continue
    const currency = item.currency!
    const total = byCurrency.get(currency) ?? { currency, expense: 0, income: 0 }
    total[item.kind] += item.amount
    byCurrency.set(currency, total)
  }
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency))
}

export type FeedMock = {
  /** Неудалённые операции — их меняют DELETE и restore. */
  transactions: Transaction[]
  /** Удалённые (мягко) — для restore. */
  deleted: Transaction[]
  /** Параметры запросов `GET /transactions` в порядке прихода. */
  listRequests: URLSearchParams[]
  /** Ключи запросов («DELETE /transactions/:id») в порядке прихода. */
  received: string[]
  /**
   * Ответить на следующий запрос с этим ключом своим обработчиком; `proceed` —
   * обычная обработка (например, после задержки).
   */
  failNext: Map<string, (route: Route, proceed: () => Promise<void>) => Promise<void>>
  /** Тела `PUT /transactions/{id}`. */
  updates: { id: string; body: Record<string, unknown> }[]
  /** Тела `POST /transactions` (дублирование через быстрый ввод). */
  created: Record<string, unknown>[]
}

/**
 * Подменить API ленты вместе со справочниками: `GET /accounts`, `/categories`, `/currencies`,
 * `/transactions` (фильтры, в т. ч. автор, курсор, итоги дней), `/transactions/summary`,
 * `defaults`, создание, правка, удаление и восстановление. Фильтры и итоги считаются так же,
 * как на сервере (docs/api.md → «Операции»), курсор — позиция последней строки, как в API.
 * Регистрировать после `mockSignedIn`: свой мок `GET /accounts` перекрывает умолчание.
 */
export async function mockFeedApi(
  page: Page,
  data: {
    transactions: Transaction[]
    accounts?: Record<string, unknown>[]
    categories?: Category[]
    pageSize?: number
  },
): Promise<FeedMock> {
  const api: FeedMock = {
    transactions: [...data.transactions],
    deleted: [],
    listRequests: [],
    received: [],
    failNext: new Map(),
    updates: [],
    created: [],
  }
  const categories = data.categories ?? []
  await page.route(`**${API}/currencies`, (route) => route.fulfill({ json: currenciesFixture }))
  const pageSize = data.pageSize ?? 50

  await page.route(`**${API}/accounts`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { items: data.accounts ?? [existingAccount] } })
      : route.fallback(),
  )
  await page.route(`**${API}/categories`, (route) => route.fulfill({ json: { items: categories } }))

  const matches = (params: URLSearchParams) => {
    const from = params.get('from')
    const to = params.get('to')
    const kinds = params.getAll('kind')
    const accounts = params.getAll('accountId')
    const ids = params.getAll('categoryId')
    const authors = params.getAll('authorId')
    // Категория верхнего уровня включает подкатегории.
    const withChildren = new Set([
      ...ids,
      ...categories.filter((c) => c.parentId && ids.includes(c.parentId)).map((c) => c.id),
    ])
    const q = (params.get('q') ?? '').trim().toLowerCase().replaceAll('ё', 'е')
    return (item: Transaction) =>
      (!from || item.date >= from) &&
      (!to || item.date <= to) &&
      (!kinds.length || kinds.includes(item.kind)) &&
      (!accounts.length ||
        accounts.includes(item.accountId ?? '') ||
        accounts.includes(item.toAccountId ?? '')) &&
      (!ids.length || withChildren.has(item.categoryId ?? '')) &&
      (!authors.length || authors.includes(item.author?.id ?? '')) &&
      (!q || item.comment.toLowerCase().replaceAll('ё', 'е').includes(q))
  }
  // Порядок ленты: дата ↓, затем id ↓.
  const sorted = (items: Transaction[]) =>
    [...items].sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.id < b.id ? 1 : -1,
    )

  await page.route(
    (url) => url.pathname.startsWith(`${API}/transactions`),
    async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      const path = url.pathname.slice(API.length)
      const key = `${request.method()} ${path.replace(/[0-9a-f-]{36}/, ':id')}`
      api.received.push(key)
      const id = path.split('/')[2]
      const proceed = () => respond(route, key, url.searchParams, id)
      const custom = api.failNext.get(key)
      api.failNext.delete(key)
      return custom ? custom(route, proceed) : proceed()
    },
  )

  async function respond(route: Route, key: string, params: URLSearchParams, id: string) {
    switch (key) {
      case 'GET /transactions': {
        api.listRequests.push(params)
        const all = sorted(api.transactions.filter(matches(params)))
        // Курсор — как в API: позиция последней строки страницы («дата|id» в base64url),
        // а не смещение. Удаление строки с прошлой страницы не сдвигает следующую.
        const cursor = params.get('cursor')
        const after = cursor ? Buffer.from(cursor, 'base64url').toString().split('|') : null
        const rest = after
          ? all.filter((i) => i.date < after[0] || (i.date === after[0] && i.id < after[1]))
          : all
        const items = rest.slice(0, pageSize)
        const last = items.at(-1)
        const dates = [...new Set(items.map((i) => i.date))]
        return route.fulfill({
          json: {
            items,
            ...(rest.length > pageSize && last
              ? { nextCursor: Buffer.from(`${last.date}|${last.id}`).toString('base64url') }
              : {}),
            days: dates.map((date) => ({
              date,
              totals: totalsOf(all.filter((i) => i.date === date)),
            })),
          },
        })
      }
      case 'GET /transactions/summary':
        return route.fulfill({
          json: { totals: totalsOf(api.transactions.filter(matches(params))) },
        })
      case 'DELETE /transactions/:id': {
        const found = api.transactions.find((i) => i.id === id)
        if (!found) return problem(route, 404, 'not_found')
        api.transactions = api.transactions.filter((i) => i.id !== id)
        api.deleted.push(found)
        return route.fulfill({ status: 204 })
      }
      case 'POST /transactions/:id/restore': {
        const found = api.deleted.find((i) => i.id === id)
        if (!found) return problem(route, 404, 'not_found')
        api.deleted = api.deleted.filter((i) => i.id !== id)
        api.transactions.push(found)
        return route.fulfill({ json: found })
      }
      case 'GET /transactions/defaults':
        return route.fulfill({
          json: {
            expenseAccountId: null,
            incomeAccountId: null,
            transfer: null,
            frequentCategories: { expense: [], income: [] },
          },
        })
      case 'PUT /transactions/:id': {
        const index = api.transactions.findIndex((i) => i.id === id)
        if (index === -1) return problem(route, 404, 'not_found')
        const body = route.request().postDataJSON()
        api.updates.push({ id, body })
        const updated = { ...api.transactions[index], ...fromBody(body) }
        api.transactions[index] = updated
        return route.fulfill({ json: updated })
      }
      case 'POST /transactions': {
        const body = route.request().postDataJSON()
        api.created.push(body)
        const created = transaction({ ...fromBody(body), date: body.date })
        api.transactions.push(created)
        return route.fulfill({ status: 201, json: created })
      }
    }
    return problem(route, 404, 'not_found')
  }

  /** Поля операции из тела `POST`/`PUT` — валюты по счетам, как на сервере. */
  function fromBody(body: Record<string, unknown>): Partial<Transaction> {
    const currencyOf = (accountId: unknown) =>
      ((data.accounts ?? [existingAccount]).find((a) => a.id === accountId)?.currency as string) ??
      null
    const transfer = body.kind === 'transfer'
    return {
      kind: body.kind as Transaction['kind'],
      date: body.date as string,
      accountId: body.accountId as string,
      amount: body.amount as number,
      currency: currencyOf(body.accountId),
      toAccountId: transfer ? (body.toAccountId as string) : null,
      toAmount: transfer ? ((body.toAmount ?? body.amount) as number) : null,
      toCurrency: transfer ? currencyOf(body.toAccountId) : null,
      categoryId: transfer ? null : ((body.categoryId as string) ?? null),
      comment: (body.comment as string) ?? '',
    }
  }
  return api
}

/** Дождаться шрифта Inter: скриншот с системным шрифтом дал бы нестабильный эталон. */
export async function fontsReady(page: Page) {
  await page.evaluate(() => document.fonts.ready)
}

/**
 * Нарушения axe на странице. `disableRules` — только для известных проблем библиотеки,
 * с комментарием в тесте, почему правило отключено.
 */
export async function expectNoAxeViolations(page: Page, options: { disableRules?: string[] } = {}) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .disableRules(options.disableRules ?? [])
    .analyze()
  // Список нарушений в сообщении об ошибке понятнее, чем «expected 2 to be 0».
  expect(
    results.violations.map(
      (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join('; ')})`,
    ),
  ).toEqual([])
}

/** На сколько пикселей страница шире экрана (0 — горизонтального скролла нет). */
export function horizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

/**
 * Увеличенный системный шрифт (ux.md, раздел 6: до 200 % без поломки вёрстки).
 * `percent` — для промежуточных размеров (пороги режима крупного шрифта, global.css).
 */
export async function enlargeFont(page: Page, percent = 200) {
  await page.addStyleTag({ content: `html { font-size: ${percent}% }` })
  await fontsReady(page)
}

/** Справочник валют (`GET /currencies`). */
export const currenciesFixture = {
  items: [
    { code: 'RUB', name: 'Российский рубль', symbol: '₽', minorUnits: 2 },
    { code: 'USD', name: 'Доллар США', symbol: '$', minorUnits: 2 },
  ],
}

export type MockTransactionsApi = {
  accounts: Record<string, unknown>[]
  categories: Record<string, unknown>[]
  defaults: Record<string, unknown>
  /** Тела запросов `POST /transactions`. */
  created: Record<string, unknown>[]
  /** Id из `DELETE /transactions/{id}`. */
  deleted: string[]
  /** Ответить на следующий `POST /transactions` этим обработчиком. */
  failCreate: ((route: Route) => Promise<void>) | null
  /** Ответить на следующий `DELETE /transactions/{id}` этим обработчиком. */
  failDelete: ((route: Route) => Promise<void>) | null
  /** Задержка ответа `POST /transactions`, мс. */
  createDelay: number
  /** Задержка ответа `GET /transactions/defaults`, мс (скелетон формы). */
  defaultsDelay: number
}

/**
 * Данные быстрого ввода: счета, категории, валюты, `defaults`, создание и удаление операций.
 * Обработчики читают поля `api` при каждом запросе — их можно менять по ходу теста.
 * Вызывать после `mockSignedIn`: свой мок `GET /accounts` перекрывает умолчательный.
 */
export async function mockTransactionsApi(
  page: Page,
  init: Partial<Pick<MockTransactionsApi, 'accounts' | 'categories' | 'defaults'>> = {},
): Promise<MockTransactionsApi> {
  const api: MockTransactionsApi = {
    accounts: init.accounts ?? [existingAccount],
    categories: init.categories ?? [],
    defaults: init.defaults ?? {
      expenseAccountId: null,
      incomeAccountId: null,
      transfer: null,
      frequentCategories: { expense: [], income: [] },
    },
    created: [],
    deleted: [],
    failCreate: null,
    failDelete: null,
    createDelay: 0,
    defaultsDelay: 0,
  }
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  let seq = 0
  await page.route(`**${API}/currencies`, (route) => route.fulfill({ json: currenciesFixture }))
  await page.route(`**${API}/accounts`, (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { items: api.accounts } })
      : route.fallback(),
  )
  await page.route(`**${API}/categories`, (route) =>
    route.fulfill({ json: { items: api.categories } }),
  )
  await page.route(`**${API}/transactions/defaults`, async (route) => {
    if (api.defaultsDelay) await wait(api.defaultsDelay)
    return route.fulfill({ json: api.defaults })
  })
  await page.route(`**${API}/transactions`, async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fulfill({ json: { items: [], days: [] } })
    if (api.failCreate) {
      const fail = api.failCreate
      api.failCreate = null
      return fail(route)
    }
    const body = request.postDataJSON()
    api.created.push(body)
    if (api.createDelay) await wait(api.createDelay)
    seq += 1
    const currencyOf = (id: unknown) =>
      (api.accounts.find((a) => a.id === id)?.currency as string | undefined) ?? null
    return route.fulfill({
      status: 201,
      json: {
        id: `01a1faf8-0000-7000-8000-${String(seq).padStart(12, '0')}`,
        kind: body.kind,
        date: body.date,
        accountId: body.accountId,
        amount: body.amount,
        currency: currencyOf(body.accountId),
        toAccountId: body.toAccountId ?? null,
        toAmount: body.toAmount ?? (body.toAccountId ? body.amount : null),
        toCurrency: body.toAccountId ? currencyOf(body.toAccountId) : null,
        categoryId: body.categoryId ?? null,
        comment: body.comment ?? '',
        author: { id: meFixture().user.id, name: meFixture().user.name },
        counterparty: null,
        editable: true,
        createdAt: '2026-11-23T10:00:00Z',
        updatedAt: '2026-11-23T10:00:00Z',
      },
    })
  })
  await page.route(`**${API}/transactions/*-*`, async (route) => {
    if (route.request().method() !== 'DELETE') return problem(route, 404, 'not_found')
    if (api.failDelete) {
      const fail = api.failDelete
      api.failDelete = null
      return fail(route)
    }
    api.deleted.push(new URL(route.request().url()).pathname.split('/').pop()!)
    return route.fulfill({ status: 204 })
  })
  return api
}

/**
 * Ошибки вида «ResizeObserver loop…» (техдолг №36): браузер сообщает о них событием
 * `error` на window, в `pageerror` Playwright они не попадают. Вызывать до `goto`.
 */
export async function collectWindowErrors(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const w = window as Window & { __errors?: string[] }
    w.__errors = []
    window.addEventListener('error', (event) => w.__errors!.push(event.message))
  })
  return () => page.evaluate(() => (window as Window & { __errors?: string[] }).__errors ?? [])
}

// ——— Отчёты ———

/** Ответ `GET /reports/categories` (схема `CategoryReport` контракта). */
export type CategoryReportBody = {
  currency: string
  total: number
  items: { categoryId: string; amount: number }[]
  missingRates: string[]
}

/** Ответ `GET /reports/monthly` (схема `MonthlyReport` контракта). */
export type MonthlyReportBody = {
  currency: string
  items: { month: string; expense: number; income: number }[]
  missingRates: string[]
}

/** Ответ `GET /reports/balance` (схема `BalanceReport` контракта). */
export type BalanceReportBody = {
  currency: string
  step: 'day' | 'week' | 'month'
  items: { date: string; balance: number }[]
  missingRates: string[]
}

export type ReportsMock = {
  /** Параметры запросов `GET /reports/categories` в порядке прихода. */
  requests: URLSearchParams[]
  /** То же для `GET /reports/monthly` и `GET /reports/balance`. */
  monthlyRequests: URLSearchParams[]
  balanceRequests: URLSearchParams[]
  /** Ответить на следующие запросы отчётов своими обработчиками (ошибка, задержка). */
  failNext: ((route: Route) => Promise<void>)[]
}

/**
 * Подменить отчёты: `GET /reports/categories` (ответ выбирает `respond` по параметрам
 * запроса — вид, период, счета; так отдельно задаются текущий и предыдущий для сравнения
 * периоды), `GET /reports/monthly` (`monthly`) и `GET /reports/balance` (`balance`).
 * Отчёт без обработчика — пустой. Справочники (`/accounts`, `/categories`) — свои, если
 * переданы. Регистрировать после `mockSignedIn`: свои моки перекрывают умолчания.
 */
export async function mockReportsApi(
  page: Page,
  data: {
    respond?: (params: URLSearchParams) => CategoryReportBody
    monthly?: (params: URLSearchParams) => MonthlyReportBody
    balance?: (params: URLSearchParams) => BalanceReportBody
    accounts?: Record<string, unknown>[]
    categories?: Category[]
  },
): Promise<ReportsMock> {
  const api: ReportsMock = { requests: [], monthlyRequests: [], balanceRequests: [], failNext: [] }
  const report = <T>(
    path: string,
    requests: URLSearchParams[],
    respond: (params: URLSearchParams) => T,
  ) =>
    page.route(
      (url) => url.pathname === `${API}/reports/${path}`,
      (route) => {
        const params = new URL(route.request().url()).searchParams
        requests.push(params)
        const fail = api.failNext.shift()
        if (fail) return fail(route)
        return route.fulfill({ json: respond(params) })
      },
    )
  if (data.accounts) {
    const items = data.accounts
    await page.route(`**${API}/accounts`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { items } }) : route.fallback(),
    )
  }
  if (data.categories) {
    const items = data.categories
    await page.route(`**${API}/categories`, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ json: { items } }) : route.fallback(),
    )
  }
  await report('categories', api.requests, data.respond ?? (() => emptyCategoryReport))
  await report('monthly', api.monthlyRequests, data.monthly ?? emptyMonthlyReport)
  await report('balance', api.balanceRequests, data.balance ?? emptyBalanceReport)
  return api
}

/** Месяцы периода `from`–`to` (первые числа) — как строки отчёта по месяцам. */
export function monthsOf(params: URLSearchParams): string[] {
  const from = params.get('from')!
  const to = params.get('to')!
  const months: string[] = []
  let [year, month] = from.split('-').map(Number)
  while (`${year}-${String(month).padStart(2, '0')}` <= to.slice(0, 7)) {
    months.push(`${year}-${String(month).padStart(2, '0')}-01`)
    month++
    if (month > 12) {
      month = 1
      year++
    }
  }
  return months
}

/** Отчёт по месяцам без операций: все месяцы периода с нулями (как отдаёт API). */
export function emptyMonthlyReport(params: URLSearchParams): MonthlyReportBody {
  return {
    currency: 'RUB',
    items: monthsOf(params).map((month) => ({ month, expense: 0, income: 0 })),
    missingRates: [],
  }
}

/** Баланс без счетов: одна точка — конец периода, ноль. */
export function emptyBalanceReport(params: URLSearchParams): BalanceReportBody {
  return {
    currency: 'RUB',
    step: 'month',
    items: [{ date: params.get('to')!, balance: 0 }],
    missingRates: [],
  }
}

/** Отчёт без операций. */
export const emptyCategoryReport: CategoryReportBody = {
  currency: 'RUB',
  total: 0,
  items: [],
  missingRates: [],
}

// ——— Семья и приглашения ———

/** Участник семьи (схема `FamilyMember` контракта). */
export type FamilyMember = {
  userId: string
  name: string
  email: string
  role: 'owner' | 'member'
  joinedAt: string
}

/** Действующее приглашение (схема `FamilyInvite`). */
export type FamilyInvite = {
  id: string
  createdBy: { id: string; name: string } | null
  createdAt: string
  expiresAt: string
}

/** Второй участник семьи по умолчанию. */
export const ivan: FamilyMember = {
  userId: '01a1faf8-0000-7000-8000-0000000000b1',
  name: 'Иван',
  email: 'ivan@example.com',
  role: 'member',
  joinedAt: '2026-11-10T10:00:00Z',
}

/** Текущий пользователь (`meFixture`) как участник семьи. */
export function meAsMember(role: FamilyMember['role'] = 'owner'): FamilyMember {
  const { user } = meFixture()
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role,
    joinedAt: '2026-11-01T10:00:00Z',
  }
}

/**
 * `GET /family/members` — сам пользователь (`meFixture`, владелец) и Иван: фильтр
 * «Чьи операции» в ленте и отчётах при `memberCount > 1`.
 */
export async function mockFamilyMembers(
  page: Page,
  members: FamilyMember[] = [meAsMember(), ivan],
) {
  await page.route(`**${API}/family/members`, (route) =>
    route.fulfill({ json: { items: members } }),
  )
}

/** Токен приглашения в адресе `/invite?token=…` по умолчанию. */
export const INVITE_TOKEN = 'invite-token-0123456789abcdef'

type FamilyHandlerKey =
  'role' | 'remove' | 'leave' | 'createInvite' | 'revoke' | 'preview' | 'accept' | 'register'

export type FamilyMock = {
  /** Ответ `GET /me`; меняется после выхода, исключения, принятия приглашения. */
  me: Me
  members: FamilyMember[]
  invites: FamilyInvite[]
  /** Запросы к семье и приглашениям: метод, путь без `/api/v1`, тело. */
  requests: { method: string; path: string; body: unknown }[]
  /** Сколько раз запрашивали `GET /me`. */
  meRequests: number
  /** Ответить на следующий запрос этим обработчиком (вместо успеха); снимается после. */
  fail: Partial<Record<FamilyHandlerKey, (route: Route) => Promise<void>>>
  /** Задержка ответа, мс (двойной щелчок, индикатор). */
  delay: Partial<Record<FamilyHandlerKey, number>>
  /** Ответ `POST /invites/preview`. */
  preview: { familyName: string; invitedBy: string | null; expiresAt: string }
}

/**
 * Семья и приглашения: участники с ролями, исключение, выход, приглашения (создание, список,
 * отзыв), публичный просмотр приглашения, принятие и регистрация по приглашению. Ставит
 * и `mockSignedIn` (`/me` — из `api.me`); для гостя — `signedIn: false` (`/me` — 401, пока
 * не прошла регистрация). Обработчики читают поля `api` при каждом запросе.
 */
export async function mockFamilyApi(
  page: Page,
  init: {
    me?: Me
    members?: FamilyMember[]
    invites?: FamilyInvite[]
    signedIn?: boolean
  } = {},
): Promise<FamilyMock> {
  const members = init.members ?? [meAsMember('owner'), ivan]
  const baseMe = init.me ?? meFixture()
  const self = members.find((m) => m.userId === baseMe.user.id)
  let signedIn = init.signedIn !== false
  const api: FamilyMock = {
    me: {
      ...baseMe,
      family: {
        ...baseMe.family,
        role: self?.role ?? baseMe.family.role,
        memberCount: members.length,
      },
    },
    members,
    invites: init.invites ?? [],
    requests: [],
    meRequests: 0,
    fail: {},
    delay: {},
    preview: { familyName: 'Семья', invitedBy: 'Анна', expiresAt: '2026-12-11T10:00:00Z' },
  }
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  const handle = async (key: FamilyHandlerKey, route: Route) => {
    const request = route.request()
    api.requests.push({
      method: request.method(),
      path: new URL(request.url()).pathname.replace(API, ''),
      body: request.postData() ? request.postDataJSON() : null,
    })
    if (api.delay[key]) await wait(api.delay[key]!)
    const fail = api.fail[key]
    delete api.fail[key]
    return fail
  }
  // Семья после выхода или исключения: новая, пустая, пользователь в ней — владелец.
  const ownFamily = (): Me => ({
    user: api.me.user,
    family: {
      id: '01a1faf8-0000-7000-8000-0000000000f2',
      name: 'Семья',
      role: 'owner',
      memberCount: 1,
    },
  })

  await mockSignedIn(page, () => api.me)
  // После mockSignedIn: последний добавленный обработчик проверяется первым.
  await page.route(`**${API}/me`, (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    api.meRequests += 1
    return signedIn ? route.fulfill({ json: api.me }) : problem(route, 401, 'unauthorized')
  })
  await page.route(`**${API}/family/members`, (route) =>
    route.fulfill({ json: { items: api.members } }),
  )
  await page.route(`**${API}/family/members/*/role`, async (route) => {
    const fail = await handle('role', route)
    if (fail) return fail(route)
    const id = new URL(route.request().url()).pathname.split('/').at(-2)
    const { role } = route.request().postDataJSON() as { role: FamilyMember['role'] }
    const member = api.members.find((m) => m.userId === id)
    if (!member) return problem(route, 404, 'not_found')
    api.members = api.members.map((m) => (m.userId === id ? { ...m, role } : m))
    if (id === api.me.user.id) api.me = { ...api.me, family: { ...api.me.family, role } }
    return route.fulfill({ json: { ...member, role } })
  })
  await page.route(`**${API}/family/members/*-*`, async (route) => {
    if (route.request().method() !== 'DELETE') return route.fallback()
    const fail = await handle('remove', route)
    if (fail) return fail(route)
    const id = new URL(route.request().url()).pathname.split('/').pop()
    if (!api.members.some((m) => m.userId === id)) return problem(route, 404, 'not_found')
    api.members = api.members.filter((m) => m.userId !== id)
    api.me = { ...api.me, family: { ...api.me.family, memberCount: api.members.length } }
    return route.fulfill({ status: 204 })
  })
  await page.route(`**${API}/family/leave`, async (route) => {
    const fail = await handle('leave', route)
    if (fail) return fail(route)
    api.me = ownFamily()
    api.members = [meAsMember('owner')]
    return route.fulfill({ json: api.me })
  })
  let inviteSeq = 0
  await page.route(`**${API}/family/invites`, async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: { items: api.invites } })
    const fail = await handle('createInvite', route)
    if (fail) return fail(route)
    inviteSeq += 1
    const id = `01a1faf8-0000-7000-8000-0000000001${String(inviteSeq).padStart(2, '0')}`
    const expiresAt = '2026-12-11T10:00:00Z'
    api.invites = [
      ...api.invites,
      {
        id,
        createdBy: { id: api.me.user.id, name: api.me.user.name },
        createdAt: '2026-12-04T10:00:00Z',
        expiresAt,
      },
    ]
    return route.fulfill({
      status: 201,
      json: { id, url: `http://localhost:5173/invite#token=new-token-${inviteSeq}`, expiresAt },
    })
  })
  await page.route(`**${API}/family/invites/*`, async (route) => {
    const fail = await handle('revoke', route)
    if (fail) return fail(route)
    const id = new URL(route.request().url()).pathname.split('/').pop()
    api.invites = api.invites.filter((i) => i.id !== id)
    return route.fulfill({ status: 204 })
  })
  await page.route(`**${API}/invites/preview`, async (route) => {
    const fail = await handle('preview', route)
    if (fail) return fail(route)
    return route.fulfill({ json: api.preview })
  })
  await page.route(`**${API}/invites/accept`, async (route) => {
    const fail = await handle('accept', route)
    if (fail) return fail(route)
    api.me = {
      user: api.me.user,
      family: {
        id: '01a1faf8-0000-7000-8000-0000000000f3',
        name: api.preview.familyName,
        role: 'member',
        memberCount: 2,
      },
    }
    return route.fulfill({ json: api.me })
  })
  await page.route(`**${API}/auth/register`, async (route) => {
    const fail = await handle('register', route)
    if (fail) return fail(route)
    const body = route.request().postDataJSON() as { name: string; email: string }
    api.me = {
      user: {
        id: '01a1faf8-0000-7000-8000-0000000000c1',
        email: body.email,
        name: body.name,
        timezone: 'Europe/Moscow',
        emailVerified: false,
      },
      family: {
        id: '01a1faf8-0000-7000-8000-0000000000f3',
        name: api.preview.familyName,
        role: 'member',
        memberCount: 2,
      },
    }
    signedIn = true
    return route.fulfill({ status: 201, json: api.me })
  })
  await page.route(`**${API}/auth/login`, async (route) => {
    api.requests.push({
      method: 'POST',
      path: '/auth/login',
      body: route.request().postDataJSON(),
    })
    signedIn = true
    return route.fulfill({ json: api.me })
  })
  return api
}
