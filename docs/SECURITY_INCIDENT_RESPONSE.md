# Security, Operations & Incident Response Plan

## 1. Access Control & MFA Policy (Mandatory Ops Baseline)

This application exposes **no user or admin login UI**; administrative privileges live exclusively at the infrastructure/platform plane. Enforce phishing-resistant MFA (WebAuthn passkey or authenticator app TOTP) and least-privilege roles across every service:

- **GitHub (`Kebadan-2704/TrinityPrayerHouseMadukkarai`)**: Enforce org/account 2FA, require PR status checks (`Audit, Lint, Typecheck, Test & Build`) before merging to `main`.
- **Vercel (`trinity-prayer-house-madukkarai`)**: Enforce team MFA, configure Function Region closest to users & DB (`bom1` Mumbai / `sin1` Singapore), store secrets strictly in Vercel Encrypted Environment Variables.
- **Supabase**: Enforce 2FA, keep zero-anon RLS (`supabase.sql` + `supabase-admin-rls.sql`), never expose `SUPABASE_SERVICE_ROLE_KEY` to client bundles or logs.
- **Google / Gmail (`GMAIL_USER`)**: Enable 2-Step Verification and issue a dedicated Gmail App Password used solely for website SMTP.
- **Domain Registrar (`trinityprayerhouse.com`)**: Enable MFA + Registrar Lock + DNSSEC where supported.

---

## 2. Vercel WAF & Rate-Limit Rules (Staged Rollout)

Run with `vercel link` from the repo root. Stage every rule in `log` mode first, inspect `/firewall/traffic`, then switch to `deny` / `rate_limit`:

```bash
# 1. Log common exploit scanner probes first
vercel firewall rules add "Log exploit probes" \
  --condition '{"type":"path","op":"inc","value":["/wp-admin","/.env","/.git","/phpmyadmin","/xmlrpc.php"]}' \
  --action log --yes

# 2. Rate-limit interactive API routes at the edge (excluding ISR /api/latest-sermon)
vercel firewall rules add "Rate limit API" \
  --condition '{"type":"path","op":"pre","value":"/api/"}' \
  --condition '{"type":"path","op":"eq","neg":true,"value":"/api/latest-sermon"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 60 \
  --rate-limit-keys ip \
  --rate-limit-action log \
  --yes

# Review staged diff and publish
vercel firewall diff
vercel firewall publish --yes
```

After 24–48 hours of clean logs, update `"Log exploit probes"` to `--action deny` and `"Rate limit API"` to `--rate-limit-action rate_limit`, then publish again.

---

## 3. Uptime Monitoring & Alerting

- Point external uptime monitoring (e.g., Better Stack or UptimeRobot, 1–5 min interval) at:
  - `https://trinityprayerhouse.com/` (expect HTTP 200)
  - `https://trinityprayerhouse.com/api/health` (expect HTTP 200 `{ "ok": true }`)
  - Optional authenticated deep DB readiness check: `GET https://trinityprayerhouse.com/api/health-check?deep=1` with `Authorization: Bearer <HEALTHCHECK_SECRET>`.
- Alert on 2 consecutive failures or latency > 3000 ms.
- Review Vercel Speed Insights, Web Vitals, `vercel logs -q level:error --since 24h`, and `vercel traces search` weekly.

---

## 4. Automated Database Backups

- **Supabase Pro+**: Verify daily automatic backups + PITR in Supabase Project Settings.
- **Supabase Free Tier**: Configure GitHub Actions repository secrets `SUPABASE_DB_URL` (direct read-only/dump connection string) and `BACKUP_PASSPHRASE`. `.github/workflows/db-backup.yml` runs daily at 02:00 IST, exports `public` schema via `pg_dump`, encrypts with AES-256 GPG, and retains artifacts for 30 days.
- Restore test quarterly on a scratch database:
  ```bash
  gpg --decrypt tph-backup.dump.gpg > tph-backup.dump
  pg_restore --clean --if-exists --dbname="$SCRATCH_DB_URL" tph-backup.dump
  ```

---

## 5. Incident Response Playbook

### Severity 1 — Active Abuse / DDoS / Credential Compromise
1. **Contain traffic immediately**:
   - Enable Vercel Attack Mode from dashboard or CLI: `vercel firewall attack-mode enable --duration 6h --yes`.
   - Block offending IPs/CIDRs: `vercel firewall ip-blocks block <ip-or-cidr> --yes && vercel firewall publish --yes`.
2. **Roll back bad deployment** (instant zero-rebuild restore):
   - `vercel ls` → `vercel rollback <previous-ready-deployment-url>`.
3. **Rotate compromised credentials** in Vercel Env Vars + origin service immediately:
   - `SUPABASE_SERVICE_ROLE_KEY` (regenerate in Supabase API Settings)
   - `CRON_SECRET` / `RATE_LIMIT_SECRET` / `HEALTHCHECK_SECRET` (`openssl rand -hex 32`)
   - `GMAIL_APP_PASSWORD` (revoke in Google Account App Passwords)
   - `VAPID_PRIVATE_KEY` + `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (if VAPID compromised)
   - `YOUTUBE_API_KEY` (restrict/regenerate in Google Cloud Console)
4. **Triage structured logs & audit events**:
   - Vercel logs: `vercel logs -q level:error --since 24h --json`
   - Supabase audit table: query `public.security_events` grouped by `event_type` and `ip_hash` over the incident window.
5. **Post-incident review**:
   - Record timeline, root cause, rotated keys, and regression test in a commit/issue within 48 hours.
