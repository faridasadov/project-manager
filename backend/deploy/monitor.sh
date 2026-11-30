#!/usr/bin/env bash
# PM server monitor — runs every 5 minutes (pm-monitor.timer).
# Sends a Telegram message only when a check changes state (problem / resolved).
set -uo pipefail

ENV_FILE=/etc/pm/monitor.env
STATE_DIR=/var/lib/pm-monitor
DISK_LIMIT_PERCENT=80
MEM_LIMIT_PERCENT=90

# shellcheck disable=SC1090
. "$ENV_FILE"
mkdir -p "$STATE_DIR"

notify() {
  curl -s -m 15 "https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TG_CHAT_ID}" --data-urlencode "text=$1" >/dev/null
}

# check <name> <ok:0|1> <detail>
check() {
  local name="$1" ok="$2" detail="$3" file="$STATE_DIR/$1"
  local previous="ok"
  [ -f "$file" ] && previous=$(cat "$file")
  if [ "$ok" -eq 0 ] && [ "$previous" = "ok" ]; then
    echo "fail" > "$file"
    notify "❌ PM server ($(hostname)): ${name} — ${detail}"
  elif [ "$ok" -eq 1 ] && [ "$previous" = "fail" ]; then
    echo "ok" > "$file"
    notify "✅ PM server: ${name} yenidən qaydasındadır"
  fi
}

for svc in pm-backend postgresql nginx; do
  systemctl is-active --quiet "$svc"; rc=$?
  check "service-$svc" $((rc == 0)) "$svc servisi işləmir"
done

health=$(curl -s -m 10 http://127.0.0.1:8787/health || true)
[[ "$health" == *'"db":"ok"'* ]]; rc=$?
check "api-health" $((rc == 0)) "backend /health cavab vermir"

code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H 'Host: pm.manager.az' http://127.0.0.1/ || echo 000)
[ "$code" = "200" ]; rc=$?
check "website" $((rc == 0)) "sayt HTTP ${code} qaytarır"

disk=$(df --output=pcent / | tail -1 | tr -dc '0-9')
[ "$disk" -lt "$DISK_LIMIT_PERCENT" ]; rc=$?
check "disk" $((rc == 0)) "disk ${disk}% doludur"

mem=$(free | awk '/Mem:/ {printf "%d", ($2-$7)*100/$2}')
[ "$mem" -lt "$MEM_LIMIT_PERCENT" ]; rc=$?
check "memory" $((rc == 0)) "RAM ${mem}% istifadədədir"

if [ -d /etc/letsencrypt/live/pm.manager.az ]; then
  end=$(openssl x509 -enddate -noout -in /etc/letsencrypt/live/pm.manager.az/cert.pem | cut -d= -f2)
  days=$(( ($(date -d "$end" +%s) - $(date +%s)) / 86400 ))
  [ "$days" -gt 10 ]; rc=$?
  check "certificate" $((rc == 0)) "HTTPS sertifikatının bitməsinə ${days} gün qalıb"
fi
