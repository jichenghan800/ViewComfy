# ViewComfy Server Management Guide

## Server Status: ✓ RUNNING

### Quick Commands

```bash
# Check server status
./status-dev.sh

# View live logs
tail -f dev-server.log

# Stop server
./stop-dev.sh

# Restart server
./stop-dev.sh && ./start-dev-background.sh
```

### Server Information

- **URL**: http://localhost:9188
- **Node.js Version**: v20.18.3
- **npm Version**: 10.8.2
- **Process Management**: nohup (survives terminal exit)
- **Log File**: `/opt/ViewComfy/dev-server.log`
- **PID File**: `/opt/ViewComfy/.dev-server.pid`

### Important Notes

1. **Background Mode**: The server runs in the background and will NOT stop when you close the terminal.

2. **File API Fix**: The `ReferenceError: File is not defined` error has been resolved by upgrading from Node.js v18 to v20.18.3.

3. **Automatic Restart**: If the server crashes, you need to manually restart it using `./start-dev-background.sh`.

4. **Resource Management**: Monitor server logs regularly for any issues:
   ```bash
   tail -100 dev-server.log
   ```

### Environment Configuration

Edit `.env` file to configure:
- ComfyUI connection
- ViewComfy Cloud integration
- User management (Clerk)
- View mode settings

See CLAUDE.md for detailed environment variable documentation.

### Debugging

- **Node.js Debugger**: ws://127.0.0.1:9229
- **Next.js Router Debugger**: ws://127.0.0.1:9230
- Use Chrome DevTools or VS Code to connect

### Troubleshooting

**Server not starting?**
```bash
# Check logs
cat dev-server.log

# Verify Node version
node --version  # Should be v20.18.3

# Clean and reinstall
rm -rf node_modules .next
npm install
./start-dev-background.sh
```

**Port 9188 already in use?**
```bash
# Find process using port 9188
lsof -i :9188

# Kill it if needed
kill -9 <PID>
```

**Want to use a different port?**
Edit `package.json` scripts section or set PORT environment variable.

### Ops Runbook
- For recurring issues like “workflow not loading” or “multiple instances” on 9188, see docs/OPS-RUNBOOK.md for a concise checklist (single instance verification, stop/kill/restart, and ensuring server_workflows/active/view_comfy.json exists). This is the canonical playbook to follow before deeper debugging.

---
Generated: $(date)
