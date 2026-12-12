# Third-Party Notices — SYNTH.HEALTH

No bundled runtime dependencies (no node_modules).

External programs (provided by the system, not bundled):
- **am** (Android `activity manager`) — only for the optional alert (`am broadcast`). Present in Termux. Called only when the alert is explicitly enabled.
- **Tasker** (optional, the user's third-party app) — receives the broadcast. Its own license; not part of this project.

Node.js standard modules (MIT): http, https, path, child_process, fs, os, crypto.
