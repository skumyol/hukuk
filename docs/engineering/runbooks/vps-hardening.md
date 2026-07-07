# Runbook: VPS Hardening

**SPEC-007 §6** — VPS security baseline for the Hetzner production host.

## SSH

- SSH keys only — disable password auth:
  ```
  # /etc/ssh/sshd_config
  PasswordAuthentication no
  PubkeyAuthentication yes
  PermitRootLogin no
  ```
- Restart: `systemctl restart sshd`
- Deploy user: `adduser --system --group deploy`
- Add deploy user to docker group: `usermod -aG docker deploy`

## Firewall (UFW)

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp        # SSH (restrict to known IPs if possible)
ufw allow 80/tcp        # HTTP (Caddy redirect)
ufw allow 443/tcp       # HTTPS (Caddy)
ufw enable
```

**Not exposed:** Postgres (5432), PgBouncer (6432), Kratos (4433/4434), API (4000), Worker, Mailpit. All bound to `127.0.0.1` in `docker-compose.prod.yml`.

## fail2ban

```bash
apt install fail2ban
```

Config (`/etc/fail2ban/jail.local`):
```ini
[sshd]
enabled = true
maxretry = 3
bantime = 3600
findtime = 600
```

## Automatic security updates

```bash
apt install unattended-upgrades
dpkg-reconfigure -plow unattended-upgrades
```

## Full-disk encryption

Hetzner VPS images don't support FDE at provisioning. Options:
1. **LUKS on a data volume** — encrypt the Docker data partition (recommended for pilot)
2. **Hetzner encrypted volumes** — if available in your region
3. **Application-level encryption** — per-tenant envelope encryption (SPEC-001 D10) protects data at rest regardless

For the pilot, option 3 (envelope encryption) is the primary control; FDE is defense-in-depth.

## Container security

- All containers run as non-root (verified in `docker-compose.prod.yml`)
- App DB role (`hukukai_app`) is `NOSUPERUSER NOBYPASSRLS` — cannot bypass RLS
- Postgres port bound to `127.0.0.1:5432` only
- PgBouncer port bound to `127.0.0.1:6432` only

## Minimal packages

```bash
# Remove unnecessary packages
apt purge -y rpcbind nfs-common portmap
apt autoremove -y
```

## Verification checklist

- [ ] `ssh root@vps` fails (key-only, no root login)
- [ ] `ufw status` shows only 22/80/443
- [ ] `fail2ban-client status sshd` shows jail active
- [ ] `psql -h <public-ip> -p 5432` times out (DB not exposed)
- [ ] `curl https://<domain>/api/health.check` returns 200
- [ ] `curl http://<public-ip>:4000/api/health.ping` times out (API not exposed)
