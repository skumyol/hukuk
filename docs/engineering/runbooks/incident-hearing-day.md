# Runbook: VPS Down on a Hearing Day

**SPEC-007 §5** — Incident response for VPS outage during critical legal deadlines.

## Severity: P0

A hearing-day outage directly impacts the avukat's ability to manage deadlines and hearings. Treat as highest priority.

## Triage (0–5 min)

1. **Check if it's you or the VPS:**
   ```bash
   ssh deploy@<vps-ip> "docker compose -f hukukai/docker-compose.prod.yml ps"
   ```
   - If SSH works but containers are down → restart services
   - If SSH times out → VPS is down (Hetzner outage or host crash)

2. **Check Hetzner status:**
   - https://status.hetzner.com
   - Hetzner console: https://console.hetzner.cloud

3. **Check from a different network** (mobile hotspot) to rule out local network issues

## Communication (5–10 min)

1. **Notify the avukat** via phone/SMS:
   - "Sistem geçici olarak erişilemez durumda. Duruşma saatleri ve süreler manuel takip ediliyor. En kısa sürede düzeltilecek."
   - Offer to manually check deadlines from the latest backup if needed

2. **If outage > 15 min:** notify via email with estimated recovery time

## Recovery: VPS down (10–60 min)

### Option A: Hetzner reboot (fastest)

1. Reboot from Hetzner console (soft reboot first, hard reboot if unresponsive)
2. Wait 2–3 min for boot
3. SSH in and verify:
   ```bash
   docker compose -f hukukai/docker-compose.prod.yml up -d
   ./run_prod.sh migrate
   ```
4. Verify health: `curl http://localhost:4000/api/health.check`

### Option B: New VPS from backup (30–120 min)

1. Provision a new Hetzner VPS (same or larger spec)
2. Install Docker + dependencies
3. Clone repo, copy `.env` and `secrets.enc.yaml` from secure storage
4. Decrypt secrets: `SOPS_AGE_KEY_FILE=age.key ./scripts/secrets-decrypt.sh`
5. Start infra: `docker compose -f docker-compose.prod.yml up -d`
6. Restore latest backup:
   ```bash
   # Download from S3 if not local
   pg_restore -U hukukai -d hukukai --no-owner --no-privileges backups/hukukai_*.sql.gz
   ```
7. Run migrations: `./run_prod.sh migrate`
8. Start app services: `bun run dev:web & bun run dev:api &`
9. Update DNS A record to new VPS IP
10. Verify: `curl https://<domain>/api/health.check`

### Option C: Hot-standby failover (if configured)

If a hot-standby replica VPS is configured:
1. Promote replica to primary
2. Update DNS A record to replica IP
3. Verify health check

## Post-incident (within 24h)

1. **Document the incident:**
   - Start time, detection time, recovery time
   - Root cause
   - Impact (which tenants, how long, what was missed)
   - Actions taken

2. **Run a restore drill** to verify backups are intact: `./scripts/restore-drill.sh`

3. **Update monitoring:**
   - Add alerting for the failure mode (e.g., Hetzner status page webhook, uptime monitor)
   - Consider configuring a hot-standby if not already in place

4. **Review with avukat:**
   - Were any deadlines missed? If so, immediate manual remediation
   - Were any hearings impacted? If so, document for the client

## Prevention

- Configure uptime monitoring (e.g., UptimeRobot, Better Stack) on `https://<domain>/api/health.ping`
- Configure Hetzner status page notifications
- Keep at least 3 days of backups off-VPS
- Test restore drill weekly (automated via cron)
- Consider hot-standby replica for hearing-day-critical deployments
