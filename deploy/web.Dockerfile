# Образ web: Caddy (HTTPS, прокси /api) и собранная статика.
# Сборка — из корня репозитория: docker build -f deploy/web.Dockerfile .
FROM node:22-alpine AS build
WORKDIR /src
RUN corepack enable
COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
# Плашка «Демо-версия» на экранах входа и регистрации (shared/ui/DemoNotice).
ARG VITE_DEMO_MODE=false
ENV VITE_DEMO_MODE=$VITE_DEMO_MODE
RUN pnpm build
# Заголовки безопасности — из общего security-headers.json, отдельным файлом для Caddy.
RUN node scripts/caddy-headers.mjs > /security-headers.caddy

FROM caddy:2.10-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /security-headers.caddy /etc/caddy/security-headers.caddy
COPY --from=build /src/dist /srv
# Опечатка в конфигурации должна ронять сборку, а не сайт после выкладки.
# validate заводит локальный центр сертификации — его ключу в образе не место.
RUN SITE_ADDRESS=localhost caddy validate --config /etc/caddy/Caddyfile && rm -rf /data/caddy
