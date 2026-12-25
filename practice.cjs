"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, randomBytes } = require("node:crypto");
const http = require("node:http");

exports.openPractice = async function openPractice(directory, port = 55460) {
  const { PGlite } = require("@electric-sql/pglite");
  const origin = "http://localhost:3000";
  const host = "127.0.0.1:" + port;
  const secret = randomUUID();
  let db,
    admin,
    ready = false;
  const sessions = new Map();
  const server = http.createServer(async (req, res) => {
    if (
      !ready ||
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      return res.writeHead(403).end();
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") return res.end();
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 16384) return res.writeHead(413).end();
      }
      const b = JSON.parse(raw || "{}");
      const route = req.method + " " + req.url.split("?")[0];
      const token = req.headers.authorization?.slice(7);
      const user = {
        id: admin.id,
        email: admin.email,
        aud: "authenticated",
        app_metadata: {},
        user_metadata: {},
      };
      let data;
      if (route === "POST /auth/v1/token") {
        if (b.email !== admin.email || b.password !== admin.password)
          return res
            .writeHead(400)
            .end(
              JSON.stringify({
                message: "Please sign in with the local practice credentials.",
                code: "invalid_credentials",
              }),
            );
        const access_token = randomUUID();
        sessions.set(access_token, Date.now() + 86400000);
        data = {
          user,
          access_token,
          refresh_token: randomUUID(),
          token_type: "bearer",
          expires_in: 86400,
        };
      } else if (route === "GET /auth/v1/user") {
        if (!(sessions.get(token) > Date.now()))
          return res.writeHead(401).end('{"message":"Sign in again"}');
        data = user;
      } else if (route === "POST /auth/v1/logout") {
        sessions.delete(token);
        data = {};
      } else if (route === "GET /rest/v1/event_status") {
        data = (await db.query("select * from public.event_status")).rows[0];
      } else if (
        route === "POST /rest/v1/rpc/meet_api" &&
        req.headers.apikey === secret
      ) {
        data = (
          await db.query("select public.meet_api($1,$2,$3) v", [
            b.op,
            b.actor ?? null,
            b.payload ?? {},
          ])
        ).rows[0].v;
      } else return res.writeHead(403).end('{"message":"Forbidden"}');
      res.end(JSON.stringify(data));
    } catch (e) {
      res
        .writeHead(400)
        .end(JSON.stringify({ message: e.message, code: e.code }));
    }
  });
  // Reserve the single local endpoint before opening the embedded database.
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  async function close() {
    ready = false;
    await new Promise((resolve) => server.close(resolve));
    await db?.close();
  }
  try {
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, "admin.json");
    const store = path.join(directory, "postgres");
    const fresh = !fs.existsSync(file) && !fs.existsSync(store);
    if (fresh) {
      admin = {
        email: "admin@skcet.local",
        password: randomBytes(16).toString("hex"),
        id: randomUUID(),
      };
      fs.writeFileSync(file, JSON.stringify(admin, null, 2), {
        flag: "wx",
        mode: 0o600,
      });
    } else {
      if (!fs.existsSync(path.join(store, "PG_VERSION")))
        throw Error(
          "Incomplete practice database. Check " +
            directory +
            ". No reset attempted.",
        );
      admin = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!admin.email || !admin.password || !admin.id)
        throw Error("Check " + file);
    }
    db = new PGlite(store);
    if (fresh)
      await db.transaction(async (tx) => {
        await tx.exec(
          "create role anon; create role authenticated; create role service_role; create publication supabase_realtime;",
        );
        for (const f of ["202612240001_event.sql", "202612250001_guard.sql"])
          await tx.exec(
            fs.readFileSync(
              path.join(__dirname, "supabase", "migrations", f),
              "utf8",
            ),
          );
        await tx.query("insert into meet.admins values($1)", [admin.id]);
        await tx.exec("update public.event_status set opened=true");
      });
    if (
      !(await db.query("select 1 from meet.admins where uid=$1", [admin.id]))
        .rows.length
    )
      throw Error("Practice administrator mismatch. Check " + file);
    ready = true;
    console.log(
      "LOCAL PRACTICE ONLY - stored on this PC. Admin login details: " + file,
    );
    return {
      close,
      env: {
        NEXT_PUBLIC_EVENT_URL: origin,
        NEXT_PUBLIC_SUPABASE_URL: "http://" + host,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "practice",
        SUPABASE_SERVICE_ROLE_KEY: secret,
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
};
