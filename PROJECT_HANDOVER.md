# SKCET Alumni Meet 2026 release handover

25 December 2026 IST. NO-GO for public registration pending hosted verification. All test registrations used disposable local storage. Existing event records were preserved. The live event requires explicit approval.

| Feature | Result | Issue identified | Fix or action | Evidence |
|---|---|---|---|---|
| SQL load | PASS | Same credential polled repeatedly | Rotate confirmed identities across waves, retain 60 per minute limit | 3,000 confirmed, 108 monitor reads, 0 failures, losses or duplicates, worst wave P95 286 ms |
| HTTP load | PASS | Venue capacity unknown | Local Next production build and Supabase adapter | 3,000 confirmed, zero retries, failures, lost or duplicate numbers, worst P95 1,832 ms, max recovery 165 ms |
| Registration | PASS | Concurrent retries | Existing transactional counter and credential lock tested | Empty 0001–0003, duplicate race, 2,000 tickets, restart isolation passed |
| Ticket recovery | PASS | Lost response or cookie | Retry and reception search | Chrome relaunch, reload, failed lookup, timeout and lost reply passed. Lost cookie requires staff identity check |
| Mobile layout | PASS | Slow network | Checked overflow, offline draft and retry | 320–430 px emulation. Slow 3G network idle 4.797 s |
| Admin and gate | PASS | Unapproved access | Local adapter and SQL tests | Dashboard count refreshed, gate closed and reopened, denied unauthorised operations |
| Attendance | PASS | Reception recovery | Assisted entry, search and department filter | Located 2005 and checked downloaded CSV |
| Draw | PASS | Stale commands and repeat winners | Existing locks and verification tested | Seven-round browser recovery, proof replay, three separate gifts |
| Windows startup | PASS | Unwanted browser | Manual URL opening | Both batch files reached health 200 in synthetic profiles, only health requested at startup |
| QR | PASS | Local address only | Checked SVG in browser | Permanent QR withheld |
| Security | PASS | Token throttling and permissions | Local RLS, service-only RPC, secure hosted cookies and server role checks reviewed | Integration passed, npm production audit zero, common credential patterns absent from tracked patch history |
| Hosted event | NOT VERIFIED | No linked project, live credentials or approved hostname available | Follow DEPLOYMENT.md | Live Auth, RLS, Realtime, health, QR, backups, remote capacity and laptop independence pending |

Both load runs used waves of 50, 100, 250, five times 500 and 100, with 20 SQL workers. See browser-results.json, load-results.json and http-results.json. These files supersede prior TEST_REPORT.md timings. Test SQL used embedded PostgreSQL. The HTTP harness supplies simulated Auth and PostgREST. Browser credentials protect retries within one profile. Different devices can register the same person. Reconcile possible matches before freezing. Draw history and the stage disclose winner details publicly. Require college approval.

## Release procedure

1. Confirm private repository, backup and restore rehearsal, owner approval and event accounts. Follow DEPLOYMENT.md for separate Vercel and Supabase staging and live projects. Check migration history before applying 202612240001_event.sql then 202612250001_guard.sql. Disable public signups, approve confirmed organiser UUIDs in meet.admins and grant event_admin in server-managed app_metadata only to event leads.
2. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_EVENT_URL (permanent HTTPS origin without trailing slash) per environment. Import main as Next.js with npm ci and npm run build. Rebuild after setting the permanent origin.
3. Verify /api/health returns HTTP 200 and ok true. Test hosted access denial, operator roles, staging bursts, phone recovery, backup restore and projector. Verify /register, /admin and /lucky-draw on mobile data with the laptop off. Only then scan and print /admin/qr. Use /draw-history for verification.
4. Have the authorised owner check the live counts, event state and backup before any opening. Follow README.md initialization only for an approved pristine database. Preserve any existing numbering. Use EVENT_DAY_RUNBOOK.md during incidents.
Final npm build, typecheck, lint, unit (2/2), integration, e2e, load and load:http exited 0. Isolation passed. Git base 94b5b90. Release ID is the commit containing this report. GitHub public metadata returned HTTP 403 rate limit. Repository privacy remains unverified.
