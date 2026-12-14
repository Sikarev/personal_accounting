# CLAUDE.md

SaaS «Домашняя бухгалтерия»: учёт личных и семейных финансов. Монорепо: `api/` (Go), `web/` (React), `docs/`.

## Прочитай перед работой

| Документ | Когда |
|---|---|
| [docs/handoff.md](docs/handoff.md) | всегда — текущее состояние, принятые решения, техдолг, следующие задачи |
| [docs/requirements.md](docs/requirements.md) | всегда — что и зачем строим, приоритеты P0/P1 |
| [docs/data-model.md](docs/data-model.md) | любая работа с БД, API, видимостью данных |
| [docs/api.md](docs/api.md) | любая работа с API: соглашения, ошибки, проверка запросов, как добавить эндпоинт |
| [docs/ux.md](docs/ux.md) | **любая** работа с интерфейсом — правила обязательны |
| [docs/roadmap.md](docs/roadmap.md) | что делается на текущем этапе |
| [docs/web-structure.md](docs/web-structure.md) | любая работа с web — карта `web/src`, готовые компоненты и помощники |
| [docs/performance.md](docs/performance.md) | работа с загрузкой, бандлом, шрифтом, ленивыми чанками — замеры Lighthouse и INP, как повторить |
| [docs/load-testing.md](docs/load-testing.md) | нагрузочная проверка API: как запускать, результаты, выводы по индексам и памяти |
| [docs/history.md](docs/history.md) | только если задача продолжает область прошлого этапа — итоги веток и решения этапов 0–4 |

Читай разделы, которые относятся к задаче (их называет постановка), а не документы целиком.

Если задача противоречит документации — не выбирай молча, сообщи о противоречии в отчёте.

## Команды

Windows, shell — Git Bash / PowerShell. Postgres для разработки и тестов и Mailpit (письма API, http://localhost:8025): `docker compose up -d` из корня.

```bash
# api/
go build ./...
go vet ./...
gofmt -l .                    # должно быть пусто
go generate ./...             # openapi.yaml → internal/oapi, queries/*.sql → internal/db/dbgen; результат коммитится
go test ./...                 # реальный Postgres: временная БД на пакет (TEST_DATABASE_URL)
go mod tidy -diff             # должно быть пусто (go.mod/go.sum актуальны); go mod verify — целостность модулей
go run golang.org/x/vuln/cmd/govulncheck@v1.10.0 ./...   # известные уязвимости, достижимые из кода; версию менять вместе с api.yml
go run ./cmd/migrate up
go run ./cmd/rates sync       # разовая догрузка курсов ЦБ РФ в exchange_rates (API делает это и сам, в фоне)
go run ./cmd/devseed -api http://localhost:8093   # тестовый пользователь с данными через запущенный API, печатает логин и cookie; -ops N, -days N, -seed
go run ./cmd/devseed -cleanup # удалить всех devseed-%@example.com и их семьи
go run ./cmd/loadtest -api http://localhost:8102 -users a@example.com,b@example.com   # p50/p95/p99 типовых запросов; -n, -c 1,10, -only; -logins N — волна входов (docs/load-testing.md)
go test -tags load -run TestCleanLargeTail -v ./internal/cleanup   # замер чистки на хвосте в сотни тысяч строк (~1 мин)
go run ./cmd/api              # http://localhost:8080, APP_ENV=production — JSON-логи и Secure-cookie
                              # COOKIE_SECURE, TRUSTED_PROXIES, CSRF_TRUSTED_ORIGINS — см. README

# web/ — только pnpm, не npm/yarn
pnpm install
pnpm dev                      # http://localhost:5173, /api проксируется на :8080 (другой адрес — API_PROXY_TARGET, см. README)
pnpm build                    # tsc -b + vite build
pnpm check:bundle             # после pnpm build: JS первой загрузки ≤ 250 КБ gzip (ux.md §8), в CI — тоже
pnpm perf                     # Lighthouse по экранам + INP быстрого ввода (нужны API с devseed и pnpm preview — docs/performance.md)
python scripts/subset-font.py # шрифт src/app/fonts/ (inter-latin/inter-cyrillic.woff2 + inter.css) из Inter (нужен fonttools, см. README «Шрифт»); результат коммитится
pnpm typecheck                # только tsc -b
pnpm generate:api             # ../api/openapi.yaml → src/shared/api/generated (orval); результат коммитится
pnpm generate:icons           # public/favicon.svg → PNG-иконки PWA (Chromium от Playwright); результат коммитится
pnpm preview                  # после pnpm build: production-сборка с service worker (PWA), http://localhost:4173
pnpm lint                     # oxlint
pnpm format                   # prettier --write; format:check — проверка без записи (CI)
pnpm test                     # vitest: юнит-тесты форматтеров (src/**/*.test.ts)
pnpm storybook                # http://localhost:6006, витрина компонентов; build-storybook — сборка
pnpm exec playwright install chromium   # один раз перед e2e
pnpm test:e2e                 # Playwright: скриншоты (@visual) + axe (@a11y), 375/1280 × светлая/тёмная
pnpm test:a11y                # только @a11y: сценарии экранов и axe; в CI — они же, но только светлая тема и без сравнения скриншотов
pnpm test:e2e:update          # переснять эталоны скриншотов после намеренного изменения UI
```

```bash
# deploy/ — демо-стенд на своём сервере (README, «Демо-стенд»). Пуш в main выкладывает сам, после проверок
# (.github/workflows/deploy.yml); вручную — из корня в Git Bash:
bash deploy/deploy.sh root@СЕРВЕР        # собрать образы, передать по SSH, запустить; с тегом вторым аргументом — вернуть версию
```

Playwright сам собирает приложение и поднимает `vite preview` на :4180; service worker в тестах заблокирован (`serviceWorkers: 'block'`), кроме `pwa.spec.ts`; порт меняется переменной `E2E_PORT` (например, `E2E_PORT=4181 pnpm test:e2e` в соседнем worktree). Чужой сервер на этом порту не переиспользуется — тест упадёт с ошибкой «порт занят», а не проверит чужую сборку. Эталоны скриншотов (`web/e2e/*-snapshots/*-win32.png`) сняты на Windows: рендеринг шрифтов зависит от ОС, поэтому в CI (Linux, `.github/workflows/e2e.yml`) запускаются только `@a11y`-тесты и только в светлой теме; выкладка этот прогон не ждёт — тёмная тема и скриншоты держатся на локальном полном прогоне. Меняешь UI — переснимай эталоны локально и смотри диф глазами. Сравнение строгое: `maxDiffPixels: 0` и `threshold: 0.005` (порог цвета пикселя; при умолчании Playwright 0.2 устаревшие эталоны проходили) — см. комментарий в `playwright.config.ts`.

**Вывод команд — коротко** (он целиком попадает в контекст агента):
- `go test ./...` без `-v`; подробности — только по упавшему пакету (`-run`);
- e2e — `pnpm test:e2e --reporter=line`; при падении смотреть только упавшие тесты и их диф;
- из `pnpm build` нужны только размеры первой загрузки и затронутых чанков — фильтруй `grep`.

**e2e — полный прогон один раз, перед отчётом.** Во время работы — только затронутые спеки (`pnpm exec playwright test reports --reporter=line`). `--repeat-each` — только при подозрении на нестабильность.

Если добавляешь команду (тесты, генерация, Storybook) — допиши её сюда.

## Соглашения

### Общие
- Интерфейс, документация, комментарии в коде и сообщения коммитов — на русском. Идентификаторы — на английском.
- Комментарии объясняют «почему» и неочевидные идиомы (автор осваивает Go — короткие пояснения к идиомам уместны), а не пересказывают код.
- Не добавляй зависимость, если задачу решает пара десятков строк. Новую зависимость упомяни в отчёте с причиной.
- Изменил поведение, команды или структуру — обнови README/документацию в том же изменении.

### Бэкенд (Go)
- Деньги — `int64` в минимальных единицах валюты. Никаких `float`.
- Каждый запрос к доменным таблицам фильтруется по `family_id`. Изоляция семей и видимость личных счетов покрываются тестами.
- Зависимости передаются явно (конструкторы/замыкания), без глобального состояния.
- Миграции — только новые файлы через `go run ./cmd/migrate create <name> sql`; применённые миграции не редактируем. У каждой миграции рабочий `Down`.
- Тесты, которым нужна БД, работают с реальным Postgres, не с моками.

### Фронтенд
- Перед любой работой с UI — [docs/ux.md](docs/ux.md). Экран готов только по чек-листу из раздела 9.
- Цвета, отступы, размеры — только токены темы Mantine. Суммы — только через компонент `Money`, тексты — только из файлов локализации.
- Стиль кода: без точек с запятой, одинарные кавычки — следит Prettier (`pnpm format`).
- Структура `web/src` — подробно в [docs/web-structure.md](docs/web-structure.md) (читать при работе с web: там перечислены готовые компоненты и помощники). Кратко: `app/` — оболочка и маршруты; `pages/` — экраны (лениво через `lazy()` в `App.tsx`); `widgets/` — готовые блоки поверх нескольких фич (`quick-add`); `features/` — действия, нужные нескольким экранам (`transactions`, `accounts`, `onboarding`, `auth`, `family`, `export`); `entities/` — предметная область: вид и правила счёта, категории, операции, семьи, сессии; `shared/ui` — базовые компоненты с историями Storybook; `shared/navigation` — адреса экранов; `shared/lib` — форматтеры, хуки, чистая логика с `*.test.ts`; `shared/i18n` — словарь `ru.ts` и `useT()`; `shared/api` — сгенерированный клиент (`generated/`, руками не править), `ApiError`/`NetworkError`, `createQueryClient()`; `theme.ts` — токены.
- **Слои** `app → pages → widgets → features → entities → shared`: импорт только вправо, соседние папки одного слоя друг о друге не знают. **Один файл — один компонент**, внутренние — в `components/` рядом; папка — `ui/`, `hooks/`, `model/`, импорты за её пределы — через `@/`. И то и другое проверяет `pnpm lint`. Правила, исключения и куда класть новое — [docs/web-structure.md](docs/web-structure.md), «Слои» и «Как раскладывать папку».
- Запросы к API — только через сгенерированные хуки (`useListCurrencies()` и т. п.; лента — ещё и `useListTransactionsInfinite`, включён в `orval.config.ts` → `override.operations`), не через `fetch` (исключения — служебный `/healthz` вне контракта и скачивание файлов экспорта: `downloadFile` в `shared/api/download.ts` — `fetch` в `Blob` с адресом из сгенерированного `get…Url(params)`, потому что мутатор orval ждёт JSON, а ссылка `<a download>` скачала бы ошибку 401/429 файлом; вызывать через `useDownload()` из `features/export`). Новый эндпоинт: контракт → `pnpm generate:api` → хук готов.
- Ошибки API в хуках: `ApiError` (сервер ответил не 2xx: `status`, `code`, `detail`, `fieldErrors`, `requestId`, `retryAfterSeconds`) или `NetworkError` (ответа нет). Текст пользователю — `apiErrorText(error, t)`: по `code`, неизвестный код — по `status`; `detail` не показывается. Ошибки полей формы — `form.setErrors(fieldErrorTexts(error, t, overrides))`: текст по коду нарушения из словаря, а не `message` сервера.
- Вход: источник правды — `GET /me` в кэше (`useGetMe()`). 401 на любом запросе (кроме `invalid_credentials`) сбрасывает кэш и ведёт на `/login?next=…`; на публичных страницах (`isPublicPath` в `shared/navigation/paths.ts`) — нет. Новый публичный маршрут добавляется и в `isPublicPath`. `next` — только через `safeNextPath` (защита от open redirect).
- `QueryClient`: 4xx не повторяются, сеть и 5xx — один повтор; `staleTime` 30 с; обновление при возврате во вкладку включено; мутации не повторяются.
- Стили компонентов — CSS-модули рядом с компонентом; в них только `var(--mantine-*)` и `var(--app-*)`. Стили Mantine подключены слоем (`styles.layer.css`), поэтому модули перекрывают их без `!important`.
- Тосты: на mobile — сверху по центру (снизу их закрывала бы клавиатура), на desktop — справа внизу (`ThemeProviders`). На mobile при открытом `ResponsiveSheet` со шапкой у верха экрана тосты опускаются ниже шапки — заголовок и крестик окна не закрыты (`toastOffset.ts`). Показ — `notifications.show` (или `notifyWithUndo`); доступность всех тостов задана в `theme.components.Notification`: имя крестика «Закрыть», зона касания 44 px, текст под `title` — цветом `dimmed` (AA в обеих темах). Свой `closeButtonProps` в вызове заменяет тематический целиком — тогда `aria-label` обязателен; цвет текста и размеры кнопок в тосте не переопределять.
- Мобильная раскладка — `useMobileLayout()` / `MOBILE_LAYOUT_QUERY`: ширина < `sm` **или** телефон в альбомной ориентации (`max-height: 30em` и `pointer: coarse`). Это единый источник для оболочки, тостов и `ResponsiveSheet`; брейкпоинты Mantine (`hiddenFrom`, `@mixin smaller-than`) для переключения mobile/desktop не используем — они не знают про альбомную ориентацию.
- **Без инлайн-скриптов** (`<script>` с кодом в `index.html`, `dangerouslySetInnerHTML` со скриптом, `ColorSchemeScript` Mantine, обработчики `on*=` в разметке): CSP статики — `script-src 'self'` (`web/security-headers.json`). Нужен код до бандла — отдельным файлом в `public/`, как `theme-init.js`. Новый внешний источник (шрифт, картинка, API другого origin) — только с правкой CSP и её обоснованием в README.
- **e2e идут под CSP:** `vite preview` отдаёт заголовки из `security-headers.json`, а `test` из `e2e/support.ts` валит тест при нарушении CSP в консоли. Поэтому `test`/`expect` в спеках импортируются из `./support.ts`, а не из `@playwright/test`.
- Одноразовые токены из ссылок (`#token=`, старые `?token=`) — только через `useLinkToken` (`shared/lib/linkToken.ts`): токен сразу убирается из адреса и уходит на сервер только в теле `POST`. В адрес (path, query) токен не кладём ни на каком шаге.
- Глобальные правки поверх Mantine — только в `app/global.css` (цвет кольца фокуса, кольцо фокуса у полей ввода, перенос подписей кнопок при крупном шрифте, центрирование подписи у кнопок-ссылок и режим крупного шрифта). Размеры компонентов Mantine — через `vars` в `theme.ts` → `components` (высота полей и кнопок `md` 44 px): глобальная `--input-height-md` на `:root` не работает — Mantine переобъявляет её на обёртке поля.
- **Крупный шрифт на узком экране** — `@container app (width < 20rem)` (body — контейнер `app`, порог и обоснование — в `app/global.css`): медиазапрос в `rem`/`em` не видит размер шрифта корня страницы, а контейнерный — видит. В этом режиме шкала отступов и боковые поля кнопок — в px (не растут со шрифтом), подпись кнопки `md` — размером `sm`, подписи нижней панели — без полей и не крупнее 3,6 % ширины экрана. Второй, поздний порог `width < 15rem` (от ~156 % на 375 px): нижняя панель — только иконки и ниже (`--app-bottom-nav-height` вместе с `--app-shell-footer-height`/`-offset` AppShell), главная сумма баланса — на шаг меньше. Компонент, которому при 200 % тесно, перестраивается тем же запросом с тем же порогом (или своим контейнером по ширине в `em`, как `TransactionRow`); `hyphens: auto` и `overflow-wrap: anywhere` в навигации и меню не используем — рвут и помещающиеся слова; крайний случай — `overflow-wrap: break-word`.
- Кнопка с запросом — `PendingButton` (`pending` из `isPending`/`isFetching`) или `BusyButton` (промис из `onClick`), не `loading` Mantine: тот делает кнопку `disabled`, и фокус уходит на `body`.
- `package.json` → `"sideEffects": ["*.css"]`: без этого реэкспорт из `shared/ui/index.ts` тянул бы `@dnd-kit` и прочее в основной чанк, даже если экран грузится лениво. Модуль с побочным эффектом при импорте (кроме CSS) — не делать.
- Иконки: размеры — `icons.size.*` (rem, растут со шрифтом), толщина — только `icons.stroke`.
- Новый базовый компонент — сразу с историей в Storybook во всех состояниях; новый экран — в `e2e/` (скриншот + axe). Бэкенда под `vite preview` нет: API подменяется `page.route`, помощники (`mockSignedIn`, `mockSignedOut`, `problem`, `expectNoAxeViolations`, `mockTransactionsApi` — быстрый ввод: счета, категории, `defaults`, создание и удаление операций; `mockFeedApi` + `transaction()` — лента с фильтрами, курсором и итогами, счета, категории, валюты, `defaults`, создание (`POST`), правка (`PUT`), удаление и восстановление; `mockReportsApi` — `GET /reports/categories`, `/reports/monthly`, `/reports/balance` с ответом по параметрам, счета и категории; `monthsOf` — месяцы периода; `mockFamilyApi` — семья и приглашения: участники и роли, исключение, выход, приглашения, `/invites/preview`, `/invites/accept`, регистрация и вход, с `fail`/`delay` на запрос и журналом `requests`, гость — `signedIn: false`; `mockFamilyMembers` — только `GET /family/members` для фильтра «Чьи операции»; `ivan`, `meAsMember`, `INVITE_TOKEN`) — в `e2e/support.ts`. Экраны внутри оболочки требуют входа — в тесте сначала `mockSignedIn(page)`.
- Без сети (ux.md §4) ничего не отправляется молча: форма с отправкой — через `SubmitForm` (своя разметка — `useOfflineSubmit()`), действие с запросом — `BusyButton`; оба блокируют отправку без сети и объясняют почему. Состояние сети — только `useOnline()` из `shared/lib/network.ts` (с ним же синхронизирован `onlineManager` TanStack Query). Прочие изменения (оптимистичные удаление, архив, порядок, «Выйти») без сети не ждут сети: `mutations.networkMode: 'always'` — сразу `NetworkError`, откат и тост «Нет связи». Не меняй это на паузу: такие изменения уходили бы позже сами, в непредсказуемом порядке. В e2e `context.setOffline` не мешает `page.route` отвечать — чтобы запрос без сети упал, обрывай его в маршруте (`networkSwitch` в `offline.spec.ts`).
- Плейсхолдеры в полях не используем, только подписи (`label`): цвет placeholder Mantine не проходит AA (техдолг №6). Поля форм — `size="md"` (шрифт 16 px: iOS не масштабирует страницу при фокусе; высота 44 px — `theme.ts`, `components.Input`).

## Git

Ветки: `<тип>/<область>-<суть>`, через дефис, латиницей.
- **тип** — `feat`, `fix`, `refactor`, `docs`, `chore`, `test` (как в Conventional Commits);
- **область** — `api` или `web`, только если задача затрагивает одну часть; сквозные задачи — без неё;
- примеры: `feat/api-foundation`, `feat/web-design-system`, `feat/auth`, `fix/api-transfer-check`.

В `main` вливается merge-коммитом (`--no-ff`), чтобы границы задач были видны в истории.

## Работа агентов

Задачи выполняются агентами по схеме «исполнитель → ревьюер → приёмка в основном потоке».

Агент в отдельном worktree получает ветку с автоматическим именем. Первым шагом он переименовывает её в имя из постановки задачи: `git branch -m <имя>`.

**Исполнитель:**
- работает только в рамках своей задачи; заметил проблему вне рамок — опиши в отчёте, не чини;
- перед отчётом сам прогоняет сборку, линтер и тесты затронутых частей;
- коммитит в свою ветку (сообщение на русском, по смыслу);
- отчёт: что сделано, принятые решения и почему, чем проверено (команды и результат), что не сделано или вызывает сомнения. Не преувеличивай: «не проверял» лучше, чем «должно работать».

**Ревьюер:** не правит код, а проверяет изменение по критериям задачи и документации: корректность, изоляция семей и видимость, безопасность, чек-лист UX. Находки — с файлом, строкой и сценарием, в котором проявляется проблема.
