#!/usr/bin/env bash
# เอาเว็บขึ้น EC2 — ดูขั้นตอนทั้งหมดใน deploy/README.md
#   bash deploy/deploy.sh setup            เตรียมเครื่องใหม่ (ครั้งแรกครั้งเดียว)
#   bash deploy/deploy.sh                  build แล้วส่งขึ้น (ทุกครั้งที่อัปเดต)
#   bash deploy/deploy.sh migrate-status   ดูว่ามี migration ค้างไหม (ไม่แก้ฐานข้อมูล)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEPLOY="$ROOT/deploy"

if [ ! -f "$DEPLOY/config.env" ]; then
  echo "ยังไม่มี deploy/config.env — คัดลอกจาก config.env.example แล้วแก้ค่าก่อน" >&2
  exit 1
fi
# shellcheck disable=SC1091
source "$DEPLOY/config.env"
: "${SERVER:?}" "${SSH_KEY:?}" "${SHOP_DOMAIN:?}" "${ADMIN_DOMAIN:?}"

remote() { ssh -i "$SSH_KEY" "$SERVER" "$@"; }
send() { rsync -az -e "ssh -i $SSH_KEY" "$@"; }

send_deploy_files() {
  local tmp
  tmp="$(mktemp -d)"
  sed -e "s/__SHOP_DOMAIN__/$SHOP_DOMAIN/" -e "s/__ADMIN_DOMAIN__/$ADMIN_DOMAIN/" \
    "$DEPLOY/Caddyfile" > "$tmp/Caddyfile"
  cp "$DEPLOY/vto-backend.service" "$DEPLOY/setup-server.sh" "$DEPLOY/backend.env.example" "$tmp/"
  send "$tmp/" "$SERVER:/tmp/vto-deploy/"
  rm -rf "$tmp"
}

# VITE_API_URL จาก shell ชนะค่าใน .env จึงไม่ต้องแก้ .env ของเครื่อง dev
build_web() {
  echo "== build $1"
  (cd "$ROOT/$1" && npm ci && VITE_API_URL=/api npm run build)
}

case "${1:-deploy}" in
  setup)
    send_deploy_files
    remote 'bash /tmp/vto-deploy/setup-server.sh'
    ;;

  migrate-status)
    remote 'cd /opt/vto/backend && npx prisma migrate status'
    ;;

  deploy)
    if ! remote 'grep -qE "^DATABASE_URL=.+" /opt/vto/backend/.env && grep -qE "^JWT_SECRET=.+" /opt/vto/backend/.env'; then
      echo "ต่อเซิร์ฟเวอร์ไม่ได้ หรือยังไม่ได้กรอก /opt/vto/backend/.env" >&2
      exit 1
    fi

    build_web frontend
    build_web admin-frontend

    echo "== ส่ง backend"
    # ไฟล์ที่ exclude จะไม่ถูกส่งและไม่ถูกลบบนเซิร์ฟเวอร์ (.env ของจริงจึงไม่หาย)
    send --delete \
      --exclude '.env' --exclude '.env.*' --exclude node_modules --exclude dist \
      --exclude coverage --exclude tests \
      "$ROOT/backend/" "$SERVER:/opt/vto/backend/"
    send_deploy_files

    echo "== build backend บนเซิร์ฟเวอร์"
    remote 'bash -s' <<'REMOTE'
set -euo pipefail
cd /opt/vto/backend
PUPPETEER_SKIP_DOWNLOAD=1 npm ci
npx prisma generate
rm -rf dist
npm run build

sudo install -m 644 /tmp/vto-deploy/vto-backend.service /etc/systemd/system/vto-backend.service
sudo systemctl daemon-reload
sudo systemctl enable vto-backend
sudo systemctl restart vto-backend

ok=""
for _ in $(seq 1 20); do
  if curl -fsS -m 10 -o /dev/null http://127.0.0.1:3000/shops 2>/dev/null; then ok=1; break; fi
  sleep 1
done
if [ -z "$ok" ]; then
  echo "backend ไม่ตอบ หรือต่อฐานข้อมูลไม่ได้ — log ล่าสุด:" >&2
  sudo journalctl -u vto-backend -n 40 --no-pager >&2
  exit 1
fi

# ต้องได้ 404 เสมอ ถ้าไม่ใช่แปลว่า NODE_ENV ไม่ใช่ production
for p in auth admin-auth; do
  code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:3000/$p/dev-login" || true)
  if [ "$code" != 404 ]; then
    echo "อันตราย: /$p/dev-login ตอบ $code — หยุด backend แล้ว" >&2
    sudo systemctl stop vto-backend
    exit 1
  fi
done
REMOTE

    # ส่งหน้าเว็บหลัง backend พร้อมแล้ว
    echo "== ส่งหน้าเว็บ"
    send --delete "$ROOT/frontend/dist/" "$SERVER:/opt/vto/www/shop/"
    send --delete "$ROOT/admin-frontend/dist/" "$SERVER:/opt/vto/www/admin/"
    remote 'sudo caddy validate --adapter caddyfile --config /tmp/vto-deploy/Caddyfile \
      && sudo install -m 644 /tmp/vto-deploy/Caddyfile /etc/caddy/Caddyfile \
      && sudo systemctl reload caddy'

    echo "เสร็จแล้ว: https://$SHOP_DOMAIN และ https://$ADMIN_DOMAIN"
    ;;

  *)
    echo "ใช้: deploy.sh [setup|migrate-status]" >&2
    exit 1
    ;;
esac
