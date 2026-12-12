#!/data/data/com.termux/files/usr/bin/bash
# SYNTH.HEALTH — Smoke/MVP test (tool-free, only curl + node).
# Proves: setup→token; checks settable; /run returns 1x OK + 1x FAIL;
# /run WITHOUT token → 401 (token gate). Alert stays OFF (no am call).
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVER="$HERE/src/server.js"
TMP="$(mktemp -d "${TMPDIR:-$HOME/.cache}/health-smoke.XXXXXX")"
export SYNTH_HEALTH_CONFIG_DIR="$TMP/config"
export SYNTH_HEALTH_DATA_DIR="$TMP/data"
PORT=$(node -e "const n=require('net');const s=n.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>console.log(p))})"); DEAD=59999; FAIL=0
pass(){ echo "  ✓ $*"; }; fail(){ echo "  ✗ $*"; FAIL=1; }
wait_port(){ for i in $(seq 1 30); do curl -s -m1 "http://127.0.0.1:$1/api/v1/health" >/dev/null 2>&1 && return 0; node -e "setTimeout(function(){},300)" 2>/dev/null; done; return 1; }
jget(){ node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{let v=JSON.parse(s);for(const k of process.argv[1].split('.'))v=v&&v[k];console.log(v==null?'':v)}catch(e){console.log('')}})" "$1"; }
countok(){ node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{let v=JSON.parse(s);console.log((v.results||[]).filter(r=>r.ok===$1).length)}catch(e){console.log('x')}})"; }

echo "== SYNTH.HEALTH Smoke =="; echo "tmp: $TMP"
node --check "$SERVER" && pass "node --check" || { fail "syntax error"; exit 1; }

# 1) Start (setup mode) + setup → token
SYNTH_HEALTH_PORT=$PORT setsid nohup node "$SERVER" >"$TMP/s1.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "start"; cat "$TMP/s1.log"; kill $SRV 2>/dev/null; exit 1; }
R=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/setup" -H 'Content-Type: application/json' -d "{\"port\":$PORT}")
TOKEN=$(echo "$R" | jget token)
[ -n "$TOKEN" ] && pass "setup token received" || fail "no token"
kill $SRV 2>/dev/null; node -e "setTimeout(function(){},500)" 2>/dev/null

# 2) Restart (configured mode)
SYNTH_HEALTH_PORT=$PORT setsid nohup node "$SERVER" >"$TMP/s2.log" 2>&1 < /dev/null & SRV=$!
wait_port "$PORT" || { fail "restart"; cat "$TMP/s2.log"; kill $SRV 2>/dev/null; exit 1; }

# 3) Set checks: one on OUR OWN /health (ok), one on a dead port (fail)
BODY="{\"checks\":[{\"name\":\"self\",\"url\":\"http://127.0.0.1:$PORT/api/v1/health\"},{\"name\":\"dead\",\"url\":\"http://127.0.0.1:$DEAD/x\"}]}"
R=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/checks" -H "X-Synth-Token: $TOKEN" -H 'Content-Type: application/json' -d "$BODY")
N=$(curl -s "http://127.0.0.1:$PORT/api/v1/checks" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{console.log((JSON.parse(s).checks||[]).length)}catch(e){console.log(0)}})")
[ "$N" = "2" ] && pass "2 checks set" || fail "checks count=$N"

# 4) Set checks WITHOUT token → 401 (token gate on mutating)
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:$PORT/api/v1/checks" -H 'Content-Type: application/json' -d "$BODY")
[ "$C" = "401" ] && pass "POST /checks without token → 401" || fail "token gate /checks ($C)"

# 5) /run WITH token → 1x OK + 1x FAIL
RUN=$(curl -s -X POST "http://127.0.0.1:$PORT/api/v1/run" -H "X-Synth-Token: $TOKEN")
OKN=$(echo "$RUN" | countok true)
FLN=$(echo "$RUN" | countok false)
[ "$OKN" = "1" ] && pass "/run: exactly 1 OK" || fail "OK count=$OKN (exp. 1)"
[ "$FLN" = "1" ] && pass "/run: exactly 1 FAIL" || fail "FAIL count=$FLN (exp. 1)"

# 6) /run WITHOUT token → 401
C=$(curl -s -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:$PORT/api/v1/run")
[ "$C" = "401" ] && pass "POST /run without token → 401" || fail "token gate /run ($C)"

# 7) Results persistently readable (GET /results, open)
LR=$(curl -s "http://127.0.0.1:$PORT/api/v1/results" | jget results.0.name)
[ -n "$LR" ] && pass "GET /results returns latest results" || fail "no results in /results"

# 8) Alert stayed OFF (default) — status.config.alert.enabled == false
AE=$(curl -s "http://127.0.0.1:$PORT/api/v1/status" | jget config.alert.enabled)
[ "$AE" = "false" ] && pass "alert OFF by default" || fail "alert default=$AE"

kill $SRV 2>/dev/null; rm -rf "$TMP"
echo "========================"
[ "$FAIL" = 0 ] && { echo "ALL TESTS PASSED"; exit 0; } || { echo "FAILED"; exit 1; }
