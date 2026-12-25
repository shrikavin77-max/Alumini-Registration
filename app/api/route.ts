import { cookies } from "next/headers";
import { database, collegeEmail } from "../../lib/server";
import { randomBytes, createHash } from "node:crypto";
import { departments } from "../../lib/config";
export async function POST(req: Request) {
  const fail = (error: string, status = 400) =>
    Response.json(
      { error },
      { status, headers: { "Cache-Control": "private, no-store" } },
    );
  try {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return fail("Invalid request", 403);
    const origin = req.headers.get("origin");
    const configured = process.env.NEXT_PUBLIC_EVENT_URL;
    if (
      origin &&
      origin !== (configured || new URL(req.url).origin) &&
      !(
        !configured &&
        new URL(req.url).hostname === "localhost" &&
        origin === "http://127.0.0.1:" + new URL(req.url).port
      )
    )
      return fail("Invalid origin", 403);
    if (Number(req.headers.get("content-length")) > 4096)
      return fail("Request too large", 413);
    const db = database();
    const raw = await req.text();
    if (raw.length > 4096) return fail("Request too large", 413);
    const {
      op,
      name: rawName,
      batch,
      dept,
      id,
      step,
      previous,
      revision,
      total,
      legacyKey,
      after,
      requestId,
    } = JSON.parse(raw);
    if (
      process.env.NODE_ENV === "development" &&
      op === "clearPractice" &&
      process.env.SKCET_DESKTOP_DEV === "1" &&
      !process.env.VERCEL &&
      process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:55460" &&
      origin === "http://localhost:3000" &&
      req.headers.get("host") === "localhost:3000"
    ) {
      (await cookies()).delete("skcet26-55460");
      return Response.json(true, { headers: { "Cache-Control": "no-store" } });
    }
    if (
      op === "archivePractice" &&
      !(
        process.env.NODE_ENV === "development" &&
        process.env.SKCET_DESKTOP_DEV === "1" &&
        !process.env.VERCEL &&
        process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:55460" &&
        origin === "http://localhost:3000" &&
        req.headers.get("host") === "localhost:3000" &&
        Number.isSafeInteger(total) &&
        total > 0 &&
        Number.isSafeInteger(revision)
      )
    )
      return fail("Practice only", 403);
    if (op === "logout" && origin) {
      (await cookies()).delete("skcet-organiser");
      return Response.json(true);
    }
    if (
      ![
        "register",
        "ticket",
        "archivePractice",
        "archiveAttendance",
        "session",
        "list",
        "host",
        "assist",
        "open",
        "close",
        "advance",
        "freeze",
        "live",
        "history",
      ].includes(op)
    )
      return fail("Unknown action");
    const name =
      typeof rawName === "string" ? rawName.trim().replace(/\s+/g, " ") : "";
    let actor: string | null = null,
      key;
    if (
      ["assist", "register"].includes(op) &&
      (!/^\p{L}[\p{L}\p{M} .’'-]{1,79}$/u.test(name) ||
        !departments.includes(dept) ||
        !Number.isInteger(batch) ||
        batch < 1998 ||
        batch > 2026)
    )
      return fail("Check your name, department and batch.");
    if (
      op === "assist" &&
      (!/^[a-f0-9-]{36}$/.test(requestId) ||
        Date.now() >= Date.parse("2026-12-27T00:00:00+05:30"))
    )
      return fail("Invalid reception request");
    if (op === "register" || op === "ticket") {
      const expires = new Date("2026-12-27T00:00:00+05:30");
      if (Date.now() >= expires.getTime())
        return fail("The event has ended.", 410);
      const jar = await cookies();
      const project = process.env.NEXT_PUBLIC_SUPABASE_URL!;
      const local =
        project.startsWith("http://127.0.0.1:") &&
        ["localhost", "127.0.0.1"].includes(new URL(req.url).hostname);
      const cookieName = local
        ? "skcet26-" + new URL(project).port
        : "__Host-skcet26";
      const digest = (token: string) =>
        createHash("sha256")
          .update("skcet-2026:" + token)
          .digest("hex");
      const valid = (token: unknown): token is string =>
        typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
      const save = (token: string) =>
        jar.set(cookieName, token, {
          expires,
          httpOnly: true,
          secure: !local,
          sameSite: "lax",
          path: "/",
        });
      const token = jar.get(cookieName)?.value;
      if (!valid(token)) {
        if (op !== "ticket")
          return fail("Enable cookies and reload this page to register.", 409);
        // Migrate an old browser credential only if it already has a ticket.
        if (valid(legacyKey)) {
          const old = await db.rpc("meet_api", {
            op: "ticket",
            actor: digest(legacyKey).slice(0, 32),
            payload: {},
          });
          if (old.error)
            return fail("Unable to retrieve ticket. Please retry.", 503);
          if (old.data) {
            save(legacyKey);
            return Response.json(old.data, {
              headers: { "Cache-Control": "no-store" },
            });
          }
        }
        // Issue before submission so concurrent retries share one database identity.
        save(randomBytes(32).toString("hex"));
        return Response.json(null, {
          headers: { "Cache-Control": "no-store" },
        });
      }
      key = digest(token);
      actor = key.slice(0, 32);
    } else if (!["live", "history"].includes(op)) {
      const jwt = req.headers.get("authorization")?.split(" ")[1];
      if (!jwt) return fail("Please sign in", 401);
      const {
        data: { user },
      } = await db.auth.getUser(jwt);
      if (!user) return fail("Please sign in again", 401);
      if (!collegeEmail(user.email)) return fail("Forbidden", 403);
      const controls = user.app_metadata?.event_admin === true;
      if (
        [
          "archiveAttendance",
          "archivePractice",
          "open",
          "close",
          "freeze",
          "advance",
          "host",
        ].includes(op) &&
        !controls
      )
        return fail("Forbidden", 403);
      actor = user.id;
      if (op === "archiveAttendance") {
        if (
          !controls ||
          !origin ||
          !Number.isSafeInteger(total) ||
          total < 1 ||
          !Number.isSafeInteger(revision)
        )
          return fail("Forbidden", 403);
        const archive = await db.rpc("archive_attendance", {
          actor,
          expected_total: total,
          expected_revision: revision,
        });
        if (archive.error || archive.data !== true)
          return fail(
            archive.error?.code === "P0001"
              ? archive.error.message
              : "Clear unavailable. Check the archive migration and refresh.",
            409,
          );
        return Response.json(true, {
          headers: { "Cache-Control": "no-store" },
        });
      }
      if (op === "session") {
        const access = await db.rpc("meet_api", {
          op: "host",
          actor,
          payload: {},
        });
        if (access.error || !Array.isArray(access.data))
          return fail("Organiser access not approved.", 403);
        (await cookies()).set("skcet-organiser", jwt, {
          httpOnly: true,
          secure:
            !process.env.NEXT_PUBLIC_SUPABASE_URL!.startsWith(
              "http://127.0.0.1:",
            ),
          sameSite: "strict",
          path: "/",
          maxAge: 86400,
        });
        return Response.json(
          { controls },
          { headers: { "Cache-Control": "no-store" } },
        );
      }
      if (op === "assist")
        key = createHash("sha256")
          .update("reception:" + actor + ":" + requestId)
          .digest("hex");
    }
    const { data, error } = await db.rpc("meet_api", {
      op,
      actor,
      payload: {
        ...(op === "archivePractice" ? { total, revision } : {}),
        hosted:
          process.env.VERCEL === "1" ||
          !process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith(
            "http://127.0.0.1:",
          ),
        name,
        batch,
        dept,
        key,
        id,
        step,
        previous,
        after:
          op === "list" && Number.isSafeInteger(after) && after >= 0
            ? after
            : undefined,
        secret: op === "freeze" ? randomBytes(32).toString("hex") : undefined,
      },
    });
    if (data?.limited) return fail("Please wait a minute and try again.", 429);
    if (error && !["23505", "P0001"].includes(error.code)) {
      console.error("meet_rpc_failure", op, error.code || "connection");
      return fail("The service is temporarily unavailable. Please retry.", 503);
    }
    if (error)
      return fail(
        error.code === "23505"
          ? "Already registered. Reload to see your ticket."
          : error.code === "P0001"
            ? error.message
            : "Request failed. Refresh and retry.",
        error.message === "Forbidden" ? 403 : 409,
      );
    return Response.json(data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    if (e instanceof SyntaxError) return fail("Invalid request");
    return fail("The service is temporarily unavailable. Please retry.", 503);
  }
}
