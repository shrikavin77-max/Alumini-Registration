# SKCET release audit · 25 December 2026

**Decision — NO-GO for production.** Local checks passed. Hosted staging, production access, physical devices, restore and venue checks are missing. Do not equate passing a loopback test with capacity approval. See [release gates](PRODUCTION_CHECKLIST.md).

## Final local verification, 25 December 2026

Current JSON results supersede the earlier measurements below. Both isolated runs confirmed 3,000 synthetic registrations each with no failures, lost records or duplicate numbers. Worst wave P95 was 1,463 ms over HTTP and 307 ms for SQL at up to 500 concurrent submissions. An orphaned Windows test database child was stopped during HTTP cleanup. Both suites exited successfully. Production compilation, type checking, lint, unit, integration, browser and isolation tests passed. Both launchers started without opening a browser. Tested organiser login, rejection, refresh, logout and the local QR target. Hosted roles, production QR scanning and hosted capacity remain unverified. No live initialization was performed.

## Release rerun on 25 December 2026 at 10:28 IST

Historical run. The detailed tables below describe the earlier baseline. Production build, typecheck, lint, both unit tests, integration, Chrome and Edge workflows and both load suites passed. In separate disposable runs, SQL and HTTP each confirmed 3,000 synthetic registrations with zero failures, losses or duplicate numbers. Maximum wave P95 was 337 ms for SQL and 1,318 ms for HTTP. Peak wave size was 500. Both Windows launchers returned a healthy database probe on port 3000 in a disposable user profile before intentional shutdown. Production dependency audit reported no known vulnerabilities.

Browser test builds use .next-test. The hosted initialization check now also applies to non-loopback database projects without the Vercel flag. No hosted staging, live database, official QR scan or restore was verified. The supplied GitHub repository was public and empty at inspection. Resolve visibility with the institution before deployment.

## Scope and changes

Reviewed all application routes and UI, SQL, operational scripts, package tree, assets, configuration and run instructions. Windows, Node 26.14.0, Next 16.5.3, embedded PostgreSQL 19 beta. Database schema is the project migrations. Local HTTP tests use Next production mode with loopback stand-ins for Supabase Auth and PostgREST. Local dashboard updates use the polling fallback. The managed services, Vercel edge and venue network are outside these measurements.

| Finding | Implemented change |
|---|---|
| Demo seed set both 1,500 rows and counter 1,500 | Kept isolated launchers and confirmed empty-project initialization. Guarded hosted opening and added event-bound unique constraints. |
| Simultaneous retries originally produced database conflicts | Serialised by opaque credential and returned the confirmed ticket to every retry. Kept event row lock and atomic insert. |
| Network interruption could lose entered data | Temporary session draft, bounded backoff with jitter, same HttpOnly credential, delayed slow notice, explicit errors and no offline number generation. |
| Initial attendee bundle included organiser dependencies | Lazy-loaded organiser and stage, kept the existing compressed local logo and moved webfont dependency off the registration path. |
| Repeated full data and history reads | Change detection, incremental registrations, 50 visible rows per page, full filtered export. Added authenticated reception workflow. |
| Incomplete deployment and security checks | Strict TypeScript, Oxlint, health probe, no-store errors, origin and request checks, security headers, RLS, server-side grants, per-credential throttling, regional hosting config and environment validation. |
| Projector and volunteer recovery | Confetti canvas inside fullscreen stage, round replay, recovery instructions and release gates. |

Files include app/event.tsx, organiser.tsx, shared.tsx, layout.tsx, style.css, api/route.ts and api/health/route.ts under app, lib/request.ts, lib/server.ts, supabase/migrations/202612250001_guard.sql, package.json, package-lock.json, tsconfig.json, next.config.mjs, vercel.json, .env.example, tests/{run,browser,check,quality,unit,load,http-load,local-demo}.mjs, reports and operations guides. Original committed-number and draw logic remains available via the private core for existing data. No real registrations were deleted.

## Executed checks

- Build, strict type check, lint with warnings fatal, both unit tests, database integration and browser E2E passed. npm audit --omit=dev reported zero known vulnerabilities in production dependencies. This is not a penetration test.
- Unconfirmed initialization, reseeding, reopening an active draw, stale round submissions and unauthorised access were rejected. Checked anon and authenticated SQL permissions, HTTP missing authentication, seven non-admin operations, wrong origin, no-store, health, hosted guard and the 61st same-token lookup. Zero successful unauthorised actions in these checks.
- First three numbers 0001–0003. Twenty concurrent identical submissions returned one original ticket each and exactly one inserted row. Added 499 further registrations to reach 2,000 after seed. Failed insert did not consume a number. Matching names in different contexts were accepted and flagged.
- Desktop Chrome and Edge passed submission and refresh. Chrome persistent profile survived close and reopen at the same URL. Verified HttpOnly, SameSite and expiry timestamp. Offline submission showed no ticket and retained fields on reload. An intentionally lost reply after commit was retried without another row. Registration closure, reopening, staff assistance, CSV contents, 50-row pagination, search, department filter, QR rendering and automatic count/eligibility refresh passed. No physical QR scan was performed.
- Three SQL gifts with no repeated winner. Active seeds stayed hidden, committed rosters excluded earlier winners, stale steps were rejected and a separate connection resumed saved rounds. JS verification reproduced all three proofs and rejected altered survivor data. Twenty concurrent freezes and twenty advances each accepted one request in the load suite. A seven-round browser draw resumed after refresh and verified. The 12,000-trial three-way sanity test passed. Distribution checks cannot establish fairness alone. Record commitments externally. A privileged infrastructure operator remains trusted.
- Earlier failures corrected during this audit included a missing-credential test expecting a closed response, a pagination text selector and collision with the built-in Next alert element. The tests now verify both denial cases, the second page’s actual first number and the form-specific alert.

## Browser transfer

[Measured data](browser-results.json) from Chromium Network.loadingFinished encodedDataLength with cache disabled, fresh contexts, registration route through form visibility and network idle. Includes scripts, styles, logo, HTML and initial lookup. Timing includes the network idle wait. No production TLS handshake or cellular radio overhead. First measured cold result was 217,441 bytes. Final cold result **167,639 bytes** in nine requests, under 200,000 bytes. Local compressed PNG is 18,538 bytes.

| Profile | Width | Latency | Downlink | Time to form and network idle |
|---|---:|---:|---:|---:|
| Desktop Chrome, touch emulation |390|local|unthrottled|698 ms|
| Slow 3G model |320|400 ms|400 kbps|5,303 ms|
| Slow 4G model |430|150 ms|1,600 kbps|2,022 ms|
| High latency |375|850 ms|5,000 kbps|4,105 ms|

All four submitted and displayed confirmed tickets. Checked no horizontal overflow, minimum text and control dimensions. These runs do not measure human data-entry time.

## Burst tests

[HTTP results](http-results.json) and [database results](load-results.json) are separate runs, each with 3,000 newly inserted synthetic rows. HTTP requests start together per wave after cookie setup. Includes loopback Next routing and the local HTTP adapter with 20 SQL workers. Timings are measured from wave dispatch to response, including queueing. Recovery is the time for ten concurrent pairs of ticket reads and idempotent resubmissions immediately after the wave. A dashboard delta request ran alongside each wave. Values are milliseconds.

| Simultaneous | Mean | P95 | P99 | Recovery |
|---:|---:|---:|---:|---:|
|50|358|419|425|80|
|100|381|403|404|72|
|250|803|828|829|63|
|500|1202|1232|1234|42|
|500|946|974|976|40|
|500|989|1020|1023|43|
|500|989|1019|1021|33|
|500|986|1010|1023|43|
|100|191|197|198|35|

Final HTTP run had **3,000 confirmed, 0 failed initial submissions, 0 lost, 0 duplicate numbers** and 90 successful deliberate repeats. Highest 500-request P95 was 1,232 ms, under the local 3-second target. An earlier run reached 1,531 ms. Peak sampled driver and adapter RSS was 296,865,792 bytes. This excludes the Next and database processes. The SQL-only workload queued up to 500 registrations to 20 workers with two more observer/control sessions. It used 22 of 100 configured connections, sampled 21 active, ran 116 observer cycles and reached a worst wave P95 of 324 ms. SQL driver RSS sampled up to 88,035,328 bytes. Driver CPU was 531 ms user and 297 ms system. The database occupied 10,525,215 bytes. No pool exhaustion test or claim of 500 simultaneous database connections.

## NOT VERIFIED

Production and hosted staging project creation, account terms, regional availability on the selected accounts, actual quotas and billing, provider CPU and memory, real Auth, RLS under live provider grants, Realtime WebSocket delivery, TLS and production cookie transport, phone camera QR behavior, physical Android/iOS, private-mode lifecycle, older-person timing, accessibility tools, AV and venue outage rehearsal, alarm delivery, backup restore and rollback. The 1,000-concurrent stress level was not run without hosting approval. No production QR was generated. A real staging run must independently pass the load and recovery gates. Browser-based identity is not proof of attendance. Per-token limiting does not stop attackers rotating cookies. First admin fetch still includes all registrations for CSV, matching and search. No public service or production data was modified.
