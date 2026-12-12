# Changelog — SYNTH.HEALTH

## [0.1.0] — 2026-12-09 — BETA (testing open)
First blueprint build on `synth-kit.js`. Concepts from `~/.config/synth-health-v2/` (check list `NAME|URL|status-codes`, failed checks → alert) used as reference; new generic, local, dependency-free standalone.

### New
- Watchdog core: editable checks `[{name,url}]`, HTTP/HTTPS GET with timeout, result `{name,url,ok,status,latencyMs,ts}` + small history.
- Default checks = Universe health URLs (control 4900, gemini-gateway 4911, backup 4910).
- API `GET /checks|/results`, `POST /checks|/run|/alert` (token + origin).
- Optional Android broadcast alert (`am broadcast -a <action>`), **default OFF**, argv-only.
- Optional auto-run `intervalSec` (default 0).
- Dashboard (badges/latency, Check now, checks editor, alert toggle), setup wizard, CLI, installer/update/uninstall.
- Tool-free smoke test (1 OK + 1 FAIL, token gate 401, alert default OFF).

### Open
Continuous operation/interval on device, real Tasker alert, HTTPS targets, large checklists, screenshots, license/visibility.
