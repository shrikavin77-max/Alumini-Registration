# SKCET deployment · 26 December 2026

**Hold launch until [the checklist](PRODUCTION_CHECKLIST.md) is signed off.** Verify the linked cloud projects, approved domain and repository visibility before release. Never expose either local rehearsal to the venue.

## Accounts and capacity

1. Use college-owned accounts with two authorised maintainers, MFA and verified recovery contacts. Confirm **private** visibility on the existing GitHub repository. Inspect the staged file list and exclude .env files, databases, exports, profiles and build output. Commit the reviewed source, lockfile, migrations and tests. Push to a protected main branch. Record the release commit.
2. Reserve two distinct Supabase projects and two Vercel projects named skcet-2026-stage and skcet-2026-live. Use a college-approved paid team. [Vercel Pro](https://vercel.com/docs/plans/pro-plan) and [Supabase paid backups](https://supabase.com/docs/guides/platform/backups) are candidates. Have the college confirm permitted institutional use, billing owner, spend caps, availability, procurement and data processing terms in writing. No account entitlements have been verified.
3. Choose [Supabase Mumbai ap-south-1](https://supabase.com/docs/guides/platform/regions) and [Vercel bom1](https://vercel.com/docs/regions) if offered. vercel.json requests bom1. Confirm the actual deployment region. API handlers use the Supabase HTTP Data API, with no per-request direct PostgreSQL connections. Inspect project connection limits, PostgREST pool saturation, CPU, I/O, egress, [Realtime quotas](https://supabase.com/docs/guides/realtime/limits) and Vercel concurrency, timeout, bandwidth and invocation limits. Compare measured peak against those allowances with headroom. Only dashboards and projector/history use Realtime.
4. In the SQL editor of each new project, as owner, run supabase/migrations/202612240001_event.sql then 202612250001_guard.sql once in order. Use a transaction for each. On an existing 0001 schema take a backup and apply 0002 only after checking migration history. Never replay the original schema. Do not expose meet in the Data API. Confirm public.event_status is in supabase_realtime. Apply [Supabase API hardening](https://supabase.com/docs/guides/api/securing-your-api). Verify unauthenticated and regular authenticated roles have no execute access to meet_api or direct access to meet tables. Inspect for accidental grants after each migration.
5. Enable password login and disable public signups. Create individual confirmed organiser users in Supabase Auth. Use unique passwords in an approved vault and protect email accounts. Insert only approved UUIDs into meet.admins using the README command. Check login and revocation before opening. Reception is an organiser capability with full permissions. Assign a trusted operator, keep the laptop attended and lock it between shifts.
6. Import the private repository into each Vercel project as Next.js, repository root, Node 24 LTS, npm ci and npm run build. Protect previews and connect preview only to staging. Disable automatic production promotion until approval. Review vercel.json and publish staging first. Do not run npm run demo, rehearse or tests on production. Do not upload local build output.

## Variables and domain

Set each value separately in each project before building. Never provide production secrets to previews or development. Changing NEXT_PUBLIC values requires a rebuild.

| Variable | Source |
|---|---|
| NEXT_PUBLIC_SUPABASE_URL | HTTPS project API URL for this environment |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | Matching publishable or anon key |
| SUPABASE_SERVICE_ROLE_KEY | Matching secret or service-role key in server secrets only |
| NEXT_PUBLIC_EVENT_URL | Exact confirmed HTTPS origin without path or trailing slash |
| NEXT_PUBLIC_SOUND | Optional local sound path, leave empty for bundled cue |

Set Supabase Auth site URL to the matching domain. Verify ownership, certificate chain, HTTPS redirect and host consistency. Allow the public registration route and API on the event hostname. Use provider bot protection for abnormal request churn, never a tight shared IP quota. Test campus NAT. Use Vercel logs without bodies or cookies.

## Release

- Deploy staging from the pinned commit. Verify /api/health returns 200 and only an ok flag. Confirm a broken backend fails with 503 in staging. Use the empty-event procedure there. Rehearse real Supabase Auth, two dashboards, QR scanning, retry after a lost response and a full draw. Use synthetic people only. Require approved staging-specific burst testing through the real endpoint. Included load runners deliberately target local disposable databases only.
- Rehearse rollback and restore per [recovery guide](BACKUP_AND_RECOVERY.md). Verify no production project references in staging. Compare database configuration, migration versions, region and compute.
- Deploy the same approved commit to live. Verify health, admin read access and zero records while closed. Confirm final URL with the event owner before opening /admin/qr. Print the direct static QR for that origin plus /register. Decode it on real phones and check the exact hostname. Never print localhost, a preview URL or a redirect service. Do not register a dummy on live.
- At the authorised opening use [the guarded SQL procedure](README.md#initialize-the-live-event-safely). Do not use an ordinary dashboard reopening as first initialization. Record operator, project, count and timestamp. Monitor the first genuine submission. Never renumber if a mismatch is found.
