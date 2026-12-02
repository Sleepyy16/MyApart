#!/usr/bin/env bash
# Automated AWS EC2 setup script for MyAPART (AptCloud)
# Supports Ubuntu 22.04/24.04 and Amazon Linux 2023
set -euo pipefail

APP_DIR="/opt/myapart"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "=== [1/6] Mendeteksi OS dan menginstal paket sistem (Python 3, Nginx) ==="
if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo apt-get install -y python3 python3-venv python3-pip nginx curl
  NGINX_CONF_TARGET="/etc/nginx/sites-available/myapart"
  NGINX_USER="www-data"
elif command -v dnf >/dev/null 2>&1; then
  sudo dnf update -y
  sudo dnf install -y python3 python3-pip nginx curl
  NGINX_CONF_TARGET="/etc/nginx/conf.d/myapart.conf"
  NGINX_USER="nginx"
else
  echo "OS tidak didukung otomatis (butuh apt-get atau dnf)."
  exit 1
fi

echo "=== [2/6] Menyalin kode aplikasi ke ${APP_DIR} ==="
sudo mkdir -p "${APP_DIR}"
sudo cp -r "${REPO_DIR}/backend" "${APP_DIR}/"
sudo cp -r "${REPO_DIR}/frontend" "${APP_DIR}/"
sudo cp -r "${REPO_DIR}/deploy" "${APP_DIR}/"

echo "=== [3/6] Membuat Python virtual environment & menginstal dependensi ==="
sudo python3 -m venv "${APP_DIR}/.venv"
sudo "${APP_DIR}/.venv/bin/pip" install --upgrade pip
sudo "${APP_DIR}/.venv/bin/pip" install -r "${APP_DIR}/backend/requirements.txt"

if id "${NGINX_USER}" >/dev/null 2>&1; then
  sudo chown -R "${NGINX_USER}:${NGINX_USER}" "${APP_DIR}"
fi

echo "=== [4/6] Mengonfigurasi systemd service (myapart.service) ==="
sudo sed "s/User=www-data/User=${NGINX_USER}/g; s/Group=www-data/Group=${NGINX_USER}/g" \
  "${APP_DIR}/deploy/myapart.service" | sudo tee /etc/systemd/system/myapart.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable myapart
sudo systemctl restart myapart

echo "=== [5/6] Mengonfigurasi Nginx Reverse Proxy (Port 80 -> 127.0.0.1:8000) ==="
sudo mkdir -p /usr/share/nginx/html
sudo cp -r "${APP_DIR}/frontend/." /usr/share/nginx/html/
sudo sed 's|http://backend:8000|http://127.0.0.1:8000|g' \
  "${APP_DIR}/deploy/nginx.conf" | sudo tee "${NGINX_CONF_TARGET}" >/dev/null

if [ -d /etc/nginx/sites-enabled ]; then
  sudo rm -f /etc/nginx/sites-enabled/default
  sudo ln -sf "${NGINX_CONF_TARGET}" /etc/nginx/sites-enabled/myapart
fi

sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "=== [6/6] Verifikasi Health Check ==="
sleep 2
curl -fsS http://127.0.0.1/api/health
echo ""
echo "Deploy selesai! Akses aplikasi via http://<PUBLIC_IP_EC2> dan Swagger docs di http://<PUBLIC_IP_EC2>/docs"
