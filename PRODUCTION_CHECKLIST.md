# Release gate · SKCET 2026

**Current decision — NO-GO for live use.** Mark an item complete only against dated evidence. The local results are in [TEST_REPORT.md](TEST_REPORT.md).

## Engineering evidence

- [x] Isolated database assigned 0001–0003 and refused reinitialization.
- [x] Local 3,000-registration SQL and HTTP runs reconciled with no lost tickets or duplicate numbers.
- [x] Chrome restart, offline handling, lost reply, registration, dashboard, reception and draw replay exercised.
- [x] Standalone public proof replay and corrupted proof rejection exercised.

## Required before the college authorises launch

- [ ] College owner confirms institutional plan eligibility, billing, quotas, incident contacts, privacy text, public winner disclosure, retention and response procedure.
- [ ] Private GitHub repository, pinned release, protected deployment and tested compatible rollback build.
- [ ] Distinct Mumbai staging and live resources, least privilege, authenticated operator list, secret review, deployment environment and migration checks complete.
- [ ] Approved staging test on comparable infrastructure at 50/100/250/500 concurrent registrations, concurrent reads and 3,000 total. Record failures, CPU, connections, rate limits, recovery and P95 under 3 seconds at expected peak. Only approach 1,000 simultaneous requests with written approval and capacity.
- [ ] Validate actual Supabase Auth, token expiry, permission revocation, public denial, registration rate limits and Realtime updates on separate devices. Test WebSocket loss and recovery.
- [ ] Confirm campus connectivity, backup hotspot, projector resolution, manual and auto game, fullscreen winner celebration, multiple organisers, history, winner validation and paper contingency with volunteers.
- [ ] Test older Android Chrome and iPhone Safari on small and large screens, accessibility zoom, keyboard, TalkBack and VoiceOver, private mode and cookie loss. Scan with native camera and third-party scanners. Verify same-browser return and alternate browser assistance. Time registration with older volunteers.
- [ ] Backups, PITR, isolated restore, export custody, alerts and two-person reconciliation practised.
- [ ] Verify approved final HTTPS origin, no preview redirect and accessible registration without Vercel login. Print and scan the static production QR only after confirmation.
- [ ] Confirm empty live database, zero demo rows, closed gate, zero counter and no draws. Get explicit owner approval before running initialize-event.sql. No live dummy registrations.
- [ ] No unresolved critical error, data mismatch or failed security check. Technical lead and event owner sign off.

Technical lead __________ Date/time __________

Event owner __________ Date/time __________
