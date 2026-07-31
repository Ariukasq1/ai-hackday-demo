#!/usr/bin/env bash
# Redeploy / update app on Azure VM.
# Run from the project root on the VM:
#   bash deploy/deploy.sh

set -euo pipefail

cd "$(dirname "$0")/.."

echo "==> Pulling latest code..."
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git pull --ff-only
fi

echo "==> Installing & building..."
npm ci
npm run build

echo "==> Restarting PM2 process..."
pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
pm2 save

echo "==> Health check..."
sleep 1
curl -sf "http://127.0.0.1:3000/health" && echo "" || {
  echo "Health check failed"
  exit 1
}

echo "Deploy OK."
