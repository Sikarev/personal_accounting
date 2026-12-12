#!/bin/bash
# Копия базы при старте и затем раз в сутки (контейнер backup, compose.yml).
# Разово: docker compose exec backup bash /backup.sh once
set -euo pipefail
umask 077 # в копии персональные данные: читает только root

backup() {
  local file
  file="/backups/pa-$(date -u +%Y%m%d-%H%M%S).dump"
  # Сначала во временный файл: оборванная копия не должна выглядеть готовой.
  pg_dump -Fc -f "$file.part"
  mv "$file.part" "$file"
  # Старые удаляем только после успешной новой.
  find /backups -name 'pa-*.dump' -mtime +7 -delete
  echo "backup: $file ($(stat -c %s "$file") байт)"
}

if [[ "${1:-}" == once ]]; then
  backup
  exit
fi
while true; do
  # В `if` ошибка не завершает скрипт, но и set -e внутри функции не действует,
  # поэтому копия — отдельным процессом.
  if ! bash "$0" once; then echo "backup: ОШИБКА, копия не создана" >&2; fi
  sleep 86400
done
