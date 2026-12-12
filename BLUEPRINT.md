# BLUEPRINT — SYNTH.HEALTH

## In brief
Local watchdog for the SYNTH.UNIVERSE services: an editable list of health URLs is checked via HTTP GET; OK/FAIL + latency are displayed and recorded as history. Optional, disabled-by-default Android broadcast alert (Tasker) on failure.

## Problem/benefit
The Universe consists of several local Node services (control, gemini-gateway, backup …). When one goes down, it often goes unnoticed for a while. SYNTH.HEALTH gives a quick overview (a single "Check now" button) and can optionally alert locally — no cloud, no external dependencies.

## Architecture
```
Browser (+token) → server.js (synth-kit.js)
   Config ~/.config/synth/health/config.json {checks[],timeoutMs,intervalSec,historyLimit,alert{enabled,action}}
   Run:   per check → http/https GET (timeout) → {name,url,ok,status,latencyMs,ts}
   State (RAM): lastResults + small history
   Alert (opt., OFF): spawn('am',['broadcast','-a',action, ...])  — only on fail & enabled
```
Zero-dep (Node standard modules `http`/`https`/`child_process`). Queries are plain GETs.

## Data model
- `check = {name, url}` (http/https only; intended for 127.0.0.1 endpoints, but free).
- `result = {name, url, ok, status, latencyMs, ts}` — `ok = status 200–399` within timeout, otherwise `false` (status 0).
- `history[] = {ts,total,ok,fail}` (capped at `historyLimit`).

## Workflow (MVP)
Setup (port) → default checks set → add/remove checks in the dashboard → **Check now** → read badges/latency → optionally enable the alert + set the action.

## Security
See SECURITY.md. Core rules: loopback binding; token + origin for all mutating endpoints; alert only as a fixed argv list (`am broadcast -a <action>`), action strictly validated (`[A-Za-z0-9_.]`); default OFF; no free-form command field; no secrets in logs/URLs.

## Tested
`tests/smoke.sh` covers the MVP acceptance: token, set checks, 1 OK + 1 FAIL, token gate (401), reading results, alert default OFF. Open: continuous operation/`intervalSec` on device, real Tasker alert, HTTPS targets, large checklists, Android background execution/dozing.

## License
`pending`. Own code dependency-free; `am` is an Android system command (not bundled).
