# Continuity plan

**Owner** College database administrator. **Second approver** event lead. Record names and contact numbers on the desk copy. The objective is zero lost confirmed tickets and zero reissued numbers. It has not been demonstrated on hosted infrastructure. Stop issuance whenever recovery is uncertain.

## Before opening

- Confirm the live project reference and region. Enable a provider-supported backup plan and point-in-time recovery with the institution’s required retention. Verify the latest restorable timestamp. [Supabase backup guidance](https://supabase.com/docs/guides/platform/backups) describes daily backups on paid projects. Daily snapshots alone cannot protect the event window.
- Restore to an isolated project and test access to the private meet schema, public.event_status, meet.admins, Auth users, RLS, function grants, alumni, draws including secrets and rounds. Check publication membership and identity sequence state. Test the same migration version, admin login, recovery and independent replay there. Keep automatic notifications and production URLs disabled.
- Record the approved app build, source commit, database migration list and protected environment configuration in the institution’s vault. Keep one deployable compatible rollback build. No passwords or cookies in incident notes.
- Export CSV with filters cleared at opening, every 15 minutes, before freezing and at close. Check its row count. Store in restricted encrypted college storage and delete temporary download copies after verification. Save the public proof JSON after each gift, plus a separate dated record of its pre-round commitment. A CSV cannot restore ticket credentials, active draws or Auth.

## Monitor

Assign one operator to watch every minute. Probe GET /api/health from a second network. Expected 200 with ok true. It checks the server connection to the database function, not Auth, Realtime or successful writes. Alert on two consecutive failures, a registration failure cluster, a growing desk queue, any unexpected draw change, or sustained P95 above three seconds. Monitor Vercel function duration, errors, invocation limits and transfer. Inspect Supabase connections, CPU, disk, locks, Realtime disconnects, Auth failures and Data API errors. Count /api 409, 429 and 5xx separately. A closed event can produce expected 409 responses. Inspect meet_rpc_failure by operation and code. Do not record bodies, QR credentials, contact details, names, bearer headers or cookies. Test alert routing with the backup operator.

## Application rollback

1. Stop new registration in /admin if reachable, pause automatic rounds and ask reception to use paper. If controls fail, block writes at the hosting layer. Confirm no other deployment is accepting traffic.
2. Record the last number, count, project, UTC time, draw ID and current round. Promote only a previously rehearsed deployment compatible with the same guard migration, domain, event and credential format. Keep the same database. Never deploy the OTP or pre-guard build over this schema. If no compatible release exists, hold and fix forward.
3. Verify health and existing-ticket lookup. Compare count, history, roster commitment and current round. Recover an in-flight submission by retrying from that original browser. Reopen only with two-person sign-off.

## Suspected data loss

Freeze writes everywhere. Preserve the damaged source. Restore a separate candidate from the latest safe point. Have the DBA inspect these read-only checks in both databases.

```sql
select event_id, count(*) as registrations, count(distinct n) as numbers,
       count(distinct identity_key) as credentials, min(n), max(n)
from meet.alumni group by event_id;
select event_id, total as counter, opened, revision from public.event_status;
select id, cardinality(roster), commitment, winner,
       (select count(*) from meet.rounds r where r.draw=d.id) as rounds
from meet.draws d order by id;
```

Compare against the last exports, paper queue, signed-off numbers, proofs and logs. A counter lower than any confirmed number, missing credential links, changed commitments, missing rounds or a stale restored backup are stop conditions. Never reconcile by resetting a sequence, reissuing numbers or assigning from a spreadsheet. Have the DBA recover missing transactions from authoritative records, verify unique keys and recheck frozen snapshots. Do not reopen if any issued number is unaccounted for. Switch one verified backend at the original domain, rebuild affected variables, disable the old writer and validate old tickets before reopening. Document the gap, decision and approvers. Retain protected evidence and dispose of personal records under college policy.
