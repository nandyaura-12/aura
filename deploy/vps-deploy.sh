#!/usr/bin/env bash
# One-time on VPS:
#   git clone https://github.com/nandyaura-12/aura.git ~/aura
#   cp ~/aura/backend/.env.example ~/aura/backend/.env   # put real secrets
#   cd ~/aura && docker compose up -d --build
# Then GitHub Actions runs this script on every push to main.

set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/aura}"
cd "$APP_DIR"

git fetch origin main
git reset --hard origin/main

docker compose up -d --build

echo "Deployed $(git rev-parse --short HEAD)"
curl -fsS "http://127.0.0.1:5000/api/health" || true
