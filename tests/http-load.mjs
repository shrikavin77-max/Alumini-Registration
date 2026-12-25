import { localServer } from "./browser.mjs";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
export async function httpLoad(workers, admin, sql) {
  const idle = [...workers],
    queue = [];
  const query = async (text, args) => {
    const conn =
      idle.pop() || (await new Promise((resolve) => queue.push(resolve)));
    try {
      return (await conn.query(text, args)).rows[0].v;
    } finally {
      if (queue.length) queue.shift()(conn);
      else idle.push(conn);
    }
  };
  const stop = localServer(query, admin, 55441, 55442);
  const api = "http://127.0.0.1:55441/api";
  const summary = {
    waves: [],
    failed: 0,
    retried: 0,
    lost: 0,
    duplicates: 0,
    peakDriverBytes: 0,
  };
  const submitted = new Map();
  const post = async (op, cookie, fields = {}) => {
    const response = await fetch(api, {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
        ...(op === "list" ? { authorization: "Bearer admin" } : {}),
      },
      body: JSON.stringify({ op, ...fields }),
    });
    const value = await response.json();
    if (!response.ok) throw Error(String(response.status));
    return { value, cookie: response.headers.get("set-cookie")?.split(";")[0] };
  };
  try {
    await new Promise((r) => setTimeout(r, 2500));
    const body = { name: "Synthetic Guest", dept: "IT", batch: 2010 };
    for (const size of [50, 100, 250, 500, 500, 500, 500, 500, 100]) {
      const ids = [];
      for (let i = 0; i < size; i += 50)
        ids.push(
          ...(await Promise.all(
            Array.from({ length: 50 }, async () => {
              const c = (await post("ticket")).cookie;
              assert.ok(c);
              return c;
            }),
          )),
        );
      const times = [];
      const t = performance.now();
      const pending = ids.map(async (c) => {
        let value;
        try {
          value = (await post("register", c, body)).value;
        } catch {
          summary.failed++;
          value = (await post("register", c, body)).value;
          summary.retried++;
        }
        times.push(performance.now() - t);
        assert.ok(value.n);
        submitted.set(c, value.n);
      });
      const concurrent = post("list", null, { after: submitted.size });
      await Promise.all([...pending, concurrent]);
      summary.peakDriverBytes = Math.max(
        summary.peakDriverBytes,
        process.memoryUsage().rss,
      );
      const recovery = performance.now();
      await Promise.all(
        ids.slice(0, 10).map(async (c) => {
          assert.equal((await post("ticket", c)).value.n, submitted.get(c));
          assert.equal(
            (await post("register", c, body)).value.n,
            submitted.get(c),
          );
        }),
      );
      times.sort((a, b) => a - b);
      const percentile = (p) => Math.round(times[Math.ceil(size * p) - 1]);
      const stats = {
        size,
        avg: Math.round(times.reduce((a, b) => a + b) / size),
        p95: percentile(0.95),
        p99: percentile(0.99),
        recoveryMs: Math.round(performance.now() - recovery),
      };
      summary.waves.push(stats);
      console.log(stats);
    }
    const actual = await sql(
      "select jsonb_object_agg(identity_key,n) v from meet.alumni",
    );
    const { createHash } = await import("node:crypto");
    for (const [c, n] of submitted)
      if (
        actual[
          createHash("sha256")
            .update("skcet-2026:" + c.split("=")[1])
            .digest("hex")
        ] !== n
      )
        summary.lost++;
    summary.duplicates = submitted.size - new Set(submitted.values()).size;
    summary.confirmed = submitted.size;
    writeFileSync("http-results.json", JSON.stringify(summary, null, 2));
    assert.equal(summary.lost + summary.duplicates, 0);
    assert.equal(Object.keys(actual).length, 3000);
  } finally {
    stop();
  }
}
