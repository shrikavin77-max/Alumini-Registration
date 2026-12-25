import test from "node:test";
import assert from "node:assert/strict";
import { verify } from "../lib/verify.mjs";
import { number, departments, department } from "../lib/config.ts";
test("ticket format and department mapping", () => {
  assert.deepEqual([1, 25, 2000, 10000].map(number), [
    "0001",
    "0025",
    "2000",
    "10000",
  ]);
  assert.ok(departments.every((code) => !!department(code)));
});
test("incomplete or mismatched proof rejected", async () => {
  assert.equal(await verify({}), false);
  assert.equal(
    await verify({ seed: "invalid", roster: [1], commitment: "invalid" }),
    false,
  );
});
