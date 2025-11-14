#!/bin/bash
# Stop ViewComfy Production Server

cd /opt/ViewComfy

if [ ! -f .prod-server.pid ]; then
    echo "⚠ No PID file found. Production server may not be running."
    exit 1
fi

PID=$(cat .prod-server.pid)

if ps -p $PID > /dev/null 2>&1; then
    echo "Stopping production server (PID: $PID)..."
    kill $PID
    sleep 2
    if ps -p $PID > /dev/null 2>&1; then
        echo "Force killing..."
        kill -9 $PID
    fi
    rm -f .prod-server.pid
    echo "✓ Production server stopped"
else
    echo "⚠ Process $PID not found. Cleaning up PID file."
    rm -f .prod-server.pid
fi

