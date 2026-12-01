#!/usr/bin/env bash
set -euo pipefail

# Scheduled PostgreSQL backup script for NewsLinks SaaS
# Usage: DATABASE_URL=... R2_BACKUP_BUCKET=... ./scripts/backup-db.sh
TIMESTAMP=$(date -u +"%Y-%m-%dT%H-%M-%SZ")
OUT="/tmp/newslinks-backup-${TIMESTAMP}.sql.gz"

pg_dump "${DATABASE_URL}" | gzip > "${OUT}"
echo "Created backup: ${OUT}"

if command -v aws >/dev/null 2>&1 && [[ -n "${R2_BACKUP_BUCKET:-}" ]] && [[ -n "${R2_ENDPOINT:-}" ]]; then
  aws s3 cp "${OUT}" "s3://${R2_BACKUP_BUCKET}/backups/newslinks-${TIMESTAMP}.sql.gz" --endpoint-url "${R2_ENDPOINT}"
  rm -f "${OUT}"
  echo "Uploaded backup to R2 and cleaned local temp file."
fi
