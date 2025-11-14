#!/bin/bash
# ViewComfy Production Server - Background Mode

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

# Use Node.js v20.18 if available
command -v nvm >/dev/null 2>&1 && nvm use 20.18 >/dev/null 2>&1

cd /opt/ViewComfy

echo "======================================"
echo "Starting ViewComfy in production (background)"
echo "Node.js: $(node --version)"
echo "npm: $(npm --version)"
echo "======================================"

# Check if already running
if [ -f .prod-server.pid ]; then
    OLD_PID=$(cat .prod-server.pid)
    if ps -p $OLD_PID > /dev/null 2>&1; then
        echo "⚠ Production server already running (PID: $OLD_PID)"
        echo "Use './stop-prod.sh' to stop it first"
        exit 1
    fi
fi

# Build if no .next/standalone (optional quick check)
if [ ! -d ".next/standalone" ]; then
  echo "No .next found. Building..."
  npm run build || { echo "Build failed"; exit 1; }
fi

# Start Next in production
export HOSTNAME="0.0.0.0"
export PORT=9188
nohup npm start > prod-server.log 2>&1 &
SERVER_PID=$!
echo $SERVER_PID > .prod-server.pid

echo ""
echo "✓ Production server started"
echo "  PID: $SERVER_PID"
echo "  Log: /opt/ViewComfy/prod-server.log"
echo ""
echo "Commands:"
echo "  - View logs: tail -f /opt/ViewComfy/prod-server.log"
echo "  - Stop server: ./stop-prod.sh"
echo "  - Check status: ./status-prod.sh"
echo ""

sleep 4
if ps -p $SERVER_PID > /dev/null 2>&1; then
    echo "✓ Server is running successfully"
else
    echo "✗ Server failed to start, check prod-server.log"
    exit 1
fi
