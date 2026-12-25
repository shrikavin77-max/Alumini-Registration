"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, randomBytes } = require("node:crypto");
const http = require("node:http");

exports.openPractice = async function openPractice(
  directory,
  port = 55460,
  event = false,
) {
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
        app_metadata: { event_admin: true },
        user_metadata: {},
      };
      let data;
      if (route === "POST /auth/v1/token") {
        if (b.email !== admin.email || b.password !== admin.password)
          return res.writeHead(400).end(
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
        (route === "POST /rest/v1/rpc/meet_api" ||
          route === "POST /rest/v1/rpc/archive_attendance") &&
        req.headers.apikey === secret
      ) {
        if (
          route === "POST /rest/v1/rpc/archive_attendance" &&
          req.headers.apikey === secret &&
          event &&
          b.actor === admin.id
        ) {
          data = (
            await db.query("select public.archive_attendance($1,$2,$3) v", [
              b.actor,
              b.expected_total,
              b.expected_revision,
            ])
          ).rows[0].v;
        } else if (b.op === "archivePractice") {
          if (
            event ||
            port !== 55460 ||
            b.actor !== admin.id ||
            directory !==
              path.join(
                require("node:os").homedir(),
                "AppData",
                "Local",
                "SKCET-Alumni-2026",
                "practice",
              )
          )
            return res.writeHead(403).end('{"message":"Practice only"}');
          data = await db.transaction(async (tx) => {
            const state = (
              await tx.query(
                "select total,revision from public.event_status where id=1 for update",
              )
            ).rows[0];
            if (
              !state.total ||
              state.total !== b.payload.total ||
              state.revision !== b.payload.revision ||
              (await tx.query("select 1 from meet.draws limit 1")).rows.length
            )
              throw Error(
                "Attendance changed or a draw exists. Refresh and check the list.",
              );
            await tx.exec(
              "create table if not exists meet.practice_archive (saved timestamptz default now(), records jsonb not null); alter table meet.practice_archive enable row level security",
            );
            const backup = await tx.query(
              "insert into meet.practice_archive(records) select jsonb_agg(a order by n) from meet.alumni a returning jsonb_array_length(records) as count",
            );
            if (backup.rows[0].count !== state.total)
              throw Error("Attendance mismatch. Reset cancelled.");
            await tx.exec(
              "delete from meet.alumni; update public.event_status set total=0, revision=revision+1 where id=1",
            );
            return true;
          });
        } else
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
    const existed = fs.existsSync(directory);
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, "admin.json");
    const store = path.join(directory, "postgres");
    const fresh = !fs.existsSync(file) && !fs.existsSync(store);
    if (fresh && event && port === 55462)
      throw Error(
        "Local event not initialized. Obtain organiser approval before creating an event. Use development for testing.",
      );
    if (fresh && event && existed)
      throw Error(
        "Existing event folder without database. Check backups before proceeding.",
      );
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
    const loginFile = path.join(directory, "organiser.json");
    if (port === 55460 && !event && fs.existsSync(loginFile)) {
      const login = JSON.parse(fs.readFileSync(loginFile, "utf8"));
      admin.email = login.email;
      admin.password = login.password;
    } else admin.email = "25ad001@skcet.ac.in";
    if (!/^25ad[0-9]{3}@skcet[.]ac[.]in$/.test(admin.email) || !admin.password)
      throw Error("Invalid local organiser configuration");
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
        if (event) {
          const check =
            await tx.query(`select 1 from public.event_status where id=1
            and not opened and total=0 and revision=0
            and not exists(select from meet.alumni)
            and not exists(select from meet.draws)
            and not exists(select from meet.rounds)`);
          if (check.rows.length !== 1)
            throw Error("Event is not empty. Initialization blocked.");
          await tx.exec(
            "alter table meet.alumni add constraint production_no_demo check (identity_key not like 'demo-%')",
          );
        }
        await tx.exec("update public.event_status set opened=true");
      });
    if (event) {
      const {
        rows: [state],
      } =
        await db.query(`select total, (select count(*)::int from meet.alumni) as attendance,
        (select coalesce(max(n),0) from meet.alumni) as last from public.event_status where id=1
        and exists(select from pg_constraint where conrelid='meet.alumni'::regclass and conname='production_no_demo' and convalidated)`);
      if (
        !state ||
        state.total !== state.attendance ||
        state.total !== state.last
      )
        throw Error(
          "Event verification failed. Check records before continuing.",
        );
      console.log(
        "Local event attendance:",
        state.attendance,
        "Last assigned:",
        state.last,
      );
    }
    if (
      !(await db.query("select 1 from meet.admins where uid=$1", [admin.id]))
        .rows.length
    )
      throw Error("Practice administrator mismatch. Check " + file);
    if (
      event &&
      !(
        await db.query(
          "select to_regprocedure('public.archive_attendance(uuid,integer,integer)') v",
        )
      ).rows[0].v
    )
      await db.transaction(
        async (tx) =>
          await tx.exec(
            fs.readFileSync(
              path.join(
                __dirname,
                "supabase",
                "migrations",
                "202612250002_archive.sql",
              ),
              "utf8",
            ),
          ),
      );
    ready = true;
    console.log(
      (event ? "LOCAL EVENT 2026" : "LOCAL PRACTICE ONLY") +
        " - stored on this PC. Admin login details: " +
        file,
    );
    return {
      close,
      env: {
        NEXT_PUBLIC_EVENT_URL: origin,
        NEXT_PUBLIC_SUPABASE_URL: "http://" + host,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: event ? "local-event" : "practice",
        SUPABASE_SERVICE_ROLE_KEY: secret,
      },
    };
  } catch (e) {
    await close();
    throw e;
  }
};
