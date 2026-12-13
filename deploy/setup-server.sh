#!/usr/bin/env bash
# เตรียมเครื่อง EC2 ใหม่ (Ubuntu 24.04) — รันซ้ำได้
# เรียกผ่าน: bash deploy/deploy.sh setup
set -euo pipefail

# swap 2 GB กันแรมไม่พอตอน npm ci / build
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl gnupg rsync

# Node 22 (เวอร์ชันเดียวกับ CI) จาก NodeSource
if ! node -v 2>/dev/null | grep -q '^v22\.'; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
fi

# Caddy จาก repo ทางการ
if ! command -v caddy >/dev/null; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
    | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt \
    | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  sudo apt-get update
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y caddy
fi

# ผู้ใช้สำหรับรัน backend (login ไม่ได้) และโฟลเดอร์
id vto >/dev/null 2>&1 || sudo useradd --system --shell /usr/sbin/nologin vto
sudo mkdir -p /opt/vto/backend /opt/vto/www/shop /opt/vto/www/admin
sudo chown -R "$USER":"$USER" /opt/vto

# .env เปล่าไว้ให้กรอก — อ่านได้เฉพาะเราและผู้ใช้ vto
if [ ! -f /opt/vto/backend/.env ]; then
  install -m 640 /tmp/vto-deploy/backend.env.example /opt/vto/backend/.env
fi
sudo chown "$USER":vto /opt/vto/backend/.env
sudo chmod 640 /opt/vto/backend/.env

echo "เตรียมเครื่องเสร็จ — ต่อไปกรอกค่าใน /opt/vto/backend/.env"
