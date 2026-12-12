#!/bin/bash
# Сборка образов и выкладка на демо-стенд. При пуше в main её запускает GitHub Actions
# (.github/workflows/deploy.yml), вручную — Git Bash, Docker запущен:
#   bash deploy/deploy.sh root@СЕРВЕР            — собрать и выложить
#   bash deploy/deploy.sh root@СЕРВЕР ТЕГ        — вернуть уже выложенную версию
# Ключ — ~/.ssh/pa_demo, другой — SSH_KEY=путь. Возврат меняет только образы: миграции
# назад не откатываются, а compose.yml и backup.sh берутся из текущей рабочей копии.
set -euo pipefail
cd "$(dirname "$0")/.."

server=${1:?укажите сервер: bash deploy/deploy.sh root@1.2.3.4}
remote=/opt/pa-demo
# ServerAliveInterval — во время ожидания запуска вывода нет, и молчащее соединение могут закрыть.
ssh_opts=(-i "${SSH_KEY:-$HOME/.ssh/pa_demo}" -o IdentitiesOnly=yes -o ConnectTimeout=20 -o ServerAliveInterval=30)
# shellcheck disable=SC2029 # пути и тег подставляются здесь намеренно
run() { ssh "${ssh_opts[@]}" "$server" "$@"; }

if [[ -n ${2:-} ]]; then
  tag=$2
  run "docker image inspect pa-demo-api:$tag pa-demo-web:$tag >/dev/null"
else
  tag=$(git rev-parse --short HEAD)
  # Незакоммиченные изменения видны в имени версии: такой сборки в git нет.
  [[ -z $(git status --porcelain -- api web deploy) ]] || tag+="-dirty-$(date +%H%M%S)"

  echo "== Сборка $tag"
  # --pull — свежие базовые образы с исправлениями безопасности, а не из локального кэша.
  docker build --pull --platform linux/amd64 -f deploy/api.Dockerfile -t "pa-demo-api:$tag" .
  docker build --pull --platform linux/amd64 -f deploy/web.Dockerfile \
    --build-arg VITE_DEMO_MODE=true -t "pa-demo-web:$tag" .

  # Postgres тоже везём сами: Docker Hub с сервера может быть недоступен. Один раз.
  images=("pa-demo-api:$tag" "pa-demo-web:$tag")
  run "docker image inspect postgres:18 >/dev/null 2>&1" || images+=(postgres:18)

  echo "== Передача образов: ${images[*]}"
  docker save "${images[@]}" | gzip | run "gunzip | docker load"
fi

echo "== Файлы"
scp "${ssh_opts[@]}" deploy/compose.yml deploy/backup.sh deploy/init-env.sh "$server:$remote/"
if ! run "test -f $remote/.env"; then
  echo "На сервере нет .env. Выполните, затем повторите выкладку с тегом $tag:"
  echo "  ssh -t -i ~/.ssh/pa_demo $server bash $remote/init-env.sh"
  echo "  bash deploy/deploy.sh $server $tag"
  exit 1
fi
previous=$(run "sed -n 's/^IMAGE_TAG=//p' $remote/.env")

# Копия и миграции — до замены версии. `up` сначала останавливает старый API и только
# потом ждёт миграции: упавшая миграция выключила бы сайт.
if [[ -n $(run "cd $remote && IMAGE_TAG=$tag docker compose ps -q backup") ]]; then
  echo "== Копия базы"
  run "cd $remote && IMAGE_TAG=$tag docker compose exec -T backup bash /backup.sh once"
fi
echo "== Миграции"
if ! run "cd $remote && IMAGE_TAG=$tag docker compose run --rm -T migrate"; then
  echo "Миграции не прошли, версия не заменена: работает ${previous:-—}." >&2
  exit 1
fi

echo "== Запуск $tag (была ${previous:-—})"
# Тег — в .env, чтобы ручной `docker compose` на сервере брал ту же версию.
if ! run "cd $remote && sed -i '/^IMAGE_TAG=/d' .env && echo IMAGE_TAG=$tag >> .env \
  && docker compose up -d --remove-orphans --wait --wait-timeout 180 web && docker compose up -d backup"; then
  echo "Версия $tag не запустилась." >&2
  [[ -z $previous ]] || echo "Вернуть прошлую: bash deploy/deploy.sh $server $previous" >&2
  exit 1
fi
run "cd $remote && docker compose ps"
# Диск небольшой: храним три последние версии, образ работающей Docker удалить не даст.
run "for i in pa-demo-api pa-demo-web; do docker images \$i --format '{{.Repository}}:{{.Tag}}' | tail -n +4 | xargs -r docker rmi >/dev/null 2>&1 || true; done"
echo "== Готово: $tag"
