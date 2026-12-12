#!/bin/bash
# Первичная настройка чистого сервера Ubuntu 22.04/24.04 (запуск под root, повторный безопасен):
#   ssh -i ~/.ssh/pa_demo root@СЕРВЕР 'bash -s' < deploy/setup-server.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if [[ $EUID -ne 0 ]]; then echo "Нужен root" >&2; exit 1; fi
if [[ ! -s /root/.ssh/authorized_keys ]]; then
  echo "Нет /root/.ssh/authorized_keys: вход по паролю отключать нельзя, сначала добавьте ключ" >&2
  exit 1
fi

# Docker — из репозитория Ubuntu: не зависим от доступности download.docker.com.
apt-get update -q
apt-get install -y -q docker.io docker-compose-v2 ufw unattended-upgrades

# Обновления безопасности ставятся сами.
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF

# Вход только по ключу. Имя файла с 00-: sshd берёт первое встреченное значение,
# а образ хостинга мог включить пароли в своём файле (50-cloud-init.conf).
cat > /etc/ssh/sshd_config.d/00-pa-demo.conf <<'CONF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
CONF
sshd -t
systemctl reload ssh

ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443
ufw --force enable

# Подкачка — запас на пики памяти: без неё ядро убило бы Postgres или API.
if [[ -z $(swapon --show --noheadings) ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

systemctl enable --now docker
install -d -m 700 /opt/pa-demo /opt/pa-demo/backups
echo "Готово: $(docker --version), $(docker compose version)"
