// Fixed local disposable target. No remote URLs or production keys accepted.
import Embedded from "embedded-postgres";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const pg = new Embedded({
  databaseDir: ".testdb-load-" + Date.now(),
  port: 55448,
  user: "postgres",
  password: crypto.randomUUID(),
  persistent: false,
  onLog: () => {},
});
await pg.initialise();
await pg.start();
const pool = [];
const startCPU = process.cpuUsage();
const metrics = {
  waves: [],
  failures: 0,
  confirmed: 0,
  reads: 0,
  peakClientRSS: 0,
  activeSQL: 0,
};
try {
  for (let i = 0; i < 22; i++) {
    const c = pg.getPgClient();
    await c.connect();
    pool.push(c);
  }
  const [ctrl, observer, ...workers] = pool;
  const sql = async (query, args) =>
    (await ctrl.query(query, args)).rows?.[0]?.v;
  await sql(
    "create role anon;create role authenticated;create role service_role;create publication supabase_realtime",
  );
  for (const f of readdirSync("supabase/migrations").sort())
    await sql(readFileSync("supabase/migrations/" + f, "utf8"));
  const admin = crypto.randomUUID();
  await sql("insert into meet.admins values($1)", [admin]);
  await sql("select public.meet_api('open',$1)", [admin]);
  if (process.argv.includes("--http")) {
    await (await import("./http-load.mjs")).httpLoad(workers, admin, sql);
  } else {
    metrics.connectionLimit = await sql(
      "select current_setting('max_connections') v",
    );
    metrics.sessions = await sql(
      "select count(*)::int v from pg_stat_activity where datname=current_database()",
    );
    const tasks = Array.from({ length: 3000 }, (_, i) => [
      crypto.randomUUID(),
      { name: "Load Test", dept: "CSE", batch: 2020, key: "load-" + i },
    ]);
    const confirmed = new Map();
    let offset = 0;
    const invoke = async (c, op, uid, b) =>
      (await c.query("select public.meet_api($1,$2,$3) v", [op, uid, b]))
        .rows[0].v;
    for (const size of [50, 100, 250, 500, 500, 500, 500, 500, 100]) {
      const pending = tasks.slice(offset, offset + size);
      const times = [],
        start = performance.now();
      let next = 0,
        done = false;
      const monitor = (async () => {
        do {
          const sample = await sql(
            "select count(*)::int v from pg_stat_activity where datname=current_database() and state='active'",
          );
          metrics.activeSQL = Math.max(metrics.activeSQL, sample);
          metrics.peakClientRSS = Math.max(
            metrics.peakClientRSS,
            process.memoryUsage().rss,
          );
          const list = await invoke(observer, "list", admin, {
            after: Math.max(0, offset - 20),
          });
          assert.ok(Array.isArray(list));
          if (offset) {
            // Rotate through confirmed identities across waves to respect ticket limits.
            const [uid] = tasks[metrics.reads % offset];
            assert.equal(
              (await invoke(observer, "ticket", uid, {})).n,
              confirmed.get(uid),
            );
          }
          metrics.reads++;
          await new Promise((r) => setTimeout(r, 15));
        } while (!done);
      })();
      await Promise.all(
        workers.map(async (c) => {
          while (next < size) {
            const [uid, b] = pending[next++];
            try {
              const result = await invoke(c, "register", uid, b);
              times.push(performance.now() - start);
              assert.ok(result.n);
              confirmed.set(uid, result.n);
            } catch (e) {
              metrics.failures++;
              console.error(e.message);
            }
          }
        }),
      );
      done = true;
      await monitor;
      const end = performance.now();
      const [uid, b] = pending[0];
      assert.equal(
        (await invoke(ctrl, "register", uid, b)).n,
        confirmed.get(uid),
      );
      const pct = (p) => Math.round(times[Math.ceil(p * times.length) - 1]);
      const wave = {
        size,
        avg: Math.round(times.reduce((a, b) => a + b, 0) / times.length),
        p95: pct(0.95),
        p99: pct(0.99),
        recovery: Math.round(performance.now() - end),
      };
      metrics.waves.push(wave);
      console.log(wave);
      offset += size;
    }
    const actual = await sql(
      "select jsonb_object_agg(uid,n) v from meet.alumni",
    );
    metrics.confirmed = confirmed.size;
    metrics.lost = [...confirmed].filter(
      ([uid, n]) => actual[uid] !== n,
    ).length;
    metrics.duplicates = confirmed.size - new Set(confirmed.values()).size;
    metrics.dbBytes = await sql(
      "select pg_database_size(current_database()) v",
    );
    const race = async (op, b) =>
      Promise.allSettled(workers.map((c) => invoke(c, op, admin, b)));
    const freeze = await race("freeze", {
      previous: 0,
      secret: randomBytes(32).toString("hex"),
    });
    assert.equal(freeze.filter((x) => x.status === "fulfilled").length, 1);
    const round = await race("advance", { id: 1, step: 0 });
    assert.equal(round.filter((x) => x.status === "fulfilled").length, 1);
    metrics.clientCPU = process.cpuUsage(startCPU);
    console.log(JSON.stringify(metrics));
    writeFileSync("load-results.json", JSON.stringify(metrics, null, 2));
    assert.equal(confirmed.size, 3000);
    assert.equal(metrics.failures + metrics.lost + metrics.duplicates, 0);
  }
} finally {
  await Promise.all(pool.map((c) => c.end()));
  await pg.stop();
}
