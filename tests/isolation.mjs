import { mkdtempSync } from "node:fs";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import local from "../practice.cjs";

// No user profile or production project is accessed by this test.
const root = mkdtempSync(".testdb-isolation-");
const actor = crypto.randomUUID();
for (const [event, before] of [
  [false, 0],
  [true, 0],
  [true, 2],
  [false, 1],
]) {
  const port = event ? 55474 : 55473;
  const { env, close } = await local.openPractice(
    root + (event ? "/event" : "/practice"),
    port,
    event,
  );
  try {
    const db = createClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const count = async () =>
      (await db.from("event_status").select("*").single()).data.total;
    const call = async (op, id) => {
      const { data, error } = await db.rpc("meet_api", {
        op,
        actor: id,
        payload: { key: id, name: "Synthetic Guest", dept: "IT", batch: 2018 },
      });
      assert.ifError(error);
      return data;
    };
    assert.equal(await count(), before);
    assert.equal((await call("ticket", actor))?.n, before ? 1 : undefined);
    assert.equal(await count(), before);
    if (!before) {
      assert.equal((await call("register", actor)).n, 1);
      assert.equal((await call("register", actor)).n, 1);
      if (event)
        assert.equal((await call("register", crypto.randomUUID())).n, 2);
      assert.equal(await count(), event ? 2 : 1);
    }
  } finally {
    await close();
  }
}
console.log(
  "PASS independent event and practice records, first numbers, retries and restart",
);
