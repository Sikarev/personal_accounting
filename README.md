# Домашняя бухгалтерия

SaaS для учёта личных и семейных финансов.

- [Требования к MVP](docs/requirements.md)
- [Модель данных](docs/data-model.md)
- [UI/UX: принципы и стандарты](docs/ux.md)
- [План разработки](docs/roadmap.md)
- [Соглашения API](docs/api.md)
- [Handoff: текущее состояние и следующие задачи](docs/handoff.md)

## Структура

```
api/                Go-бэкенд
  openapi.yaml      контракт API (OpenAPI 3) — источник истины для сервера и клиента
  sqlc.yaml         настройки генерации кода по SQL-запросам
  cmd/api/          HTTP-сервер
  cmd/migrate/      применение миграций БД
  cmd/rates/        разовая загрузка курсов ЦБ РФ (`go run ./cmd/rates sync`)
  cmd/devseed/      тестовые данные для ручной проверки (`go run ./cmd/devseed`, убрать — `-cleanup`)
  cmd/loadtest/     нагрузочная проверка запущенного API (docs/load-testing.md)
  internal/         код приложения (не импортируется извне — правило Go для папки internal)
    config/         настройки из переменных окружения и .env
    httpapi/        роутер, middleware, обработчики эндпоинтов
    auth/           хеширование паролей (argon2id), токены сессий
    ratelimit/      ограничение частоты запросов в памяти процесса
    mail/           письма: SMTP (net/smtp), фоновая отправка, шаблоны
    rates/          курсы ЦБ РФ: клиент XML-сервиса ЦБ, разбор, синхронизация с БД
    oapi/           сгенерировано oapi-codegen из openapi.yaml
    db/queries/     SQL-запросы для sqlc
    db/dbgen/       сгенерировано sqlc
    problem/        ошибки API (RFC 9457, problem+json)
    testdb/         временные БД для тестов
  migrations/       SQL-миграции (goose), встраиваются в бинарник
web/                React + TypeScript + Vite + Mantine
deploy/             демо-стенд: образы, compose, Caddy, скрипты сервера (раздел «Демо-стенд»)
docs/               документация
docker-compose.yml  Postgres и Mailpit для разработки
```

## Требования

- Go 1.21+ с `GOTOOLCHAIN=auto` (по умолчанию): нужная версия — `go 1.26.12` в `api/go.mod` — скачается сама при первой команде в `api/`. Проверка: `go version` в `api/`
- Node.js 22+, pnpm 12+ (`corepack enable` установит нужную версию из `package.json`)
- Docker Desktop

## Запуск в разработке

```bash
# 1. Postgres и Mailpit (перехват писем, http://localhost:8025)
docker compose up -d

# 2. Миграции и курсы ЦБ (курсы API загружает и сам при старте; команда — чтобы не ждать)
cd api && go run ./cmd/migrate up && go run ./cmd/rates sync

# 3. API (http://localhost:8080)
cd api && go run ./cmd/api

# 4. Фронт (http://localhost:5173, запросы /api проксируются на API)
cd web && pnpm install && pnpm dev
```

Откроется экран входа: зарегистрируйся (письмо подтверждения придёт в Mailpit, см. ниже) — и попадёшь в приложение.

API на другом порту (например, во втором worktree, где :8080 занят) — адрес для прокси задаёт `API_PROXY_TARGET`, а `APP_BASE_URL` API должен указывать на этот dev-сервер, иначе ссылки из писем и приглашения уведут на чужой фронт:

```bash
cd api && API_ADDR=:8091 APP_BASE_URL=http://localhost:5191 go run ./cmd/api
cd web && API_PROXY_TARGET=http://localhost:8091 pnpm dev --port 5191
```

### Письма в разработке

Письма API (подтверждение e-mail, сброс пароля) уходят в [Mailpit](https://mailpit.axllent.org/) из `docker-compose.yml`: он принимает их по SMTP на порту 1025 и никуда дальше не отправляет. Посмотреть письма — http://localhost:8025 (или API Mailpit: `http://localhost:8025/api/v1/messages`). Ссылки в письмах ведут на `APP_BASE_URL` — по умолчанию dev-сервер фронта `http://localhost:5173`. Ящик хранится в памяти контейнера и очищается при его перезапуске.

Если Mailpit не запущен, API работает, но письма не уходят: ошибка отправки пишется в лог (`mail: send failed`).

Перед шагом 1 должен быть запущен **Docker Desktop**. Если он не запущен, `docker compose` сообщает `failed to connect to the docker API`, а тесты API падают с сообщением `testdb: нет тестовой БД`. Запусти Docker Desktop и повтори.

### Тестовые данные

```bash
cd api && go run ./cmd/devseed -api http://localhost:8080   # API должен быть запущен
cd api && go run ./cmd/devseed -cleanup                     # удалить всё созданное devseed
```

`devseed` регистрирует пользователя `devseed-<время>@example.com` через API и создаёт счета (общие RUB, кредитку с минусом, личный, USD, архивный) и ~300 операций за полгода; второго участника семьи (приглашений в API пока нет) добавляет прямо в БД (`DATABASE_URL` или `-db`). Печатает логины, пароль и cookie `pa_session` для curl. `-ops N` — больше операций для замеров, `-days N` — глубина истории в днях (по умолчанию 182; для замеров — 730), `-seed N` — другая, но воспроизводимая картина. `-cleanup` удаляет только пользователей `devseed-%@example.com` и семьи, в которых нет никого, кроме них.

### Нагрузочная проверка

Замер p50/p95/p99 типовых запросов (`cmd/loadtest`), волна одновременных входов и чистка большого хвоста — инструкция, объём данных и результаты в [docs/load-testing.md](docs/load-testing.md).

### После обновления кода (`git pull`, слияние веток)

```bash
docker compose up -d
cd api && go run ./cmd/migrate up   # новые миграции в локальную БД
cd web && pnpm install              # новые зависимости
```

### Проверка на телефоне

Телефон и компьютер — в одной сети Wi-Fi.

```bash
cd web && pnpm dev --host   # Vite покажет адрес Network: http://192.168.x.x:5173
```

Открой этот адрес на телефоне. Запросы `/api` проксирует dev-сервер на компьютере, поэтому API отдельно открывать не нужно. Прокси сохраняет заголовок `Host` (`changeOrigin: false` в `vite.config.ts`): иначе защита от CSRF отклонила бы вход и регистрацию с адреса в локальной сети — по HTTP на такой адрес браузер не присылает `Sec-Fetch-Site`, и API сравнивает `Origin` с `Host`. Если страница не открывается, разреши Node.js доступ в частных сетях в брандмауэре Windows (запрос появляется при первом запуске).

Проверяй на телефоне то, что не проверяют автотесты: работу одной рукой, клавиатуру при вводе, поворот экрана, крупный системный шрифт, тёмную тему.

Настройки по умолчанию совпадают с `docker-compose.yml`. Чтобы их переопределить, скопируй `.env.example` в `.env` в корне репозитория и поправь нужные строки. Этот файл читают и docker compose, и команды API (`cmd/api`, `cmd/migrate`, `cmd/rates`, `cmd/devseed`) — перезапусти команду, чтобы она увидела изменения. `.env` в `.gitignore`: пароли (например, `SMTP_PASSWORD`) в git не попадут.

Как команды API читают `.env` (`config.LoadDotEnv`):
- файл ищется в корне репозитория — ближайшей вверх от рабочей папки папке с `.git`; в git worktree это корень worktree, и `.env` основной копии там не виден;
- переменная окружения важнее `.env`: `API_ADDR=:8091 go run ./cmd/api` перекроет значение из файла;
- при `APP_ENV=production` **в окружении** файл не читается — на сервере настройки задаёт окружение;
- синтаксис — `KEY=VALUE`, комментарии `#`, значения в кавычках; подстановок `${VAR}` нет. Ошибка в файле останавливает команду с номером строки;
- `go test` `.env` не читает: `TEST_DATABASE_URL` для тестов — только переменной окружения.

| Переменная | По умолчанию | Что делает |
|---|---|---|
| `APP_ENV` | `development` | `production` — логи в JSON, cookie с `Secure`, заголовок HSTS; обязательны `DATABASE_URL`, `APP_BASE_URL`, `SMTP_HOST`, `MAIL_FROM` |
| `API_ADDR` | `:8080` | адрес HTTP-сервера |
| `DATABASE_URL` | Postgres из `docker-compose.yml`; в production **обязателен** | строка подключения к БД |
| `COOKIE_SECURE` | `true` в production, `false` в development | флаг `Secure` у cookie сессии; в production `false` — ошибка запуска (только HTTPS) |
| `TRUSTED_PROXIES` | пусто | CIDR или IP обратных прокси через запятую; только им API верит в `X-Forwarded-For`. **За обратным прокси обязательно укажи его адрес**: иначе клиентом считается прокси и все пользователи делят его лимиты частоты (один подбирает пароль — вход блокируется всем). В production пустое значение — предупреждение в логе при запуске; первый запрос с `X-Forwarded-For` от адреса не из списка — ещё одно (с адресом соединения: это и есть адрес прокси, который нужно добавить) |
| `CSRF_TRUSTED_ORIGINS` | пусто | origin через запятую, с которых разрешены запросы, меняющие данные (нужен, только если фронт на другом origin) |
| `APP_BASE_URL` | `http://localhost:5173`; в production **обязателен** | адрес фронтенда, из него собираются ссылки в письмах (`/verify-email#token=…`, `/reset-password#token=…`, `/confirm-email#token=…`) и ссылки-приглашения в семью (`/invite#token=…`); токен во фрагменте не уходит на сервер |
| `SMTP_HOST` | `localhost` (Mailpit); в production **обязателен** | SMTP-сервер для писем |
| `SMTP_TLS` | `none` в development, `starttls` в production | шифрование: `starttls` — обязательный STARTTLS (сервер без него — ошибка отправки, а не открытый канал), `tls` — TLS сразу (неявный, порт 465), `none` — без шифрования, только для Mailpit; в production `none` — ошибка запуска |
| `SMTP_PORT` | по `SMTP_TLS`: `587` (`starttls`), `465` (`tls`), `1025` (`none`, Mailpit) | порт SMTP-сервера |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | пусто | логин SMTP; пустой — без входа. Логин при `SMTP_TLS=none` — ошибка запуска: пароль ушёл бы открытым текстом |
| `SMTP_EHLO_NAME` | хост из `APP_BASE_URL` (кириллический домен — в punycode, IP — литералом `[192.168.1.5]`) | имя, которым API представляется в EHLO; `localhost` часть серверов отвергает |
| `MAIL_FROM` | `Домашняя бухгалтерия <no-reply@localhost>`; в production **обязателен** | отправитель писем; адрес — только ASCII, на домене, для которого у почтового сервиса настроены SPF и DKIM |
| `RATES_SYNC` | `true` | фоновая загрузка курсов ЦБ РФ в процессе API (при старте и раз в 3 часа); `false` — для работы без сети. На `cmd/rates` не влияет |
| `CBR_BASE_URL` | `https://www.cbr.ru/scripts` | адрес XML-сервиса ЦБ РФ; менять только для проверки с заглушкой |
| `TEST_DATABASE_URL` | Postgres из `docker-compose.yml` | сервер для временных БД тестов |

Подробнее о сессиях, CSRF, лимитах, реальном IP и письмах — в [docs/api.md](docs/api.md#авторизация), о курсах ЦБ — в [docs/api.md](docs/api.md#курсы-цб-рф).

## Бэкенд: генерация кода и тесты

```bash
cd api
go generate ./...   # openapi.yaml → internal/oapi, queries/*.sql → internal/db/dbgen
go test ./...       # нужен запущенный Postgres (docker compose up -d)
```

Генераторы (`oapi-codegen`, `sqlc`) закреплены в `go.mod` и запускаются через `go tool` — ставить их отдельно не нужно. Сгенерированный код коммитится. Порядок добавления эндпоинта — в [docs/api.md](docs/api.md#как-добавить-эндпоинт).

Тесты работают с настоящим Postgres: каждый тестовый пакет создаёт себе временную БД со случайным именем на сервере из `TEST_DATABASE_URL` (по умолчанию — Postgres из `docker-compose.yml`), применяет миграции и удаляет БД после тестов. Если Postgres не запущен, тесты падают с подсказкой.

## Фронтенд: клиент API

```bash
cd web
pnpm generate:api   # ../api/openapi.yaml → src/shared/api/generated (orval)
```

Запускай после каждого изменения контракта `api/openapi.yaml`. Сгенерированный код коммитится; CI проверяет, что он актуален.

## Фронтенд: PWA

Приложение устанавливается на домашний экран и открывается без сети из кэша оболочки (`vite-plugin-pwa`, настройки — `web/vite.config.ts`). Кэшируются только файлы сборки (`index.html`, JS, CSS, favicon, шрифт); ответы `/api` service worker не трогает. Без сети приложение показывает плашку «Нет соединения», формы не отправляются.

Service worker собирается только в production-сборке (в `pnpm dev` его нет) и работает только на `localhost` или по HTTPS — с телефона по адресу `http://192.168.x.x` его не проверить.

```bash
cd web
pnpm build && pnpm preview    # http://localhost:4173; /api проксируется на API, как в dev
```

Что проверить в Chrome DevTools → Application:
- **Manifest** — имя, иконки, нет ошибок; в адресной строке появляется кнопка «Установить»;
- **Service workers** — `sw.js` активен. Страницу он берёт под управление со второй загрузки;
- **Cache storage** — только файлы сборки, ничего из `/api`;
- **Network → Offline** и перезагрузка — открывается приложение с плашкой «Нет соединения», а не страница ошибки браузера;
- **обновление версии** — поменяйте любой текст, снова `pnpm build` (preview можно не перезапускать) и вернитесь во вкладку: появится тост «Доступна новая версия приложения» с кнопкой «Обновить». Без нажатия новая версия применится, когда закроются все вкладки приложения.

Иконки (`web/public/pwa-*.png`, `maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`) сделаны из `web/public/favicon.svg`. Поменяли значок — перегенерируйте их и закоммитьте:

```bash
cd web
pnpm generate:icons   # рисует SVG в Chromium от Playwright (pnpm exec playwright install chromium)
```

## Фронтенд: шрифт

Inter — свой subset в `web/src/app/fonts/` (~66 КБ вместо ~152 КБ трёх подмножеств `@fontsource-variable/inter`, где знак ₽ тянул latin-ext): `inter-latin.woff2` (латиница — те же символы, что в подмножестве Google Fonts, плюс все символы из исходников `web/src`: ₽, «−», «×»…; «→» и «≈» пока нарочно остаются системному шрифту — `KEEP_SYSTEM_FONT` в скрипте) и `inter-cyrillic.woff2` (кириллица, «№»); ось веса 100–900, табличные цифры (`tnum`). Подключение — сгенерированный `src/app/fonts/inter.css` (`font-display: swap`, `unicode-range`) и `<link rel="preload">` обоих файлов в `web/index.html`; лицензия SIL OFL — `src/app/fonts/OFL.txt`. Символа нет в файлах — браузер покажет его системным шрифтом.

Два файла, а не один, — ради того же вида: в одном файле браузер применяет кернинг между кириллицей и знаками препинания («т.», «т…»), которого раньше не было (он терялся на границе файлов), и текст на ~40 экранах сдвигается на 1–2 пикселя. Подробнее — в начале `web/scripts/subset-font.py`.

Появился в интерфейсе новый символ (стрелка, знак, валюта) — перегенерируйте и закоммитьте шрифт. Нужен Python 3.10+; fonttools нужен только для этого скрипта:

```bash
cd web
python -m pip install "fonttools[woff]==4.69.1"
python scripts/subset-font.py   # качает Inter 4.001 из google/fonts (коммит и SHA-256 зафиксированы)
```

Скрипт пишет оба `.woff2`, `inter.css` и `OFL.txt` и печатает символы из исходников, которых нет в Inter. После перегенерации — полный `pnpm test:e2e`: эталоны скриншотов меняются, только если новый символ виден на снятых экранах.

## Фронтенд: бюджет и замеры производительности

Цели — [docs/ux.md](docs/ux.md) §8, замеры и как их повторить — [docs/performance.md](docs/performance.md).

```bash
cd web
pnpm build && pnpm check:bundle   # JS первой загрузки (gzip) ≤ 250 КБ, иначе ошибка; в CI — после сборки
pnpm perf                          # Lighthouse по экранам + INP быстрого ввода; подготовка — в docs/performance.md
```

## Заголовки безопасности

**API** ставит заголовки сам на все ответы: CSP `default-src 'none'`, `nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, HSTS — только при `APP_ENV=production` (подробно — [docs/api.md](docs/api.md#заголовки-безопасности)).

**Статика** (страница, JS, CSS, шрифты, service worker) — заголовки из **`web/security-headers.json`**: CSP, `Referrer-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy`. Это единственный источник: его подключают `vite preview` (`preview.headers` в `web/vite.config.ts`) и Caddy на сервере (`web/scripts/caddy-headers.mjs` при сборке образа; HSTS для статики добавляет `deploy/Caddyfile`). Под `vite preview` идут все e2e — нарушение CSP в консоли валит тест (`e2e/support.ts`). `pnpm dev` идёт **без** CSP: HMR Vite вставляет инлайн-скрипты.

CSP статики и почему так:

| Директива | Значение | Почему |
|---|---|---|
| `default-src` | `'self'` | всё остальное — только со своего origin |
| `script-src` | `'self'` | только файлы сборки и `public/theme-init.js`; **инлайн-скриптов нет и быть не должно** (тему до загрузки бандла ставит внешний `theme-init.js`, а не `ColorSchemeScript` Mantine) |
| `style-src` | `'self' 'unsafe-inline'` | Mantine вставляет `<style>` с CSS-переменными темы, а style-пропсы Mantine, recharts и `react-remove-scroll` — атрибуты `style`; без `'unsafe-inline'` вёрстка ломается. Стили — не скрипты: риск — подмена вида, а не выполнение кода |
| `font-src` | `'self'` | шрифт Inter из сборки (свой subset `web/src/app/fonts/inter-*.woff2`), внешних шрифтов нет |
| `img-src` | `'self'` | иконки — SVG-компоненты в разметке, `data:`-картинок в CSS и JS сборки нет (проверено по `dist/`) |
| `connect-src` | `'self'` | `fetch` только к своему `/api`; service worker качает precache со своего origin |
| `manifest-src`, `worker-src` | `'self'` | манифест PWA и `sw.js` |
| `object-src` | `'none'` | плагины не нужны |
| `base-uri` | `'none'` | `<base>` не используется — не дать его подменить |
| `form-action` | `'self'` | формы отправляются JS, но и нативная отправка — только к себе |
| `frame-ancestors` | `'none'` | приложение нельзя встроить во фрейм (кликджекинг) |

`blob:` не нужен: скачивание экспорта создаёт `blob:`-ссылку и переходит по ней с `download` — это навигация-загрузка, на неё CSP не распространяется (проверено e2e `export.spec.ts`). Внешний сервис (мониторинг ошибок и т. п.) потребует добавить его адрес в `connect-src`.

`theme-init.js` не хешируется сборкой (лежит в `public/`): при раздаче статики через прокси ему, как и `index.html` и `sw.js`, нужен `Cache-Control: no-cache`, а не долгий кэш файлов `assets/`.

## Демо-стенд

Закрытый показ знакомым на одном недорогом сервере (VPS в РФ, Ubuntu 22.04 или 24.04, от 1 ядра, 1 ГБ памяти и 15 ГБ диска): Caddy (HTTPS, статика, прокси `/api`), API, Postgres 18 и ежедневная копия базы — контейнеры из `deploy/compose.yml`. Это не полноценный production: нет PITR и мониторинга, копии лежат на том же сервере, юридические тексты — заглушки. Данные в стенд вводят вымышленные, об этом говорит плашка на входе (`VITE_DEMO_MODE=true` при сборке). Ссылку всем подряд не раздавать: показ закрыт только договорённостью, зарегистрироваться может любой, кто узнал адрес (он виден и в публичных журналах сертификатов).

**Сейчас работает:** https://pa-demo.ru (с 2026-12-12). Сервер и домен — в AdminVPS (IP сервера — в его панели), сервер оплачивается помесячно.

Образы собираются в GitHub Actions (пуш в `main`) или на компьютере разработчика и передаются по SSH; Docker Hub и исходный код серверу не нужны. Команды ниже — первая установка и ручная выкладка: из корня репозитория в **Git Bash** (в PowerShell `bash` запускает WSL), Docker Desktop запущен, ключ — `~/.ssh/pa_demo`.

**Сервер.** Сейчас выбран AdminVPS, тариф Lite (1 ядро, 1 ГБ, 15 ГБ NVMe, 349 ₽/мес на 2026-12-12). При заказе: локация — Россия (в части других закрыты исходящие порты SMTP), система — Ubuntu 24.04 или 22.04 «Чистая система», без панели. Если хостинг не принял SSH-ключ при заказе, а прислал пароль root, ключ добавляется один раз из PowerShell:

```powershell
$k = Get-Content "$env:USERPROFILE\.ssh\pa_demo.pub"
ssh root@СЕРВЕР "mkdir -p ~/.ssh && echo '$k' >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

```bash
# 1. Один раз: Docker, файрвол, вход только по ключу, подкачка (если её ещё нет)
ssh -i ~/.ssh/pa_demo root@СЕРВЕР 'bash -s' < deploy/setup-server.sh
# 2. Сборка и выкладка. В первый раз остановится: на сервере ещё нет .env
bash deploy/deploy.sh root@СЕРВЕР
# 3. Один раз: адрес сайта и почта (пароль приложения вводится на сервере)
ssh -t -i ~/.ssh/pa_demo root@СЕРВЕР bash /opt/pa-demo/init-env.sh
# 4. Запуск уже переданной версии (тег напечатал шаг 2); так же — возврат к прошлой
bash deploy/deploy.sh root@СЕРВЕР ТЕГ
```

Дальше каждая новая версия — пуш в `main` или, вручную, шаг 2. Скрипт сам снимает копию базы и применяет миграции; если они не прошли, остаётся работать прошлая версия. На сервере хранятся три последние версии (теги — `docker images pa-demo-api`). Возврат к прошлому тегу меняет образы, но не откатывает миграции, а `compose.yml` и `backup.sh` берёт из текущей рабочей копии.

### Автоматическая выкладка

Пуш в `main` с изменениями в `api/`, `web/`, `deploy/` или `.github/workflows/` запускает `.github/workflows/deploy.yml`: проверки `api.yml` и `web.yml`, затем тот же `deploy/deploy.sh`. Проверка не прошла — выкладки нет. Тесты в браузере (`e2e.yml`) идут отдельно, и выкладка их не ждёт: после пуша проверьте их итог во вкладке Actions. Запуск вручную — вкладка Actions → deploy → Run workflow. Вернуть прошлую версию — с компьютера, шаг 4.

Репозиторий публичный, журнал выкладки видят все: не печатать в скриптах `deploy/` содержимое `.env`. Ключ даёт полный доступ к серверу, поэтому он отдельный от `pa_demo`, а секреты лежат в окружении, доступном только ветке `main`. Настройка — один раз, в Git Bash:

```bash
ssh-keygen -t ed25519 -N '' -C github-actions -f ~/.ssh/pa_demo_ci
# restrict — без терминала и проброса портов; выполнять команды и передавать файлы можно
echo "restrict $(cat ~/.ssh/pa_demo_ci.pub)" | ssh -i ~/.ssh/pa_demo root@СЕРВЕР 'cat >> ~/.ssh/authorized_keys'
```

На GitHub: Settings → Environments → New environment `demo`; Deployment branches and tags → Selected branches and tags → правило `main`; Environment secrets:

| Секрет | Значение |
|---|---|
| `DEPLOY_HOST` | IP сервера |
| `DEPLOY_SSH_KEY` | файл `~/.ssh/pa_demo_ci` целиком |
| `DEPLOY_KNOWN_HOSTS` | вывод `ssh-keygen -F СЕРВЕР` — отпечаток, проверенный при первом входе |

Отозвать доступ GitHub: удалить на сервере строку `github-actions` из `~/.ssh/authorized_keys`.

### Обслуживание

Система на сервере обновляется сама, образ Postgres — нет. Обновить до свежей 18.x: `docker pull postgres:18 && docker save postgres:18 | gzip | ssh -i ~/.ssh/pa_demo root@СЕРВЕР "gunzip | docker load"`, затем шаг 2.

- **Адрес** — свой домен (A-запись на сервер, AAAA не добавлять: сеть контейнеров только IPv4, и все клиенты IPv6 делили бы один лимит запросов; `SITE_HOST` в `/opt/pa-demo/.env`) или бесплатный `1-2-3-4.sslip.io` (IP сервера через дефисы, умолчание `init-env.sh`). Сертификат Caddy получает и продлевает сам; сайт запускать, когда домен уже виден в DNS, иначе неудачные попытки упрутся в лимит Let's Encrypt. В AdminVPS зона создаётся отдельно от домена: «Домены» → «DNS хостинг» → «Добавить домен».
- **Почта** — обычный ящик с паролем приложения (по умолчанию `smtp.yandex.ru`, порт 465). Без рабочей почты не проверить сброс пароля и приглашения в семью (нужен подтверждённый e-mail).
- **Логи** — на сервере в `/opt/pa-demo`: `docker compose logs -f api`.
- **Копия базы** — раз в сутки в `/opt/pa-demo/backups`, хранится 7 дней. Вручную: `docker compose exec backup bash /backup.sh once`. Восстановление (текущие данные заменяются, поэтому сначала снимается их копия; схема очищается целиком — иначе помешали бы таблицы, появившиеся после копии):

```bash
cd /opt/pa-demo && docker compose stop api
docker compose exec -T backup bash /backup.sh once
docker compose exec -T backup psql -v ON_ERROR_STOP=1 -1 -c 'DROP SCHEMA public CASCADE' -c 'CREATE SCHEMA public'
docker compose exec -T backup pg_restore --exit-on-error --single-transaction -d pa /backups/pa-ДАТА.dump
docker compose start api
```

## Миграции

```bash
cd api
go run ./cmd/migrate status
go run ./cmd/migrate create add_something sql   # создаст migrations/0000N_add_something.sql
go run ./cmd/migrate down                       # откатить последнюю
```
