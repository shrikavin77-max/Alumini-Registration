"use client";
import "@fontsource-variable/open-sans/index.css";
import { useEffect, useState, useRef } from "react";
import { createClient, Session } from "@supabase/supabase-js";
import { Ticket, Draw, number, department } from "../lib/config";
import { QRCodeSVG } from "qrcode.react";
import { Maximize, Trophy } from "lucide-react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import { verify } from "../lib/verify.mjs";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const db =
  url && key
    ? createClient(
        url,
        key,
        url === "http://127.0.0.1:55462"
          ? { auth: { storageKey: "skcet-local-event-auth" } }
          : {},
      )
    : null;
import { brand, DepartmentOptions, YearOptions } from "./shared";
import { request } from "../lib/request";
async function call(op: string, payload = {}) {
  const token = (await db?.auth.getSession())?.data.session?.access_token;
  return request(op, payload, token);
}
function download(name: string, value: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([value]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Organiser({ r }: { r: string }) {
  const game = r === "lucky-draw",
    history = r === "draw-history",
    admin = !game && !history;
  const [revision, setRevision] = useState(0);
  const [controls, allow] = useState(false);
  const [session, S] = useState<Session | null>(null),
    [rows, R] = useState<Ticket[] | null>(null),
    [draw, D] = useState<Draw | null>(null),
    [past, P] = useState<Draw[]>([]),
    [err, E] = useState(""),
    [busy, B] = useState(false),
    [opened, O] = useState(false),
    [origin, U] = useState("");
  const refresh = useRef(async () => {});
  useEffect(() => {
    U(
      process.env.NEXT_PUBLIC_EVENT_URL ||
        (["localhost", "127.0.0.1"].includes(location.hostname)
          ? location.origin
          : ""),
    );
    let generation = 0;
    const sub = db?.auth.onAuthStateChange((_, s) => {
      const current = ++generation;
      if (!s) {
        S(null);
        R(null);
        allow(false);
        return;
      }
      const validate = async () => {
        try {
          const access = await request("session", {}, s.access_token);
          if (current !== generation) return;
          allow(access.controls);
          S(s);
          E("");
        } catch (e: any) {
          if (current !== generation) return;
          S(null);
          R(null);
          allow(false);
          E(
            e.status === 401 || e.status === 403
              ? "Please sign in with an approved organiser account."
              : "Connection lost. Retrying…",
          );
          if (e.status !== 401 && e.status !== 403)
            setTimeout(() => {
              if (current === generation) validate();
            }, 5000);
        }
      };
      void validate();
    });
    return () => {
      generation++;
      sub?.data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!db || (admin && !session)) return;
    let active = true,
      running = false,
      again = false;
    let lastCompleted = 0,
      version = "",
      latest = 0;
    let snapshot: Ticket[] = [];
    async function load() {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        const state = await db!.from("event_status").select("*").single();
        if (state.error) throw Error("Connection lost. Retrying…");
        const current = state.data.total + ":" + state.data.revision;
        if (version === current) {
          if (active) E((old) => (old.includes("Retrying") ? "" : old));
          return;
        }
        if (history) {
          const results = await call("history");
          if (active) {
            P(results);
            version = current;
          }
          return;
        }
        if (
          admin &&
          version &&
          version.split(":")[1] !== String(state.data.revision)
        ) {
          latest = 0;
          snapshot = [];
        }
        const [d, list] = await Promise.all([
          call("live"),
          admin
            ? call("list", { after: latest })
            : session
              ? call("host").catch((e) => {
                  if (e.status === 403) return null;
                  throw e;
                })
              : null,
        ]);
        if (admin && d && lastCompleted !== (d.winner ? d.id : -d.id)) {
          const completed: Draw[] = await call("history");
          if (active) P(completed);
          lastCompleted = d.winner ? d.id : -d.id;
        }
        if (active) {
          D(d);
          if (admin) {
            snapshot = [
              ...list.filter((row: Ticket) => row.n > latest),
              ...snapshot,
            ];
            latest = snapshot[0]?.n || 0;
            setRevision(state.data.revision);
            R(snapshot);
          } else R(list);
          version = current;
          O(state.data.opened);
          E((old) => (old.includes("Retrying") ? "" : old));
        }
      } catch (e: any) {
        if (active) {
          if (e.status === 401 || e.status === 403) {
            R(null);
            S(null);
            allow(false);
          }
          E(e.message);
        }
      } finally {
        running = false;
        if (again && active) {
          again = false;
          load();
        }
      }
    }
    refresh.current = load;
    load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const channel = db
      .channel("meet")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "event_status" },
        () => {
          if (!timer)
            timer = setTimeout(() => {
              timer = undefined;
              load();
            }, 500);
        },
      )
      .subscribe();
    const poll = setInterval(load, game ? 5000 : 8000);
    return () => {
      active = false;
      clearInterval(poll);
      clearTimeout(timer);
      db?.removeChannel(channel);
    };
  }, [session, r]);
  async function run(fn: () => Promise<void>) {
    B(true);
    E("");
    try {
      await fn();
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const act = (op: string, p = {}) =>
    run(async () => {
      await call(op, p);
      await refresh.current();
    });
  const locked = draw && !draw.winner;
  const winners = new Set(past.map((x) => x.winner?.n));
  const eligible = locked
    ? draw.roster.length
    : (rows?.filter((t) => !winners.has(t.n)).length ?? 0);
  return (
    <>
      {!game && brand}
      {err && <aside role="alert">{err}</aside>}
      {game ? (
        <Stage host={controls && !!rows} d={draw} busy={busy} act={act} />
      ) : history ? (
        <main>
          <h1>Draw history</h1>
          {past.map((d) => (
            <Proof key={d.id} d={d} />
          ))}
        </main>
      ) : !session ? (
        <main className="registration">
          <h1>Organiser login</h1>
          <form
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              run(async () => {
                if (!db) throw Error("Database unavailable");
                const { error } = await db.auth.signInWithPassword({
                  email: String(fields.get("email")),
                  password: String(fields.get("password")),
                });
                if (error) throw error;
              });
            }}
          >
            <label>
              College Email ID
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button disabled={busy}>Login</button>
          </form>
        </main>
      ) : (
        <main>
          <nav>
            <a href="/admin">Attendance</a>
            <a href="/draw-history">Winner History</a>
            <button
              onClick={() =>
                run(async () => {
                  await request("logout");
                  const result = await db?.auth.signOut({ scope: "local" });
                  if (result?.error) throw result.error;
                })
              }
            >
              Logout
            </button>
          </nav>
          {!rows ? (
            <p>Checking organiser access…</p>
          ) : r === "admin/qr" ? (
            <section className="qr">
              <h1>Alumni Meet 2026</h1>26 December 2026<h2>Scan to register</h2>
              {origin ? (
                <QRCodeSVG
                  value={origin + "/register"}
                  level="Q"
                  size={360}
                  marginSize={4}
                />
              ) : (
                <p>Confirm the registration URL before printing.</p>
              )}
              {origin && origin + "/register"}
              <button disabled={!origin} onClick={() => print()}>
                Print QR code
              </button>
            </section>
          ) : (
            <>
              <h1 aria-live="polite">{rows.length} alumni registered</h1>
              <div className="totals">
                <span>
                  Last lucky number{" "}
                  <b>{rows.length ? number(rows[0].n) : "—"}</b>
                </span>
                <span>
                  Eligible participants <b>{eligible}</b>
                </span>
                <span>
                  Total winners <b>{winners.size}</b>
                </span>
                <span>
                  Registration <b>{opened ? "Open" : "Closed"}</b>
                </span>
              </div>
              <nav>
                <a href="/admin/qr">Registration QR code</a>
                {controls && (
                  <>
                    {" "}
                    <button
                      disabled={busy || !!locked}
                      onClick={() => act(opened ? "close" : "open")}
                    >
                      {opened ? "Close registration" : "Open registration"}
                    </button>
                    <button
                      disabled={busy || !eligible}
                      onClick={() => {
                        if (locked) location.assign("/lucky-draw");
                        else if (
                          confirm(
                            "Close registration and freeze all eligible numbers for this draw?",
                          )
                        )
                          run(async () => {
                            await call("freeze", { previous: draw?.id || 0 });
                            location.assign("/lucky-draw");
                          });
                      }}
                    >
                      {locked ? "Resume Lucky Draw" : "Start Lucky Draw"}
                    </button>
                  </>
                )}
              </nav>
              {controls && (
                <section style={{ marginBlock: 16 }}>
                  <button
                    style={{ backgroundColor: "#982318" }}
                    disabled={busy || !rows.length || !!draw || opened}
                    onClick={() => {
                      const phrase = "CLEAR " + rows.length;
                      if (
                        prompt(
                          "Archive all " +
                            rows.length +
                            " registrations, including hidden results? Old tickets will stop working. Attendance returns to zero and the next number is 0001. Registration stays closed. Type " +
                            phrase +
                            " to confirm.",
                        ) !== phrase
                      )
                        return;
                      run(async () => {
                        const practice =
                          process.env.NODE_ENV === "development" &&
                          process.env.NEXT_PUBLIC_SUPABASE_URL ===
                            "http://127.0.0.1:55460";
                        await call(
                          practice ? "archivePractice" : "archiveAttendance",
                          { total: rows.length, revision },
                        );
                        location.reload();
                      });
                    }}
                  >
                    Clear records
                  </button>
                  <p>
                    {draw
                      ? "Records locked after the first draw."
                      : opened
                        ? "Close registration before clearing records."
                        : "A private archive is saved before clearing all records."}
                  </p>
                </section>
              )}
              <Reception onSaved={() => refresh.current()} />
              <Attendance rows={rows} />
            </>
          )}
        </main>
      )}
    </>
  );
}
const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});
function Attendance({ rows }: { rows: Ticket[] }) {
  const [query, Q] = useState(""),
    [dept, F] = useState(""),
    [batch, Y] = useState("");
  const [page, go] = useState(0);
  useEffect(() => go(0), [query, dept, batch]);
  const matches = new Map<string, number>();
  const norm = (t: Ticket) =>
    [
      t.name
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[.\s]+/g, ""),
      t.dept,
      t.batch,
    ].join("|");
  for (const t of rows) matches.set(norm(t), (matches.get(norm(t)) || 0) + 1);
  const flag = (t: Ticket) =>
    matches.get(norm(t))! > 1 ? "Possible duplicate" : "";
  const filtered = rows.filter(
    (t) =>
      (!dept || dept === t.dept) &&
      (!batch || String(t.batch) === batch) &&
      (t.name + " " + number(t.n))
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function csv() {
    download(
      "attendance.csv",
      "\uFEFFNumber,Full Name,Department,Batch,Review,Registration time (IST)\r\n" +
        filtered
          .map((t) =>
            [
              number(t.n),
              t.name,
              department(t.dept),
              t.batch,
              flag(t),
              clock.format(new Date(t.arrived)),
            ]
              .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\r\n"),
    );
  }
  return (
    <>
      <div className="filters">
        <input
          aria-label="Search by name or lucky number"
          placeholder="Name or lucky number"
          type="search"
          onChange={(e) => Q(e.target.value)}
        />
        <select aria-label="Department" onChange={(e) => F(e.target.value)}>
          <option value="">All departments</option>
          <DepartmentOptions />
        </select>
        <select aria-label="Batch" onChange={(e) => Y(e.target.value)}>
          <option value="">All batches</option>
          <YearOptions />
        </select>
        <button onClick={csv}>Download attendance</button>
      </div>
      <p>{filtered.length} results</p>
      {filtered.length > 50 && (
        <nav aria-label="Attendance pages">
          <button disabled={page === 0} onClick={() => go(page - 1)}>
            Previous
          </button>
          Page {page + 1} of {Math.ceil(filtered.length / 50)}
          <button
            disabled={(page + 1) * 50 >= filtered.length}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
      <table>
        <thead>
          <tr>
            <th>Number</th>
            <th>Full name</th>
            <th>Department</th>
            <th>Batch</th>
            <th>Registered (IST)</th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(page * 50, page * 50 + 50).map((t) => (
            <tr key={t.n}>
              <td>{number(t.n)}</td>
              <td>
                {t.name}
                {flag(t) && <strong className="flag">{flag(t)}</strong>}
              </td>
              <td>{department(t.dept)}</td>
              <td>{t.batch}</td>
              <td>
                <time dateTime={t.arrived}>
                  {clock.format(new Date(t.arrived))}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Reception({ onSaved }: { onSaved: () => Promise<void> }) {
  const [busy, B] = useState(false),
    [message, M] = useState(""),
    [done, T] = useState<Ticket | null>(null);
  return (
    <details>
      <summary>Reception · assisted registration</summary>
      <p>
        First search the table below by name and check department and batch. For
        an existing match, confirm identity and share the number privately.
      </p>
      {done ? (
        <p role="status">
          {done.name} · {number(done.n)}{" "}
          <button onClick={() => T(null)}>Next alumnus</button>
        </p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            if (
              busy ||
              !confirm(
                "Confirm a new registration after checking existing tickets?",
              )
            )
              return;
            B(true);
            M("");
            try {
              const requestId =
                sessionStorage.getItem("assisted") || crypto.randomUUID();
              sessionStorage.setItem("assisted", requestId);
              const t = await call("assist", {
                ...data,
                batch: Number(data.batch),
                requestId,
              });
              T(t);
              sessionStorage.removeItem("assisted");
              await onSaved();
            } catch (e) {
              M(
                e instanceof Error
                  ? e.message
                  : "Please retry this same alumnus.",
              );
            } finally {
              B(false);
            }
          }}
        >
          <label>
            Full Name
            <input name="name" required minLength={2} maxLength={80} />
          </label>
          <label>
            Department
            <select name="dept" required>
              <option value="">Select department</option>
              <DepartmentOptions />
            </select>
          </label>
          <label>
            Batch
            <select name="batch" required>
              <option value="">Select year</option>
              <YearOptions />
            </select>
          </label>
          {message && (
            <p role="alert">
              {message} Retry the same alumnus before moving on.
            </p>
          )}
          <button disabled={busy}>Register at reception</button>
        </form>
      )}
    </details>
  );
}

function Proof({ d }: { d: Draw }) {
  const [msg, M] = useState("Verify independently");
  return (
    <section>
      <b>
        GIFT {d.id} · {number(d.winner!.n)}
      </b>
      <h2>{d.winner!.name}</h2>
      <p>
        {department(d.winner!.dept)} · {d.winner!.batch}
      </p>
      <p>
        Commitment
        <br />
        {d.commitment}
      </p>
      <p>
        Seed
        <br />
        {d.seed}
      </p>
      <button
        onClick={async () => {
          try {
            M(
              (await verify(d))
                ? "✓ All rounds verified"
                : "Verification failed",
            );
          } catch {
            M("Verification unavailable. Check the downloaded proof.");
          }
        }}
      >
        {msg}
      </button>
      <button
        onClick={() => download("gift-" + d.id + ".json", JSON.stringify(d))}
      >
        Download proof
      </button>
    </section>
  );
}
function Stage({
  d,
  host,
  act,
  busy,
}: {
  d: Draw | null;
  host: boolean;
  act: (op: string, p: object) => void;
  busy: boolean;
}) {
  const [auto, A] = useState(false),
    [count, C] = useState(0),
    [sound, S] = useState(false);
  const step = d?.rounds.length || 0,
    alive = d?.rounds.at(-1) || d?.roster || [],
    winner = d?.winner,
    set = new Set(alive);
  const [width, W] = useState(1440);
  useEffect(() => {
    const fit = () => W(innerWidth);
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    C(0);
    if (winner) {
      A(false);
      const canvas = document.createElement("canvas");
      canvas.className = "celebration";
      document.querySelector(".stage")?.appendChild(canvas);
      const burst = confetti.create(canvas, {
        resize: true,
        disableForReducedMotion: true,
      });
      burst({
        particleCount: 80,
        spread: 145,
        colors: ["#ffd872", "#ffffff", "#ffb437"],
      });
      return () => {
        burst.reset();
        canvas.remove();
      };
    }
  }, [d?.id, step, winner?.n]);
  useEffect(() => {
    if (!host || !d || winner || busy) return;
    if (count === 3 && sound) audio.current?.play().catch(() => S(false));
    if (count || auto) {
      const t = setTimeout(
        () => {
          if (count === 1) {
            C(0);
            act("advance", { id: d.id, step });
          } else C(count ? count - 1 : 3);
        },
        count ? 1000 : 4200,
      );
      return () => clearTimeout(t);
    }
  }, [host, d?.id, step, busy, count, auto, !!winner]);
  return (
    <div className="stage">
      <audio ref={audio} src={process.env.NEXT_PUBLIC_SOUND || "/count.wav"} />
      <nav>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document
                  .exitFullscreen()
                  .catch(() => alert("Exit full screen using Escape"))
              : document
                  .querySelector(".stage")
                  ?.requestFullscreen?.()
                  .catch(() => alert("Use the browser full screen control"))
          }
        >
          <Maximize size={17} /> Full screen
        </button>
        {host && d && !winner && (
          <>
            <button
              disabled={busy || !!count || auto}
              className="primary"
              onClick={() => C(3)}
            >
              Start round {step + 1}
            </button>
            <button
              onClick={() => {
                A(!auto);
                C(0);
              }}
            >
              {auto ? "Pause" : "Auto play"}
            </button>
            <button onClick={() => S(!sound)}>
              Sound {sound ? "on" : "off"}
            </button>
          </>
        )}
        {host && <a href="/admin">Dashboard</a>}
      </nav>
      <b>SKCET &nbsp; ✦ &nbsp; ALUMNI MEET 2026 {d && " · GIFT " + d.id}</b>
      <h2>Last Number Standing</h2>
      {!d ? (
        <p>Waiting for the host to freeze registration</p>
      ) : (
        <>
          {winner ? (
            <motion.div initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
              <Trophy size={60} className="mx-auto text-amber-300" />
              <b>WINNER</b>
              <h1>{number(winner.n)}</h1>
              <h2>{winner.name}</h2>
              {department(winner.dept)} · Class of {winner.batch}
              <p>Seed · {d.seed}</p>
            </motion.div>
          ) : (
            <>
              <h3>
                Round {step} &nbsp; / &nbsp;{" "}
                {alive.length === 3
                  ? "FINAL THREE"
                  : alive.length + " standing"}
              </h3>
              {alive.length <= 16 && (
                <div className="flex flex-wrap gap-3 justify-center my-3">
                  {alive.map((n) => (
                    <strong
                      key={n}
                      className={alive.length <= 3 ? "final" : ""}
                    >
                      {number(n)}
                    </strong>
                  ))}
                </div>
              )}
              <div
                className="board"
                style={{
                  gridTemplateColumns:
                    "repeat(" +
                    Math.min(
                      Math.ceil(Math.sqrt(d.roster.length * 1.05)),
                      Math.max(1, Math.floor(width / 31)),
                    ) +
                    ",1fr)",
                  fontSize:
                    "clamp(9px," +
                    Math.min(3, 41 / Math.sqrt(d.roster.length)) +
                    "vh,27px)",
                }}
              >
                {d.roster.map((n) => (
                  <span className={set.has(n) ? "alive" : ""} key={n}>
                    {String(n).padStart(4, "0")}
                  </span>
                ))}
              </div>
            </>
          )}
          <p>SHA-256 commitment · {d.commitment}</p>
        </>
      )}
      {!!count && (
        <div className="counter">
          <motion.div
            key={count}
            initial={{ scale: 1.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
          >
            {count}
          </motion.div>
        </div>
      )}
    </div>
  );
}
