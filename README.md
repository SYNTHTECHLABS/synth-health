<p align="left"><a href="https://synthtechlabs.github.io/"><img src="docs/logo.png" width="84" alt="SYNTH Tech Labs"></a></p>

# SYNTH.HEALTH

**Project page:** [synthtechlabs.github.io/projects/health](https://synthtechlabs.github.io/projects/health/) · **All SYNTH.UNIVERSE tools:** [synthtechlabs.github.io](https://synthtechlabs.github.io/) · **Help:** [support](https://synthtechlabs.github.io/support/)

**Watchdog over the SYNTH.UNIVERSE services** — checks local health endpoints, shows OK/FAIL + latency, and can optionally fire an Android broadcast (Tasker) on failure.

> Part of **SYNTH.UNIVERSE** · Status: **ALPHA** — installed and set up through the SYNTH.CONTROL launcher on a Galaxy Fold 7 (Termux, Node 24); a real check run against the local Universe ports works (up = OK, down = FAIL). Not yet field-tested over days. Screenshots to follow.

## Principle
- The config holds a list of checks `[{name, url}]`. The defaults are the health URLs of the Universe apps: `control` (4900), `gemini-gateway` (4911), `backup` (4910) — freely editable.
- A run makes one HTTP GET per URL with a short timeout (~2 s) and stores `{name,url,ok,status,latencyMs,ts}` plus a small history.
- **The alert is OFF by default.** When enabled, a failed run fires `am broadcast -a <action>` (default `de.synth.claude.WATCHDOG`) via an argv `spawn` — no external services, no free-form command field.

## Requirements
- Android + Termux, Node ≥ 18. No npm packages.
- For the alert: `am` (Android, present in Termux) + a Tasker profile bound to the action. Not needed without the alert.

## Installation
```bash
bash install.sh
synth-health start
# Browser http://127.0.0.1:4914/ → setup, then configure checks/alert in the dashboard
```

## Usage
Dashboard: checks with OK/FAIL badge + latency · **Check now** · add/remove check + **Save list** · alert toggle + action.
CLI: `synth-health start|stop|restart|status|doctor|logs`.

## API
```
GET  /api/v1/health   (open)  {ok,app,version,setup}
GET  /api/v1/status   (open)  summary + config + results + history
GET  /api/v1/checks   (open)  {checks}
GET  /api/v1/results  (open)  {lastRun,results,history}
POST /api/v1/checks   (token) {checks:[{name,url}]}  → replace list
POST /api/v1/run      (token) check all now → results
POST /api/v1/alert    (token) {enabled:bool, action?}  → toggle alert
```
Mutating endpoints require `X-Synth-Token` + a loopback origin (enforced by synth-kit).

## Optional auto-run
`config.intervalSec` (default 0 = off). ≥ 5 starts a periodic run. A change takes effect only after a restart (`synth-health restart`).

## Tested
`tests/smoke.sh`: setup→token · set checks (self + dead port) · `/run` returns exactly 1 OK + 1 FAIL · `/checks` and `/run` without token → 401 · `/results` readable · alert stays OFF. **green (2026-12-09)**.
Open: continuous operation/interval on device, real Tasker alert, HTTPS targets, many checks.

## Limits
A green `/health` only proves reachability, not the functional correctness of the service. The watchdog runs only while the process is running (mind Android background/dozing; autostart via Termux:Boot is opt-in). License: `pending`.

<!-- credits -->
## Credits

SYNTH.HEALTH builds on the work of these projects. Thank you!

- [Tasker](https://tasker.joaoapps.com/) — João Dias (joaomgcd)
- [Termux](https://termux.dev/) — Termux contributors
- [Node.js](https://nodejs.org/) — OpenJS Foundation

All credits: [synthtechlabs.github.io/credits/](https://synthtechlabs.github.io/credits/). Names and logos belong to their owners; this project is independent and not affiliated with them.
<!-- /credits -->
