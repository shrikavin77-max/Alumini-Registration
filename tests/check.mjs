import { spawnSync } from "node:child_process";
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:55442",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
  SUPABASE_SERVICE_ROLE_KEY: "test-secret",
  NEXT_PUBLIC_EVENT_URL: "http://127.0.0.1:55441",
  BROWSER_TEST: "1",
};
for (const args of [
  ["node_modules/next/dist/bin/next", "build", "--webpack"],
  process.argv.includes("--http")
    ? ["tests/load.mjs", "--http"]
    : ["tests/run.mjs"],
]) {
  const p = spawnSync(process.execPath, args, {
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (p.status !== 0) process.exit(p.status || 1);
}
