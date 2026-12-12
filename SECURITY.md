# Security — SYNTH.HEALTH

| Risk | Measure |
|---|---|
| Unauthorized action | Token (`X-Synth-Token`, timing-safe) + origin check (loopback:port only) for all mutating endpoints (`POST /checks|/run|/alert`), enforced by `synth-kit`. Binding fixed to `127.0.0.1`. |
| Arbitrary commands / command injection | Alert only as a **fixed argv list** via `spawn('am',['broadcast','-a',action,…])`, **no shell**, no free-form command field. Action strictly validated (`^[A-Za-z0-9_.]{1,100}$`), otherwise default `de.synth.claude.WATCHDOG`. |
| Unwanted alert | Alert **default OFF**; fires only on `enabled && fail>0`. Toggling is token-protected only. Disabled in tests. |
| Unchecked target URL | Only `http:`/`https:` allowed; name/URL capped (64/300 chars), list limited to 100 checks. Intended for local (127.0.0.1) endpoints. |
| Resources / hangs | Hard timeout per check (default 2 s, 0.2–30 s), response body is discarded (only the status counts), one run at a time (re-entrancy guard). |
| Data leakage | No secrets stored/logged; results are only `name/url/status/latency/ts`. Body limit from the kit. |

## Limits
- A green `/health` only proves reachability, not the functional correctness of the target service.
- The watchdog runs only while the Node process is running. Android background execution/dozing can delay periodic runs (`intervalSec`); autostart via Termux:Boot is **opt-in**.
- A server-side alert does not help if the device itself fails completely.
- No TLS (loopback). Token in the browser's localStorage (device = trust boundary).

## Before release
Secret scan; no real hosts/tokens in demos/screenshots; `am`/Tasker dependency documented in THIRD_PARTY_NOTICES.
