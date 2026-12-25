import Embedded from "embedded-postgres";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verify } from "../lib/verify.mjs";
const pg = new Embedded({
  databaseDir: ".testdb-" + Date.now(),
  port: 55443,
  user: "postgres",
  password: crypto.randomUUID(),
  persistent: false,
  onLog: () => {},
});
await pg.initialise();
await pg.start();
const clients = [];
try {
  for (let i = 0; i < 20; i++) {
    const c = pg.getPgClient();
    await c.connect();
    clients.push(c);
  }
  const q = async (sql, args, i = 0) =>
    (await clients[i % 20].query(sql, args)).rows?.[0]?.v;
  await q(
    "create role anon;create role authenticated;create role service_role;create publication supabase_realtime;",
  );
  await q(readFileSync("supabase/migrations/202612240001_event.sql", "utf8"));
  await q(readFileSync("supabase/migrations/202612250001_guard.sql", "utf8"));
  await q(readFileSync("supabase/migrations/202612250002_archive.sql", "utf8"));
  const admin = crypto.randomUUID(),
    user = crypto.randomUUID();
  await q("insert into meet.admins values($1)", [admin]);
  const api = (op, actor = admin, payload = {}, i = 0) =>
    q("select public.meet_api($1,$2,$3) v", [op, actor, payload], i);
  await q("set role anon");
  await assert.rejects(api("list"), /permission/);
  await assert.rejects(q("select * from meet.alumni"), /permission/);
  await q("reset role");
  await q("set role authenticated");
  await assert.rejects(api("list"), /permission/);
  await assert.rejects(
    q("update public.event_status set opened=true"),
    /permission/,
  );
  await q("reset role");
  await assert.rejects(
    api("open", admin, { hosted: true }),
    /initialization required/,
  );
  const visitor = crypto.randomUUID();
  for (let i = 0; i < 60; i++) assert.equal(await api("ticket", visitor), null);
  assert.deepEqual(await api("ticket", visitor), { limited: true });
  console.log(
    "Authenticated grants, hosted initialization guard and per-token limit passed",
  );
  await assert.rejects(api("open", user), /Forbidden/);
  await assert.rejects(api("register", user), /Unauthorized/);
  await assert.rejects(api("register", user, { key: "closed" }), /closed/);

  const init = readFileSync("supabase/initialize-event.sql", "utf8");
  const confirmed = init.replace("NOT CONFIRMED", "OPEN EMPTY SKCET 2026");
  const demo = readFileSync("tests/demo.sql", "utf8");
  await assert.rejects(q(init), /confirmation/);
  await assert.rejects(q(demo), /Demo seed/);
  await q("begin");
  await q(confirmed);
  await api("open", admin, { hosted: true });
  for (let i = 1; i <= 3; i++) {
    const ticket = await api("register", crypto.randomUUID(), {
      name: "First Test",
      key: "new" + i,
      dept: "IT",
      batch: 2018,
    });
    assert.equal(ticket.n, i);
  }
  await q("savepoint before_reset");
  await assert.rejects(q(confirmed), /Not a fresh event/);
  await q("rollback to before_reset");
  assert.equal((await api("list")).length, 3);
  const clear = (uid, count = 3) =>
    q(
      "select public.archive_attendance($1,$2,(select revision from public.event_status)) v",
      [uid, count],
    );
  await q("savepoint opened");
  await assert.rejects(clear(admin), /Close registration/);
  await q("rollback to opened");
  await api("close");
  await q("savepoint closed");
  await assert.rejects(clear(user), /Forbidden/);
  await q("rollback to closed");
  await assert.rejects(clear(admin, 2), /Attendance changed/);
  await q("rollback to closed");
  assert.equal(await clear(admin), true);
  assert.equal(
    await q(
      "select jsonb_array_length(records) v from meet.registration_archive",
    ),
    3,
  );
  assert.equal((await api("list")).length, 0);
  await api("open");
  assert.equal(
    (
      await api("register", crypto.randomUUID(), {
        key: "fresh",
        name: "New Guest",
        dept: "IT",
        batch: 2018,
      })
    ).n,
    1,
  );
  console.log("Archive guards, recovery copy and restart at 0001 passed");
  await q("rollback");
  console.log("Empty event 0001-0003, seed guard and reset refusal passed");
  await q("set meet.seed_demo='yes'");
  await q(demo);
  await assert.rejects(q(confirmed), /Not a fresh event/);

  const reg = (uid, key, i) =>
    api(
      "register",
      uid,
      { name: "Test User", dept: "CSE", batch: 2020, key },
      i,
    );
  const dup = await Promise.allSettled(
    Array.from({ length: 20 }, (_, i) => reg(user, "same", i)),
  );
  assert.equal(dup.filter((x) => x.status === "fulfilled").length, 20);
  assert.ok(dup.every((t) => t.value.n === 1501));
  assert.equal((await api("list")).length, 1501);
  assert.equal((await api("ticket", user)).n, 1501);
  await assert.rejects(reg(crypto.randomUUID(), "same", 1), /duplicate/);
  const tickets = [];
  for (let start = 0; start < 499; start += 20)
    tickets.push(
      ...(await Promise.all(
        Array.from({ length: Math.min(20, 499 - start) }, (_, i) =>
          reg(crypto.randomUUID(), String(start + i), i),
        ),
      )),
    );
  assert.deepEqual(
    tickets.map((t) => t.n).sort((a, b) => a - b),
    Array.from({ length: 499 }, (_, i) => 1502 + i),
  );
  assert.equal((await api("list")).length, 2000);
  console.log("Access, recovery, duplicate race and 2000 tickets passed");
  let winners = [];
  for (let previous = 0; previous < 3; previous++) {
    await api("freeze", admin, { previous, secret: crypto.randomUUID() });
    await assert.rejects(api("open"), /locked/);
    await assert.rejects(api("freeze"), /locked/);
    await assert.rejects(reg(crypto.randomUUID(), "late", 0), /closed/);
    let d = await api("live");
    assert.equal(d.seed, null);
    assert.equal(d.roster.length, 2000 - previous);
    assert.ok(winners.every((n) => !d.roster.includes(n)));
    while (!d.winner) {
      const args = { id: d.id, step: d.rounds.length };
      await api("advance", admin, args);
      await assert.rejects(api("advance", admin, args), /changed/);
      d = await api("live", null, {}, 2);
    }
    assert.ok(await verify(d));
    winners.push(d.winner.n);
    d.rounds[0][0] = -1;
    assert.ok(!(await verify(d)));
  }
  assert.equal((await api("history")).length, 3);
  const counts = await q(
    "select array_agg(c) v from (select (meet.pick(array[1,2,3],gen_random_uuid()::text,1))[1],count(*)::int c from generate_series(1,12000) group by 1) t",
  );
  assert.ok(
    counts.length === 3 && counts.every((n) => Math.abs(n - 4000) < 350),
  );
  console.log(
    "Locks, replay, three gifts, stale requests, reconnect and distribution passed",
    counts,
  );
  if (process.env.BROWSER_TEST) {
    await api("open");
    await (await import("./browser.mjs")).browserTest(q, admin);
  }
} finally {
  await Promise.all(clients.map((c) => c.end()));
  await pg.stop();
}
