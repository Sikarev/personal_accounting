#!/bin/bash
# Сборка образов на этом компьютере и выкладка на демо-стенд (Git Bash, Docker запущен):
#   bash deploy/deploy.sh root@СЕРВЕР            — собрать и выложить
#   bash deploy/deploy.sh root@СЕРВЕР ТЕГ        — вернуть уже выложенную версию
# Ключ — ~/.ssh/pa_demo, другой — SSH_KEY=путь. Откат меняет только код: миграции
# назад не откатываются.
set -euo pipefail
cd "$(dirname "$0")/.."

server=${1:?укажите сервер: bash deploy/deploy.sh root@1.2.3.4}
remote=/opt/pa-demo
ssh_opts=(-i "${SSH_KEY:-$HOME/.ssh/pa_demo}" -o IdentitiesOnly=yes)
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
  docker build --platform linux/amd64 -f deploy/api.Dockerfile -t "pa-demo-api:$tag" .
  docker build --platform linux/amd64 -f deploy/web.Dockerfile \
    --build-arg VITE_DEMO_MODE=true -t "pa-demo-web:$tag" .

  # Postgres тоже везём сами: Docker Hub с сервера может быть недоступен. Один раз.
  images=("pa-demo-api:$tag" "pa-demo-web:$tag")
  run "docker image inspect postgres:18 >/dev/null 2>&1" || images+=(postgres:18)

  echo "== Передача образов: ${images[*]}"
  docker save "${images[@]}" | gzip | run "gunzip | docker load"
fi

echo "== Файлы и запуск"
scp "${ssh_opts[@]}" deploy/compose.yml deploy/backup.sh deploy/init-env.sh "$server:$remote/"
if ! run "test -f $remote/.env"; then
  echo "На сервере нет .env. Выполните, затем повторите выкладку с тегом $tag:"
  echo "  ssh -t -i ~/.ssh/pa_demo $server bash $remote/init-env.sh"
  echo "  bash deploy/deploy.sh $server $tag"
  exit 1
fi
# Тег — в .env, чтобы ручной `docker compose` на сервере брал ту же версию.
run "cd $remote && sed -i '/^IMAGE_TAG=/d' .env && echo IMAGE_TAG=$tag >> .env \
  && docker compose up -d --remove-orphans --wait --wait-timeout 180 web && docker compose up -d backup && docker compose ps"
echo "== Готово: $tag"
