#!/bin/bash
# Копия базы при старте и затем раз в сутки (контейнер backup, compose.yml).
# Разово: docker compose exec backup bash /backup.sh once
set -euo pipefail
umask 077 # в копии персональные данные: читает только root

backup() {
  local file
  file="/backups/pa-$(date -u +%Y%m%d-%H%M%S).dump"
  # Сначала во временный файл: оборванная копия не должна выглядеть готовой.
  if ! pg_dump -Fc -f "$file.part"; then
    rm -f "$file.part"
    return 1
  fi
  mv "$file.part" "$file"
  # Старые удаляем только после успешной новой. -mtime +6 — старше 7 полных суток.
  find /backups -name 'pa-*.dump' -mtime +6 -delete
  # Хвосты копий, прерванных остановкой контейнера (час — чтобы не тронуть идущую рядом).
  find /backups -name 'pa-*.dump.part' -mmin +60 -delete
  echo "backup: $file ($(stat -c %s "$file") байт)"
}

if [[ "${1:-}" == once ]]; then
  backup
  exit
fi
while true; do
  # Копия — отдельным процессом: в условии `if` set -e внутри функции не действует.
  if bash "$0" once; then
    sleep 86400
  else
    # После перезагрузки сервера контейнеры стартуют разом, и Postgres может быть не готов.
    echo "backup: ОШИБКА, копия не создана, повтор через 5 минут" >&2
    sleep 300
  fi
done
