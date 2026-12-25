"use strict";
const { spawn, spawnSync } = require("node:child_process");
const { existsSync } = require("node:fs");
const net = require("node:net");
const http = require("node:http");
const { promises: dns } = require("node:dns");
const { setTimeout: delay } = require("node:timers/promises");
const mode = process.argv[2];
const prod = mode === "start";
let practice;
const base = "http://localhost:3000";
const npm = (script) => ["/d", "/c", "npm.cmd", ...script];
const options = {
  cwd: __dirname,
  stdio: "inherit",
  env: {
    ...process.env,
    SKCET_EMPTY: "no",
    SKCET_LOCAL_BUILD: "0",
    SKCET_DESKTOP_DEV: prod ? "0" : "1",
  },
};
const shell = process.env.ComSpec || "cmd.exe";
function get(address, path) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      {
        hostname: address,
        port: 3000,
        path,
        headers: { Host: "localhost:3000" },
        agent: false,
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (part) => (body += part));
        res.on("error", reject);
        res.on("end", () => resolve({ status: res.statusCode, body }));
      },
    );
    req.setTimeout(15000, () =>
      req.destroy(new Error("Page request timed out")),
    );
    req.on("error", reject);
  });
}
async function main() {
  if (!["dev", "start"].includes(mode))
    throw Error("Use one of the two .bat launchers.");
  if (Number(process.versions.node.split(".")[0]) < 22)
    throw Error("Use Node.js 24 LTS or newer.");
  const { scripts } = require("./package.json");
  if (!scripts[mode] || !scripts.build)
    throw Error("Expected npm scripts missing from package.json.");
  console.log("\nSKCET Alumni Meet - " + (prod ? "Production" : "Development"));
  console.log(
    "Registration:    " +
      base +
      "/register\nAdmin dashboard: " +
      base +
      "/admin\nLucky draw:      " +
      base +
      "/lucky-draw\n",
  );
  const { combinedEnv, loadedEnvFiles } = require("@next/env").loadEnvConfig(
    __dirname,
    !prod,
  );
  const missing = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ].filter((k) => !combinedEnv[k]?.trim());
  const local = missing.length === 3 && !combinedEnv.VERCEL;
  if (!prod && !local)
    throw Error(
      "Development launcher requires isolated local practice storage. Remove Supabase settings from this development environment.",
    );
  if (missing.length && !local)
    throw Error(
      "Missing database configuration: " +
        missing.join(", ") +
        ".\nCreate " +
        __dirname +
        "\\.env.local using .env.example and your approved Supabase project settings. No database was started or reset.",
    );
  if (
    combinedEnv.NEXT_PUBLIC_EVENT_URL &&
    combinedEnv.NEXT_PUBLIC_EVENT_URL !== base
  )
    throw Error(
      "Set NEXT_PUBLIC_EVENT_URL to " +
        base +
        " in your local settings before launching.",
    );
  if (
    !local &&
    combinedEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ===
      combinedEnv.SUPABASE_SERVICE_ROLE_KEY
  )
    throw Error("The public and private Supabase keys must be different.");
  const { address } = await dns.lookup("localhost");
  if (!["127.0.0.1", "::1"].includes(address))
    throw Error("localhost must resolve to a local loopback address.");
  await new Promise((resolve, reject) => {
    const check = net.createServer();
    check.once("error", (e) =>
      reject(
        Error(
          "Cannot bind localhost:3000 (" +
            e.code +
            "). Stop the other launcher first. No process was stopped.",
        ),
      ),
    );
    check.listen(3000, address, () => check.close(resolve));
  });
  if (local) {
    if (!existsSync("node_modules/@electric-sql/pglite/package.json"))
      throw Error(
        "Local database package missing. Run npm.cmd ci --include=dev in the project folder.",
      );
    practice = await require("./practice.cjs").openPractice(
      require("node:path").join(
        require("node:os").homedir(),
        "AppData",
        "Local",
        "SKCET-Alumni-2026",
        prod ? "event-2026" : "practice",
      ),
      prod ? 55462 : 55460,
      prod,
    );
    Object.assign(options.env, practice.env, {
      SKCET_LOCAL_BUILD: prod ? "1" : "0",
    });
  }
  const build = local ? ".next-practice/BUILD_ID" : ".next/BUILD_ID";
  const fs = require("node:fs");
  const inputs = [
    ...loadedEnvFiles.map((f) => f.path),
    "next.config.mjs",
    "package.json",
    "launch-alumni.cjs",
    "practice.cjs",
  ];
  if (prod)
    for (const dir of ["app", "lib"])
      for (const path of fs.readdirSync(dir, { recursive: true }))
        inputs.push(dir + "/" + path);
  if (
    prod &&
    (!existsSync(build) ||
      inputs.some((f) => fs.statSync(f).mtimeMs > fs.statSync(build).mtimeMs))
  ) {
    console.log(
      "Production build missing or environment settings changed. Running npm run build...",
    );
    if (spawnSync(shell, npm(["run", "build"]), options).status !== 0)
      throw Error("Production build failed. Check the build output above.");
  }
  console.log(
    "Starting " +
      scripts[mode] +
      " on " +
      address +
      " port 3000. Keep this window open. Press Ctrl+C to stop.",
  );
  const args = prod ? ["start", "--"] : ["run", "dev", "--", "--webpack"];
  const child = spawn(
    shell,
    npm([...args, "--hostname", "localhost", "--port", "3000"]),
    options,
  );
  let ended = false;
  child.once("close", () => practice?.close());
  child.once("error", (e) => {
    ended = true;
    console.error("ERROR: Cannot launch npm:", e.message);
    process.exitCode = 1;
  });
  child.once("exit", (code) => {
    ended = true;
    if (code !== 0) {
      console.error("ERROR: Server exited. Check the Next.js output above.");
      process.exitCode = 1;
    }
  });
  const deadline = Date.now() + 150000;
  let reason = "No response";
  while (!ended && Date.now() < deadline) {
    try {
      const page = await get(address, "/register");
      if (ended) return;
      if (page.status !== 200 || !page.body.includes("Alumni Meet 2026"))
        throw Error(
          "Registration returned HTTP " +
            page.status +
            " or an unexpected page.",
        );
      const health = await get(address, "/api/health");
      if (health.status !== 200 || JSON.parse(health.body).ok !== true) {
        console.error(
          "ERROR: Database health check failed. Browser not opened. Check your Supabase URL, keys, network and both migrations. Press Ctrl+C to stop before retrying.",
        );
        return;
      }
      console.log(
        "Registration page and database ready. Opening your browser...",
      );
      const browser = spawnSync(
        shell,
        ["/d", "/c", "start", "", base + "/register"],
        options,
      );
      if (browser.status !== 0)
        console.warn(
          "Browser launch failed. Open " + base + "/register manually.",
        );
      return;
    } catch (e) {
      reason = e.message;
      await delay(750);
    }
  }
  if (!ended)
    console.error(
      "ERROR: Server did not become ready within 150 seconds. " +
        reason +
        ". Check logs or press Ctrl+C to stop.",
    );
}
main().catch(async (e) => {
  console.error("ERROR:", e.message);
  process.exitCode = 1;
  await practice?.close();
});
