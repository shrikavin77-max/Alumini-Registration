"use client";
import { useState, useEffect, useRef } from "react";

import { Ticket, number, department } from "../lib/config";
import { request as call } from "../lib/request";
import { brand, DepartmentOptions, YearOptions } from "./shared";

const localEvent =
  process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:55462";
const draftKey = localEvent ? "meet-draft-event-2026" : "meet-draft";
function legacyToken() {
  if (localEvent) return null;
  try {
    const key = localStorage.getItem("skcet-2026-browser");
    return key && /^[a-f0-9]{64}$/.test(key) ? key : null;
  } catch {
    return null;
  }
}
export default function Registration({
  hasToken = true,
  ended = false,
}: {
  hasToken?: boolean;
  ended?: boolean;
}) {
  const [ticket, T] = useState<Ticket | null | undefined>(
      hasToken ? undefined : null,
    ),
    [ready, setReady] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [slow, notice] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (ended) return;
    setReady(true);
    const legacyKey = legacyToken();
    if (!hasToken && !legacyKey) return;
    const controller = new AbortController();
    T(undefined);
    call("ticket", legacyKey ? { legacyKey } : {}, undefined, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        try {
          if (value) sessionStorage.removeItem(draftKey);
          if (legacyKey && !hasToken)
            localStorage.removeItem("skcet-2026-browser");
        } catch {
          /* Storage may be disabled. */
        }
        T(value);
      })
      .catch((err) => {
        if (!controller.signal.aborted) E(err.message);
      });
    return () => controller.abort();
  }, [hasToken, ended]);
  useEffect(() => {
    if (ticket) result.current?.focus();
    if (ticket !== null || !form.current) return;
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) || "{}");
      for (const key of ["name", "dept", "batch"]) {
        const el = form.current.elements.namedItem(key);
        if (
          (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) &&
          !el.value &&
          typeof draft[key] === "string"
        )
          el.value = draft[key];
      }
    } catch {
      /* A draft is optional. */
    }
  }, [ticket]);
  return (
    <>
      {brand}
      <main className="registration">
        <h1>Alumni Meet 2026</h1>
        <p className="date">26 December 2026</p>
        {ended ? (
          <p role="alert">The event has ended.</p>
        ) : ticket === undefined ? (
          error ? (
            <div role="alert">
              {error}
              <button onClick={() => location.reload()}>Retry</button>
            </div>
          ) : (
            <p role="status">Checking for your ticket…</p>
          )
        ) : ticket ? (
          <div className="success">
            <h2 tabIndex={-1} ref={result}>
              Registration Successful!
            </h2>
            <p>{ticket.name}</p>
            <div className="lucky">
              Your lucky number<strong>{number(ticket.n)}</strong>
            </div>
            <p>
              {department(ticket.dept)}
              <br />
              Batch of {ticket.batch}
            </p>
            <b>
              Your lucky number is saved. Scan the same QR code again to view
              your ticket.
            </b>
            {process.env.NODE_ENV === "development" &&
              process.env.NEXT_PUBLIC_SUPABASE_URL ===
                "http://127.0.0.1:55460" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    B(true);
                    try {
                      await call("clearPractice");
                      localStorage.removeItem("skcet-2026-browser");
                      sessionStorage.removeItem(draftKey);
                      location.reload();
                    } catch {
                      E("Could not clear the test session. Please retry.");
                      B(false);
                    }
                  }}
                >
                  Clear this browser’s test session
                </button>
              )}
            {error && <p role="alert">{error}</p>}
          </div>
        ) : (
          <form
            ref={form}
            method="post"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              const timer = setTimeout(() => notice(true), 3000);
              let saved = false;
              try {
                sessionStorage.setItem(draftKey, JSON.stringify(fields));
                saved = true;
              } catch {
                saved = false;
              }
              B(true);
              E("");
              try {
                // Bootstrap the HttpOnly credential only on submission. A second
                // tab may already have completed registration while this form was open.
                const submit = async () => {
                  const existing = await call("ticket");
                  return (
                    existing ??
                    (await call("register", {
                      ...fields,
                      batch: Number(fields.batch),
                    }))
                  );
                };
                T(
                  navigator.locks
                    ? await navigator.locks.request(
                        "skcet-2026",
                        { ifAvailable: true },
                        (lock) => {
                          if (!lock)
                            throw Error(
                              "Registration is in progress in another tab. Please retry.",
                            );
                          return submit();
                        },
                      )
                    : await submit(),
                );
                try {
                  sessionStorage.removeItem(draftKey);
                } catch {
                  console.warn("Browser storage unavailable");
                }
              } catch (err) {
                E(
                  (err instanceof Error ? err.message : "Please try again.") +
                    (saved ? " Your details are saved in this tab." : ""),
                );
              } finally {
                clearTimeout(timer);
                notice(false);
                B(false);
              }
            }}
          >
            <label>
              Full Name
              <input
                required
                minLength={2}
                maxLength={80}
                name="name"

                autoComplete="name"
              />
            </label>
            <label>
              Department
              <select
                required

                name="dept"
              >
                <option value="" disabled>
                  Select department
                </option>
                <DepartmentOptions />
              </select>
            </label>
            <label>
              Batch (passed-out year)
              <select
                required

                name="batch"
              >
                <option value="" disabled>
                  Select year
                </option>
                <YearOptions />
              </select>
            </label>
            {error && <p role="alert">{error}</p>}
            {slow && <p role="status">Your connection is slow. Please wait.</p>}
            <button disabled={!ready || busy}>
              {busy ? "Registering…" : "Register"}
            </button>
            <p className="privacy">
              SKCET uses these details for attendance and the lucky draw.
              Winners’ names, departments and batches are shown on screen and in
              draw history. This browser saves your ticket.
            </p>
          </form>
        )}
      </main>
    </>
  );
}
