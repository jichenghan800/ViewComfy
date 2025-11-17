#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

echo "[restart-prod] Stopping current prod instance (if any)..."
if [[ -x ./stop-prod.sh ]]; then
  ./stop-prod.sh || true
else
  echo "[restart-prod] Warning: ./stop-prod.sh not found or not executable."
fi

echo "[restart-prod] Cleaning previous build artifacts..."
rm -rf .next

echo "[restart-prod] Installing dependencies..."
npm install

echo "[restart-prod] Building production bundle..."
npm run build

echo "[restart-prod] Starting prod instance in background..."
if [[ -x ./start-prod-background.sh ]]; then
  ./start-prod-background.sh
else
  echo "[restart-prod] Warning: ./start-prod-background.sh not found or not executable."
fi

echo "[restart-prod] Checking status..."
if [[ -x ./status-prod.sh ]]; then
  ./status-prod.sh
else
  echo "[restart-prod] Warning: ./status-prod.sh not found or not executable."
fi

echo "[restart-prod] Done."
