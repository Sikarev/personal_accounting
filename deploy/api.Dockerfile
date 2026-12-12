# Образ API: сервер (/app/api) и миграции (/app/migrate, файлы миграций встроены).
# Сборка — из корня репозитория: docker build -f deploy/api.Dockerfile .
# Версия Go — как в api/go.mod (toolchain).
FROM golang:1.26.11-alpine AS build
WORKDIR /src
# Сначала только go.mod/go.sum: слой с зависимостями переиспользуется, пока они не меняются.
COPY api/go.mod api/go.sum ./
RUN go mod download
COPY api/ ./
# CGO_ENABLED=0 — статический бинарник без libc; -s -w — без отладочных таблиц.
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/ ./cmd/api ./cmd/migrate

# alpine, а не distroless: для проверки healthcheck нужен wget (есть в busybox).
# Корневые сертификаты (ЦБ РФ, SMTP) в базовом образе уже есть.
FROM alpine:3.22
COPY --from=build /out/ /app/
USER nobody
EXPOSE 8080
CMD ["/app/api"]
