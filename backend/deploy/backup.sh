#!/usr/bin/env bash
# Nightly backup: PostgreSQL dump + attachment files, last 30 days kept.
# Runs from pm-backup.timer; alerts via Telegram on failure.
set -euo pipefail

BACKUP_DIR=/var/backups/pm
KEEP_DAYS=30
STAMP=$(date +%Y%m%d-%H%M)
TARGET="$BACKUP_DIR/$STAMP"

# shellcheck disable=SC1091
set -a; . /etc/pm/backend.env; set +a

notify() {
  [ -f /etc/pm/monitor.env ] || return 0
  # shellcheck disable=SC1091
  . /etc/pm/monitor.env
  curl -s -m 15 "https://api.telegram.org/bot${TG_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TG_CHAT_ID}" --data-urlencode "text=$1" >/dev/null || true
}
trap 'notify "❌ PM backup uğursuz oldu ($(hostname), $STAMP)"' ERR

mkdir -p "$TARGET"
chmod 700 "$BACKUP_DIR"
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$TARGET/pm.dump"
tar -czf "$TARGET/files.tar.gz" -C "$FILES_DIR" .
sha256sum "$TARGET"/* > "$TARGET/SHA256SUMS"
ln -sfn "$TARGET" "$BACKUP_DIR/latest"
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$KEEP_DAYS" -exec rm -rf {} +
echo "backup ok: $TARGET ($(du -sh "$TARGET" | cut -f1))"
