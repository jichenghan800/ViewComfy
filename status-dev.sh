#!/bin/bash
# Check ViewComfy Development Server Status

cd /opt/ViewComfy

echo "======================================"
echo "ViewComfy Development Server Status"
echo "======================================"

if [ -f .dev-server.pid ]; then
    PID=$(cat .dev-server.pid)
    if ps -p $PID > /dev/null 2>&1; then
        echo "Status: ✓ RUNNING"
        echo "PID: $PID"
        echo ""
        echo "Process info:"
        ps -p $PID -o pid,cmd,etime,%cpu,%mem
        echo ""
        echo "Listening on:"
        netstat -tlnp 2>/dev/null | grep $PID || ss -tlnp 2>/dev/null | grep $PID || echo "  http://localhost:9188 (default)"
        echo ""
        echo "Recent logs (last 20 lines):"
        echo "--------------------------------------"
        tail -20 dev-server.log 2>/dev/null || echo "No log file found"
    else
        echo "Status: ✗ NOT RUNNING (stale PID file)"
        rm -f .dev-server.pid
    fi
else
    echo "Status: ✗ NOT RUNNING"
fi

echo ""
