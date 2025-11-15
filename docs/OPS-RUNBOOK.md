Ops Runbook: Single Instance + Workflow Load

When Playground shows empty workflow or unexpected UI after refresh, follow this quick runbook to ensure only one server instance is running and the server-managed workflow is in place.

Symptoms
- Playground cannot load workflow; new tab shows an unexpected page.
- Mixed or stale UI (different behavior between refreshes).
- Build log shows ENOENT for view_comfy.json.

1) Verify Unique Instance On Port 9188
- Check prod/dev status:
```
./status-prod.sh
./status-dev.sh
```
- Inspect listeners on 9188 and next-server processes:
```
ss -lptn | grep 9188
ps aux | egrep "next start|next-server" | grep -v grep
```
- If a stale next-server is still bound to 9188, stop/kill and restart:
```
./stop-prod.sh
# If needed, kill any leftover next-server by PID:
kill <PID>
```

2) Clean Restart (Production)
```
./start-prod-background.sh
./status-prod.sh
```
- Expect: a single next-server listening on 0.0.0.0:9188 and Ready.

3) Ensure Server‑Managed Workflow Exists
- Server loads Playground config in this order:
  - server_workflows/active/view_comfy.json
  - <repo_root>/<VIEW_COMFY_FILE_NAME or view_comfy.json>
- Recommended: keep a single source of truth at server_workflows/active/view_comfy.json.
- Create folders if missing:
```
mkdir -p server_workflows/active server_workflows/archive
```
- Save via UI (Editor → Save To Server (Active)), or via API:
```
curl -X POST http://localhost:9188/api/admin/workflows/save \
  -H "Content-Type: application/json" \
  -d '{"viewComfyJSON": { "file_type": "view_comfy", "file_version": "1.0.0", "version": "0.0.1", "appTitle": "", "appImg": "", "workflows": [ /* ... */ ] }}'
```
- Optional protection: set ADMIN_TOKEN env and pass header:
```
-H "x-admin-token: <YOUR_TOKEN>"
```

4) Validate API And Files
- Check what Playground will load:
```
curl -s http://localhost:9188/api/playground | jq .
```
- Verify active file present:
```
ls -la server_workflows/active/view_comfy.json
```

5) Common Pitfalls
- Multiple instances: a stale next-server still bound to 9188; always use ./stop-prod.sh then verify with ss/ps.
- Missing server_workflows/active/view_comfy.json: Playground has nothing to load; save active config.
- NEXT_PUBLIC_VIEW_MODE="true" without view_comfy.json at repo root: causes build-time ENOENT; prefer server_workflows/active/view_comfy.json to avoid noise.
- Editor only vs Playground only:
  - Set NEXT_PUBLIC_EDITOR_ENABLED="false" to hide editor for end users (only Playground visible).
  - Users do not need localStorage; Playground reads server-managed config.

6) Quick Checklist
- One instance only on 9188: ok
- ./status-prod.sh: RUNNING and Ready
- Active config at server_workflows/active/view_comfy.json: exists
- curl /api/playground returns valid JSON: ok
- Optional: protect save API with ADMIN_TOKEN

