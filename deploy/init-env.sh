#!/bin/bash
# Создаёт .env демо-стенда. Запускает владелец сервера — пароль почты вводится здесь
# и никуда больше не попадает:
#   ssh -t -i ~/.ssh/pa_demo root@СЕРВЕР bash /opt/pa-demo/init-env.sh
set -euo pipefail
cd "$(dirname "$0")"
umask 077

if [[ -e .env ]]; then
  # Новый пароль БД не подошёл бы к уже созданной базе.
  echo ".env уже есть. Чтобы поменять почту или адрес, правьте его: nano $PWD/.env" >&2
  exit 1
fi

ask() { # ask ПЕРЕМЕННАЯ "Вопрос" "умолчание"
  local value
  read -rp "$2${3:+ [$3]}: " value
  printf -v "$1" '%s' "${value:-${3:-}}"
}

ip=$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')
ask SITE_HOST "Адрес сайта без https://" "${ip//./-}.sslip.io"
ask SMTP_HOST "SMTP-сервер" "smtp.yandex.ru"
ask MAIL_ADDRESS "Адрес ящика для писем"
read -rsp "Пароль приложения (не виден при вводе): " SMTP_PASSWORD
echo

for name in SITE_HOST SMTP_HOST MAIL_ADDRESS SMTP_PASSWORD; do
  value=${!name}
  # Значения пишутся в одинарных кавычках, поэтому кавычка внутри сломала бы файл.
  if [[ -z $value || $value == *"'"* ]]; then
    echo "$name: пусто или есть одинарная кавычка. Запустите ещё раз." >&2
    exit 1
  fi
done

cat > .env <<CONF
SITE_HOST='$SITE_HOST'
POSTGRES_PASSWORD='$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')'
SMTP_HOST='$SMTP_HOST'
SMTP_TLS='tls'
SMTP_USERNAME='$MAIL_ADDRESS'
SMTP_PASSWORD='$SMTP_PASSWORD'
MAIL_ADDRESS='$MAIL_ADDRESS'
CONF
echo "Готово: $PWD/.env, сайт будет на https://$SITE_HOST"
