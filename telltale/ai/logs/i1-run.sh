#!/bin/bash
# I1 referee-fixture run on target B. Deploys main@95ccc83, seeds a signed F1,
# runs the AI explainer's --referee-fixtures (no provider, no key), reads back.
set -uo pipefail
MAIN="~/Personal Projects/QNX-hackathon"
DEP="~/Personal Projects/QNX-hackathon-worktrees/main-95ccc83"
AI="~/Personal Projects/QNX-hackathon-worktrees/ai/telltale/ai"
unset QNX_SSH_PORT QNX_TELEMETRY_PORT QNX_TARGET_DIR QNX_HOSTNAME QNX_GUEST_MAC GEMINI_API_KEY ANTHROPIC_API_KEY
source "$MAIN/tools/qemu/target-b.env"
[ "$QNX_SSH_PORT" = 2223 ] && [ "$QNX_TELEMETRY_PORT" = 9091 ] || { echo "REFUSE: port assertion failed"; exit 3; }
LOCK="$QNX_TARGET_DIR/LOCK"; ARC="${TT_REAL_HOME:-$HOME}/qnx-targets/lock-archive"
mkdir "$LOCK" 2>/dev/null || { echo "REFUSE: $LOCK held by $(cat "$LOCK/owner" 2>/dev/null)"; exit 4; }
trap 'mkdir -p "$ARC" && mv "$LOCK" "$ARC/qemu-aarch64le-b-LOCK-i1-$(date +%s)" && echo "### lock released $(date -u +%FT%TZ)"' EXIT
echo tt-qnx-principal-claude >"$LOCK/owner"; echo "i1 $(date -u +%FT%TZ)" >"$LOCK/since"
S="$DEP/tools/qemu/ssh.sh"; H=http://localhost:9091
echo "### I1 mock-provider referee fixtures, target B (ssh 2223, http 9091), $(date -u +%FT%TZ)"
echo "### deployed: main $(git -C "$DEP" rev-parse --short=7 HEAD); explainer: tt/ai $(git -C "$AI" rev-parse --short=7 HEAD) (telltale/ai/dist rebuilt with npm run build)"
echo "### guest hostname: $("$S" hostname)"
echo "### stop + archive state"
"$DEP/telltale/qnx/deploy.sh" --stop || { echo "STOP FAILED"; exit 5; }
"$S" 'set -e; cd /data/telltale; a=archive-i1-$(date +%s); mkdir $a
  for f in detect.log events.1.jsonl events.jsonl ledger.count ledger.log obd_blocked runtime state super.state super.log; do
    if [ -e $f ]; then mv $f $a/; fi; done; echo "archived to /data/telltale/$a"' || { echo "ARCHIVE FAILED"; exit 5; }
echo "### deploy main@95ccc83 (TT_RELEASE=1)"
(cd "$DEP" && TT_RELEASE=1 telltale/qnx/deploy.sh 2>&1 | tail -3); rc=${PIPESTATUS[0]}
[ "$rc" = 0 ] || { echo "DEPLOY FAILED rc=$rc"; exit 5; }
echo "### web chip: $(curl -sS --max-redirs 0 "$H/" | grep -o 'dashboard build [0-9a-z-]*' | head -n 1)"
echo "### seed a signed synthetic week (ttctl seed-week 7)"
"$S" 'n=0; until /data/telltale/ttctl seed-week 7 2>/tmp/i1seed.err; do
    grep -q "temporarily unavailable" /tmp/i1seed.err || { cat /tmp/i1seed.err; exit 1; }
    n=$((n + 1)); [ $n -lt 30 ] || { echo "no GPS fix for 30 s"; exit 1; }; sleep 1; done
  echo "seed-week ok after waiting $n s for the first GPS fix (EAGAIN before it)"
  grep "seeded [0-9]* synthetic cloud receipts" /data/telltale/super.log | tail -n 1' 2>&1 || { echo "SEED FAILED"; exit 5; }
for i in $(seq 1 30); do curl -sS --max-redirs 0 "$H/api/facts" | grep -q '"id":"F1".*"chain_verified":true' && break; sleep 1; done
echo "(waited $i s for F1 in /api/facts)"
echo "### F1 before the fixtures (GET /api/facts):"
curl -sS --max-redirs 0 "$H/api/facts" | tr '}' '\n' | grep '"id":"F1"'; echo
echo "### explainer: npm start -- --referee-fixtures (AI_MOCK unset; GEMINI_API_KEY/ANTHROPIC_API_KEY unset; GEMINI_ENV_FILE=/dev/null)"
(cd "$AI" && env -u AI_MOCK -u GEMINI_API_KEY -u ANTHROPIC_API_KEY GEMINI_ENV_FILE=/dev/null \
  FACTS_URL=http://localhost:9091 INSIGHTS_URL=http://localhost:9091 npm start --silent -- --referee-fixtures 2>&1)
echo "### explainer exit=$?"
echo "### readback GET /api/insights (newest entries):"
curl -sS --max-redirs 0 "$H/api/insights" | tr '\n' ' ' | grep -o '{[^{}]*"source":"ai"[^{}]*}' | tail -n 3
echo "### readback GET /api/state (insight fields):"
curl -sS --max-redirs 0 "$H/api/state" | grep -o '"insight[^]]*' | head -c 1200; echo
echo "### QNX referee verdicts (tail of /data/telltale/detect.log):"
"$S" 'tail -n 8 /data/telltale/detect.log' 2>&1
echo "### for comparison: AI_MOCK=1 npm start (offline; contacts no host)"
(cd "$AI" && env -u GEMINI_API_KEY -u ANTHROPIC_API_KEY GEMINI_ENV_FILE=/dev/null AI_MOCK=1 npm start --silent 2>&1)
echo "### offline exit=$?"
