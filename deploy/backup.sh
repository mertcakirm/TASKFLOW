#!/bin/sh
# "once": tek yedek alır. Parametresiz: her gün yedek alır.
set -eu
umask 077
dir="${BACKUP_DIR:-/backups}"

if [ "${1:-}" = once ]; then
  file="$dir/taskflow-$(date -u +%Y%m%dT%H%M%SZ).sql"
  trap 'rm -f "$file.partial"' EXIT
  mysqldump --protocol=TCP --host="$DB_HOST" --port="${DB_PORT:-3306}" --user="$DB_USER" \
    --single-transaction --no-tablespaces --set-gtid-purged=OFF "$DB_NAME" > "$file.partial"
  gzip -c "$file.partial" > "$file.gz"
  echo "Yedek alındı: $file.gz"
  # Sadece başarılı bir yedekten sonra eskiler silinir
  find "$dir" -name 'taskflow-*.sql.gz' -mtime +14 -delete
  exit 0
fi

while true; do
  sh "$0" once || echo 'YEDEK ALINAMADI' >&2
  sleep 86400
done
