#!/bin/bash
# Stop ViewComfy Production Server

cd /opt/ViewComfy

PORT="${PORT:-9188}"

# Helper: kill a PID gently then force if needed
kill_pid() {
    local KPID="$1"
    if ps -p "$KPID" > /dev/null 2>&1; then
        echo "Stopping production server (PID: $KPID)..."
        kill "$KPID" 2>/dev/null || true
        sleep 2
        if ps -p "$KPID" > /dev/null 2>&1; then
            echo "Force killing PID: $KPID"
            kill -9 "$KPID" 2>/dev/null || true
        fi
    fi
}

# 1) Stop by PID file if present
if [ -f .prod-server.pid ]; then
    PID=$(cat .prod-server.pid)
    kill_pid "$PID"
    rm -f .prod-server.pid
    echo "✓ PID file removed"
else
    echo "⚠ No PID file found. Attempting to detect and stop listeners on port ${PORT}."
fi

# 2) Ensure no leftover listeners on $PORT (only kill next-server/node/npm-start)
echo "Checking for leftover listeners on port ${PORT}..."
PIDS=$(ss -lptn 2>/dev/null | awk -v p=":${PORT}" '$4 ~ p { if (match($0, /pid=([0-9]+)/, m)) print m[1] }' | sort -u)

for LPID in $PIDS; do
    CMD=$(ps -p "$LPID" -o cmd= 2>/dev/null || true)
    if echo "$CMD" | grep -Eqi "next-server|next start|npm start"; then
        echo "Found leftover process on ${PORT}: PID=${LPID}, CMD=${CMD}"
        kill_pid "$LPID"
    else
        echo "Skip non-ViewComfy process on ${PORT}: PID=${LPID}, CMD=${CMD}"
    fi
done

# Final check
FINAL=$(ss -lptn 2>/dev/null | grep ":${PORT} " || true)
if [ -z "$FINAL" ]; then
    echo "✓ Port ${PORT} is free"
else
    echo "⚠ Port ${PORT} still has listeners:"
    echo "$FINAL"
fi
