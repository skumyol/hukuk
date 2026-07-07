# Runbook: Backup & Restore

**SPEC-007 §5 (D22)** — Backup schedule, restore drill procedure, and RTO/RPO targets.

## RTO/RPO targets (pilot)

| Metric | Target | How |
|--------|--------|-----|
| **RPO** | < 24h | Daily `pg_dump` at 02:00 |
| **RTO** | < 2h | Restore from latest backup + restart services |

## Backup

### What is backed up

1. **Postgres (app DB)** — `pg_dump --format=custom --compress=9`
2. **Postgres (Kratos DB)** — same format, separate dump
3. **Object storage blobs** — versioning + lifecycle on the S3 bucket (configured at provider level)

### Schedule

Cron template (see `hukukai/scripts/backup.cron`):

```
# Daily backup at 02:00
0 2 * * * /path/to/hukukai/scripts/backup.sh >> /var/log/hukukai-backup.log 2>&1
# Weekly restore drill at 04:00 on Sundays
0 4 * * 0 /path/to/hukukai/scripts/restore-drill.sh >> /var/log/hukukai-restore-drill.log 2>&1
```

### Setup

1. Ensure `.env` has `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` set
2. (Optional) Configure S3 upload by setting `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
3. Install cron template: `crontab hukukai/scripts/backup.cron`
4. Verify first run: `./hukukai/scripts/backup.sh && ls -la hukukai/backups/`

### Retention

- **Local:** 7 days (configurable via `BACKUP_RETENTION_DAYS`)
- **S3:** 30 days via bucket lifecycle policy (configure at provider level)

### Off-VPS requirement

Backups **must** go to a different provider/region than the VPS. Options:
- Hetzner Object Storage (different location than VPS)
- DigitalOcean Spaces (different region)
- AWS S3 Glacier (cheapest, for cold archive)

## Restore drill

### Procedure

1. `restore-drill.sh` runs automatically weekly via cron
2. It creates a scratch database (`hukukai_restore_test`), restores the latest backup, verifies:
   - Table count matches
   - Key tables (`tenant`, `audit_event`, `matter`, `client`, `deadline`) have rows
   - RLS policies exist
   - Extensions (`vector`, `pgcrypto`, `uuid-ossp`) are installed
3. Scratch DB is dropped after verification
4. Check `/var/log/hukukai-restore-drill.log` for results

### Manual restore (disaster scenario)

```bash
# 1. Stop services
./run_prod.sh stop

# 2. Drop and recreate the database
psql -U hukukai -d postgres -c "DROP DATABASE hukukai;"
psql -U hukukai -d postgres -c "CREATE DATABASE hukukai;"

# 3. Restore from backup
pg_restore -U hukukai -d hukukai --no-owner --no-privileges hukukai/backups/hukukai_YYYYMMDD_HHMMSS.sql.gz

# 4. Restore Kratos DB (if needed)
psql -U hukukai -d postgres -c "DROP DATABASE kratos;"
psql -U hukukai -d postgres -c "CREATE DATABASE kratos;"
pg_restore -U hukukai -d kratos --no-owner --no-privileges hukukai/backups/kratos_YYYYMMDD_HHMMSS.sql.gz

# 5. Run migrations to ensure schema is current
./run_prod.sh migrate

# 6. Start services
./run_prod.sh start

# 7. Verify
curl http://localhost:4000/api/health.check
```

## Secrets/keys recovery

Losing the age private key or per-tenant data encryption keys = **unrecoverable data**. Treat as P0.

- Store age private key in at least 2 locations (e.g., 1Password + offline USB)
- Document the recovery procedure: who has access, how to retrieve, how to re-encrypt
