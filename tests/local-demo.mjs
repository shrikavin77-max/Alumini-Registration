import Embedded from "embedded-postgres";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
const fresh = process.argv.includes("--empty");
const port = fresh ? 3001 : 3000,
  backend = fresh ? 55445 : 55440;
const pg = new Embedded({
  databaseDir: ".testdb-demo-" + Date.now(),
  port: fresh ? 55446 : 55439,
  user: "postgres",
  password: crypto.randomUUID(),
  persistent: false,
  onLog: () => {},
});
await pg.initialise();
await pg.start();
const db = pg.getPgClient();
await db.connect();
await db.query(
  "create role anon;create role authenticated;create role service_role;create publication supabase_realtime;",
);
await db.query(
  readFileSync("supabase/migrations/202612240001_event.sql", "utf8"),
);
await db.query(
  readFileSync("supabase/migrations/202612250001_guard.sql", "utf8"),
);
if (!fresh) {
  await db.query("set meet.seed_demo='yes'");
  await db.query(readFileSync("tests/demo.sql", "utf8"));
}
const demoPassword = crypto.randomUUID();
console.log("Temporary demo password:", demoPassword);
const admin = crypto.randomUUID(),
  secret = crypto.randomUUID(),
  users = new Map(),
  sessions = new Map();
await db.query("insert into meet.admins values($1)", [admin]);
if (fresh) await db.query("update public.event_status set opened=true");
console.log("Local rehearsal only", port);
const server = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (
    origin &&
    !["http://127.0.0.1:" + port, "http://localhost:" + port].includes(origin)
  )
    return res.writeHead(403).end();
  res.setHeader(
    "Access-Control-Allow-Origin",
    origin || "http://127.0.0.1:" + port,
  );
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") return res.end();
  try {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const b = JSON.parse(raw || "{}"),
      path = req.url.split("?")[0];
    const email = b.email?.toLowerCase(),
      token = req.headers.authorization?.slice(7);
    let data = {};
    if (path.endsWith("/token") || path.endsWith("/verify")) {
      const login = path.endsWith("/token");
      if (
        login
          ? email !== "25ad001@skcet.ac.in" || b.password !== demoPassword
          : !email || b.token !== "123456"
      )
        throw Error("Use the local demo credentials");
      if (!users.has(email)) users.set(email, crypto.randomUUID());
      const user = {
        id: login ? admin : users.get(email),
        email,
        email_confirmed_at: new Date().toISOString(),
        app_metadata: { event_admin: login },
        user_metadata: {},
        aud: "authenticated",
      };
      const access_token = crypto.randomUUID();
      sessions.set(access_token, user);
      data = {
        user,
        token_type: "bearer",
        access_token,
        refresh_token: crypto.randomUUID(),
        expires_in: 86400,
      };
    } else if (path.endsWith("/user")) data = sessions.get(token) || {};
    else if (path.endsWith("/event_status"))
      data = (await db.query("select * from public.event_status")).rows[0];
    else if (path.endsWith("/rpc/meet_api") && req.headers.apikey === secret)
      data = (
        await db.query("select public.meet_api($1,$2,$3) v", [
          b.op,
          b.actor,
          b.payload,
        ])
      ).rows[0].v;
    res.end(JSON.stringify(data));
  } catch (e) {
    res
      .writeHead(400)
      .end(JSON.stringify({ message: e.message, code: e.code }));
  }
});
server.listen(backend, "127.0.0.1");
const app = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + backend,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo",
      SUPABASE_SERVICE_ROLE_KEY: secret,
      SKCET_EMPTY: fresh ? "yes" : "no",
    },
  },
);
app.on("exit", async () => {
  server.close();
  await db.end();
  await pg.stop();
});
