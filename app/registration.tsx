"use client";
import { useState, useEffect, useRef } from "react";

import { Ticket, number, department } from "../lib/config";
import { request as call } from "../lib/request";
import { brand, DepartmentOptions, YearOptions } from "./shared";
async function restoreTicket() {
  const restore = async () => {
    let legacyKey: string | null = null;
    try {
      legacyKey = localStorage.getItem("skcet-2026-browser");
    } catch {
      legacyKey = null;
    }
    const existing = await call("ticket", legacyKey ? { legacyKey } : {});
    if (existing && legacyKey) {
      try {
        localStorage.removeItem("skcet-2026-browser");
      } catch {
        console.warn("Legacy browser storage unavailable");
      }
    }
    return existing;
  };
  return navigator.locks
    ? navigator.locks.request("skcet-2026", restore)
    : restore();
}
export default function Registration() {
  const [ticket, T] = useState<Ticket | null>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [slow, notice] = useState(false);
  const draft = useRef<Record<string, string>>({});
  const result = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    if (ticket) {
      result.current?.focus();
      return;
    }

    if (!ticket && ticket !== null)
      restoreTicket()
        .then((v) => {
          if (active) {
            try {
              if (v) sessionStorage.removeItem("meet-draft");
              else
                draft.current =
                  JSON.parse(sessionStorage.getItem("meet-draft") || "{}") ||
                  {};
            } catch {
              draft.current = {};
            }
            T(v);
          }
        })
        .catch((e) => {
          if (active) E(e.message);
        });

    return () => {
      active = false;
    };
  }, [ticket]);
  return (
    <>
      {brand}
      <main className="registration">
        <h1>Alumni Meet 2026</h1>
        <p className="date">26 December 2026</p>
        {ticket === undefined ? (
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
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const fields = Object.fromEntries(new FormData(e.currentTarget));
              const timer = setTimeout(() => notice(true), 3000);
              let saved = false;
              try {
                sessionStorage.setItem("meet-draft", JSON.stringify(fields));
                saved = true;
              } catch {
                saved = false;
              }
              B(true);
              E("");
              try {
                T(
                  await call("register", {
                    ...fields,
                    batch: Number(fields.batch),
                  }),
                );
                try {
                  sessionStorage.removeItem("meet-draft");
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
                defaultValue={draft.current.name}
                autoComplete="name"
              />
            </label>
            <label>
              Department
              <select
                required
                defaultValue={draft.current.dept || ""}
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
                defaultValue={draft.current.batch || ""}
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
            <button disabled={busy}>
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
