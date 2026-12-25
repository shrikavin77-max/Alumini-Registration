# SKCET Alumni Meet · 26 December 2026

Next.js App Router, TypeScript, Tailwind, Framer Motion and Supabase. Registration starts closed. Attendance means completed registrations. The QR is shared and anyone with its URL can register while open. It does not prove physical presence or alumni status.

**Release status: NO-GO pending hosted and physical verification.** See [test report](TEST_REPORT.md), [production checklist](PRODUCTION_CHECKLIST.md), [deployment](DEPLOYMENT.md), [volunteer runbook](EVENT_DAY_RUNBOOK.md) and [backup and recovery](BACKUP_AND_RECOVERY.md).

## Set up

1. Install Node 24 LTS or newer with npm. Run `npm ci` from this directory. Use distinct Supabase projects for rehearsal and production.
2. In the Supabase SQL editor of a fresh project apply [the base migration](supabase/migrations/202612240001_event.sql) followed by [the event guard](supabase/migrations/202612250001_guard.sql) once as database owner. It expects the standard Supabase roles and supabase_realtime publication. Expose only the public schema for this app. Check that public.event_status is enabled in the Realtime publication. Keep meet private.
3. Disable public signups in Supabase Auth. Follow [Organiser approval](DEPLOYMENT.md#organiser-approval). Require a confirmed 25adXXX@skcet.ac.in address with three digits and a unique strong password. Allow only approved Auth UUIDs in the private admin table. Only designated event administrators also receive the event_admin flag in Supabase app_metadata. Public registration requires no Auth user.
```sql
insert into meet.admins(uid) values ('REPLACE-WITH-AUTH-UUID');
```

4. Copy .env.example to .env.local. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to the project URL and anon or publishable key. Set SUPABASE_SERVICE_ROLE_KEY to the server service role key. Keep it out of public variables, source control and browser code. The header uses the official SKCET wordmark in public/skcet.png and system fonts on registration with local Open Sans for the dashboard. Set NEXT_PUBLIC_EVENT_URL to the exact HTTPS event origin without a trailing slash. Use the matching HTTP loopback origin for local development. NEXT_PUBLIC_SOUND optionally overrides /count.wav. Audio starts off. Review the department options and founding batches in lib/config.ts and app/event.tsx before launch.
5. Run `npm run dev` and visit http://localhost:3000/admin. For a production check run `npm run build` then `npm start`. Restart and rebuild after changing public variables.

## Initialize the live event safely

Use a dedicated empty production Supabase project. Keep the rehearsal project intact. No operation here deletes, resets or renumbers registrations. If production already has genuine registrations, keep that database and continue the current counter. If genuine and test entries are mixed, stop and reconcile from a verified backup before launch. Never lower the counter or run the demo script against live data.

1. Verify the project reference against Vercel Production and take a backup. Apply the schema once and configure an organiser. Leave registration closed.
2. Run only the first SELECT in [initialize-event.sql](supabase/initialize-event.sql). Check that registrations, demo rows, gifts and last number are all zero and opened is false.
3. At opening time, in the SQL editor copy of the script replace NOT CONFIRMED with OPEN EMPTY SKCET 2026. Run the entire DO block. This locks the counter, refuses any existing records or prior activity, blocks future demo keys and opens registration. The unedited file refuses to open. Do not commit the confirmation.
4. Verify attendance 0, no last number and eligibility 0 in /admin. Use the final HTTPS origin for all QR prints. The first three completed registrations get 0001, 0002 and 0003. Closing and reopening preserves numbers. The counter is public.event_status.total under a row lock. Attendance counts actual ticket rows. The separate draw sequence never assigns ticket numbers.

## Rehearsal and tests

For an empty local rehearsal run npm run rehearse and visit http://127.0.0.1:3001/register or http://127.0.0.1:3001/admin. Ports 55445 and 55446 must be free. Same test login as below. Each launch creates a disposable database. Do not collect real attendance on this server.

Run npm run demo on a local computer with port 3000, 55439 and 55440 free. Open http://127.0.0.1:3000/register and http://127.0.0.1:3000/admin. The local admin is 25ad001@skcet.ac.in with a temporary password printed in the demo terminal. It uses simulated admin authentication and polling with real local PostgreSQL. Restarting the demo resets the data. Never deploy the demo launcher.

The demo launcher explicitly enables tests/demo.sql for 1,500 synthetic tickets on a disposable database. The SQL refuses a missing opt-in or an occupied database. Production migrations contain no seeds.

`npm test` starts temporary PostgreSQL on localhost port 55443 via embedded-postgres, creates Supabase role/publication stand-ins, migrates, seeds 1,500, then runs 20 concurrent connections through duplicate races and 499 additional registrations. It checks ticket ownership, anonymous denial, organiser checks, lockout, stale rounds, reconnects, exclusion, independent replay, corrupted proof rejection and a 12,000-trial distribution smoke test. Run as an ordinary OS user with native executable support. This is a correctness check, not a capacity guarantee.

## Commands

Use Node 24+ and npm from the project root in PowerShell. The browser harness needs installed Chrome and Edge. Run commands separately, with localhost ports free. Do not run load tests against attendee data. The rehearsal and test launchers create and migrate disposable clusters. They do not need Docker or live credentials.

```powershell
npm.cmd ci
npm.cmd run rehearse
# Stop with Ctrl+C before changing configuration
npm.cmd run demo
# Stop the demo before release tests
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run unit
npm.cmd run integration
npm.cmd run e2e
npm.cmd run load
npm.cmd run load:http
npm.cmd audit --omit=dev
```

Integration and npm test use the same runner. Ports 55441–55443 and 55448 must be free. E2E and HTTP load commands build against a loopback Auth/Data API adapter. They leave a local test build. Rebuild after setting real environment variables. Browser tests exercise the actual event cutoff and must run before midnight IST after 26 December 2026. For later events create a separate release with a new event identity and date. Never change production clocks.

For a configured local development or production-mode build use your separate Supabase project after the SQL setup above. Do not overwrite an existing environment file.

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
# Fill .env.local, set NEXT_PUBLIC_EVENT_URL to http://localhost:3000 for local use
npm.cmd run dev
# Stop development first
npm.cmd run build
npm.cmd start
```

Use /register for attendees, /ticket for a same-browser return, /admin for all staff tools, /admin/qr for printing, /lucky-draw for the host, /draw-history for proofs and /api/health for availability. Never print the production QR before verifying its domain.

## Data and recovery

The database is event-specific. Each project contains one skcet-2026 event with event and ticket constraints. The original 1501 resulted from the deliberate demo seed and its matching counter. The transaction locks the event row and commits its increment together with the insert. A 256-bit browser credential is issued before submitting. Only a digest and a derived UUID reach the private table. Duplicate submissions serialize by credential and return the original ticket. A temporary tab draft survives failed submission and reload if storage is available. Refresh or reopen in the same browser and origin for recovery. No cross-device guarantee is possible using only three fields.

Limitations include 60 successful registration or ticket requests per database credential per minute. This does not prevent new-browser churn. Use the edge controls described in DEPLOYMENT.md. The first dashboard load gets all rows for local search, duplicate flags and CSV. It renders 50 at a time. Updates request newer numbers only. Realtime and a status poll reconnect the view. Exports include all filtered rows. Use the protected Reception control after checking for a previous entry.

## Vercel

Push the source and lockfile to a private Git repository, excluding secrets, test clusters and build output. Import the repository into Vercel as Next.js using the repository root, npm ci and npm run build. Choose a server region close to Supabase. Add all environment variables for Production and use a separate rehearsal project for Preview. Deploy, assign the final HTTPS domain, update Auth URLs and rebuild if public settings change. Ensure the attendee routes are accessible without Vercel login. Keep the admin API protected by Supabase Auth. Check provider spending limits, backups, database load, Realtime connection limits and request throttling under a representative venue burst. Set retention and deletion dates for registration records and exports.

## Event runbook

- Sign in at /admin and verify the initialization above. Print the QR on the production domain. Rehearse on separate infrastructure with a representative burst, two mobile browsers, export, QR scanning and a projector.
- /register collects name, department and year. /ticket and /register recover the same ticket from this browser using a server-generated HttpOnly cookie until midnight at the end of 26 December 2026 IST (18:30 UTC). Use the same browser and hostname. Production requires HTTPS. A previous local browser key is migrated when it matches an existing ticket. Clearing site data, using private mode or switching browsers can lose access. Use a personal browser per attendee. Previous email-based tickets cannot be recovered this way. Admins can still look up existing records.
- Matching names, departments and years are flagged in the table and CSV. Review those entries before starting the draw. Flags never disqualify someone automatically. Browser keys cannot establish personal identity or prevent deliberate repeated registration. Apply rate limits at the hosting layer, taking venue Wi-Fi into account.
- Start Lucky Draw closes registration and freezes all non-winning tickets. Record the public commitment independently before round one. Use full screen and start rounds manually or automatically. Refreshing returns to the saved round with auto mode paused. Return to the dashboard to resume or start another gift. Use /draw-history to verify completed draws. Never share admin credentials with attendees.

## Verification and trust

The server generates 32 random bytes as lowercase hex. The commitment is SHA-256 of UTF-8 seed + ":" + comma-separated ascending integer ticket IDs without padding. Compare to the independently saved commitment. For each round starting at 1, start the counter at zero. Read the first unsigned big-endian 32 bits of SHA-256 of seed:round:counter, incrementing the decimal counter on every attempt. For each partial Fisher–Yates swap at zero-based index i, let m equal remaining length minus i. Reject values at or above 2^32 minus (2^32 mod m), then swap i with i + value mod m. Retain the ordered prefix of length max(3, ceil(length/3)) or one when length is at most three. Each entrant has the same conditional survival probability. See lib/verify.mjs for independent browser replay.

Database transactions serialize freeze, registration and advancement on one status row. App administrators have no edit, reseed or delete operation. The database owner, deployment maintainers and service credentials are trusted infrastructure. The commitment cannot establish roster authenticity, operator honesty before publication or protection from a compromised infrastructure owner. Keep privileged access separate from stage accounts.




## Windows launchers

Use START_ALUMNI_APP.bat for development or START_PRODUCTION.bat for the optimized local build. Run only one at a time. Development uses only AppData/Local/SKCET-Alumni-2026/practice. Clear the browser test session on the development ticket screen to test another registration without removing any record. Without Supabase settings START_PRODUCTION.bat uses AppData/Local/SKCET-Alumni-2026/event-2026 with a separate admin.json. This mode requires an existing approved local event. Startup never creates or opens a new event. Later starts preserve attendance and gate state. With Supabase configured, use the separate initialization procedure above. Never switch databases during attendance. Keep admin.json private. Never upload this directory. There is no automatic transfer to Supabase. Reconcile any real entries before opening a different database. The separate npm demo and rehearsal commands use disposable storage.

START_PHONES.bat is an optional test helper only. It requires the Windows cloudflared executable in AppData/Local/SKCET-Alumni-2026, local practice running on IPv6 localhost and explicit permission to expose test registration traffic via Cloudflare. It generates a temporary PHONE_QR.html. Never use this for institutional attendance.

Both Windows launchers print the URLs and wait. Manually open http://localhost:3000/admin, /register or /lucky-draw. Stop the current server with Ctrl+C before switching. The development launcher reads an optional private organiser.json containing email and password from the Windows practice folder only. Without that override the offline login is 25ad001@skcet.ac.in with the generated password in the corresponding admin.json. This email supersedes any legacy email in that file. Never deploy the Windows adapter or publish its files.
