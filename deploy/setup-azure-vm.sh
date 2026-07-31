#!/usr/bin/env bash
# First-time setup on an Azure Ubuntu VM (like EC2 bootstrap).
# Usage (on the VM):
#   curl -fsSL <raw-url>/deploy/setup-azure-vm.sh | bash
#   OR: bash deploy/setup-azure-vm.sh

set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/ai-hackday-demo}"
REPO_URL="${REPO_URL:-}"

echo "==> Installing Node.js 22, nginx, PM2..."
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates gnupg nginx

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

sudo npm install -g pm2

if [[ -n "$REPO_URL" && ! -d "$APP_DIR/.git" ]]; then
  echo "==> Cloning repo into $APP_DIR..."
  git clone "$REPO_URL" "$APP_DIR"
fi

if [[ ! -d "$APP_DIR" ]]; then
  echo "App directory not found: $APP_DIR"
  echo "Set REPO_URL or clone/copy the project first."
  exit 1
fi

cd "$APP_DIR"

echo "==> Installing dependencies & building..."
npm ci
npm run build

if [[ ! -f .env ]]; then
  cp .env.example .env
fi

echo "==> Configuring nginx reverse proxy..."
sudo cp deploy/nginx.conf /etc/nginx/sites-available/ai-hackday-demo
sudo ln -sfn /etc/nginx/sites-available/ai-hackday-demo /etc/nginx/sites-enabled/ai-hackday-demo
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

echo "==> Starting app with PM2..."
pm2 start ecosystem.config.cjs
pm2 save
sudo env PATH="$PATH" pm2 startup systemd -u "$USER" --hp "$HOME" | tail -n 1 | bash || true

echo ""
echo "Setup complete."
echo "  Health: http://$(curl -s ifconfig.me 2>/dev/null || echo '<VM_PUBLIC_IP>')/health"
echo "  Open Azure NSG inbound: TCP 80 (and 443 if you add TLS)."
