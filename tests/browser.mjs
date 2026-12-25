import { createServer } from "node:http";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
export function localServer(q, admin, web = 55441, backend = 55442) {
  const uid = crypto.randomUUID();
  const server = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") return res.end();
    let raw = "";
    for await (const c of req) raw += c;
    const b = JSON.parse(raw || "{}");
    const actor =
      req.headers.authorization === "Bearer admin" || req.url.includes("/token")
        ? admin
        : uid;
    const user = {
      id: actor,
      email: actor === admin ? "25ad001@skcet.ac.in" : "25ad002@skcet.ac.in",
      email_confirmed_at: new Date().toISOString(),
      app_metadata: { event_admin: actor === admin },
      user_metadata: {},
      aud: "authenticated",
    };
    let data = {};
    try {
      if (req.url.includes("/user")) data = user;
      if (req.url.includes("/verify") || req.url.includes("/token"))
        data = {
          user,
          token_type: "bearer",
          access_token: actor === admin ? "admin" : "guest",
          refresh_token: "refresh",
          expires_in: 3600,
        };
      if (req.url.includes("/event_status"))
        data = await q("select to_jsonb(s) v from public.event_status s");
      if (req.url.includes("/rpc/"))
        data = await q("select public.meet_api($1,$2,$3) v", [
          b.op,
          b.actor,
          b.payload,
        ]);
    } catch (e) {
      res.statusCode = 400;
      data = { message: e.message, code: e.code };
    }
    res.end(JSON.stringify(data));
  });
  server.listen(backend, "127.0.0.1");
  const app = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      String(web),
    ],
    {
      stdio: "inherit",
      windowsHide: true,
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:" + backend,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
        SUPABASE_SERVICE_ROLE_KEY: "test-secret",
      },
    },
  );
  return () => {
    app.kill();
    server.closeAllConnections();
    server.close();
  };
}
export async function browserTest(q, admin) {
  const stop = localServer(q, admin);
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.log(e.message));
    const visit = async (path) => {
      const res = await page.goto("http://127.0.0.1:55441/" + path);
      assert.equal(res.status(), 200);
    };
    const click = (t) => page.getByText(t, { exact: true }).first().click();
    const see = (t) => page.getByText(t, { exact: true }).first().waitFor();
    await new Promise((r) => setTimeout(r, 1800));
    await visit("register");
    const denial = await page.request.post("http://127.0.0.1:55441/api", {
      headers: { Origin: "https://invalid.example" },
      data: { op: "ticket" },
    });
    assert.equal(denial.status(), 403);
    assert.match(denial.headers()["cache-control"], /no-store/);

    const submit = async (p) => {
      await p.locator("[name=name]").fill("Test Guest");
      await p.locator("[name=dept]").selectOption("CSE");
      await p.locator("[name=batch]").selectOption("2020");
      await p.getByRole("button", { name: "Register", exact: true }).click();
      await p.getByText("Registration Successful!").waitFor();
    };
    await page.locator("[name=name]").waitFor();
    assert.equal(await page.locator("input,select").count(), 3);
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("input,select,form button")].every(
            (e) =>
              e.offsetHeight >= 52 &&
              parseFloat(getComputedStyle(e).fontSize) >= 18,
          ),
      ),
    );
    await submit(page);
    await see("2001");
    await page.reload();
    await see("2001");
    assert.equal(await page.getByText(/Clear this browser/).count(), 0);
    const deniedClear = await page.request.post("http://127.0.0.1:55441/api", {
      data: { op: "clearPractice" },
    });
    assert.equal(deniedClear.status(), 400);
    const other = await browser.newPage({
      viewport: { width: 320, height: 720 },
    });
    await other.goto("http://127.0.0.1:55441/register");
    await submit(other);
    await other.getByText("2002", { exact: true }).waitFor();
    await other.close();
    const cookies = await page.context().cookies();
    const saved = cookies.find((c) => c.name.startsWith("skcet26-"));
    assert.ok(saved?.httpOnly && saved.sameSite === "Lax");
    assert.ok(
      Math.abs(saved.expires - Date.parse("2026-12-27T00:00:00+05:30") / 1000) <
        5,
    );
    assert.ok(
      !(await page.evaluate(() => document.cookie.includes("skcet26-"))),
    );
    const profile = await import("node:fs/promises").then((fs) =>
      fs.mkdtemp(".testdb-chrome-"),
    );
    const reopen = () =>
      chromium.launchPersistentContext(profile, {
        channel: "chrome",
        headless: true,
      });
    let context = await reopen();
    try {
      const guest = await context.newPage();
      await guest.goto("http://127.0.0.1:55441/register");
      await submit(guest);
      await guest.getByText("2003", { exact: true }).waitFor();
      await context.close();
      context = await reopen();
      const returned = await context.newPage();
      await returned.goto("http://127.0.0.1:55441/register");
      await returned.getByText("2003", { exact: true }).waitFor();
      assert.equal(await returned.locator("form").count(), 0);
      console.log("Persistent cookie and QR after Chrome relaunch passed");
    } finally {
      await context.close();
      await import("node:fs/promises").then((fs) =>
        fs.rm(profile, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 300,
        }),
      );
    }
    const retry = {
      op: "register",
      name: "Test Guest",
      dept: "CSE",
      batch: 2020,
    };
    const request = async (data) =>
      page.request.post("http://127.0.0.1:55441/api", { data });
    assert.equal((await (await request(retry)).json()).n, 2001);
    assert.equal((await request({ op: "list" })).status(), 401);
    await page.setViewportSize({ width: 1600, height: 900 });
    await visit("admin");
    await page.locator("[type=email]").fill("25ad001@skcet.ac.in");
    await page.locator("[type=password]").fill("test-password");
    await click("Login");
    await see("2003 alumni registered");
    await see("Eligible participants 2000");
    const arrival = await browser.newPage();
    await arrival.goto("http://127.0.0.1:55441/register");
    await submit(arrival);
    await page.getByText("2004 alumni registered").waitFor({ timeout: 18000 });
    await see("Last lucky number 2004");
    await see("Eligible participants 2001");
    assert.equal(await page.locator("time").count(), 50);
    await click("Next");
    await page.getByText("Page 2 of 41").waitFor();
    assert.equal(
      await page.locator("tbody tr").first().locator("td").first().innerText(),
      "1954",
    );
    await click("Previous");
    console.log(
      "Dashboard automatically updated count, last number, registration time and eligibility",
    );
    await arrival.close();
    await page.locator("[type=search]").fill("Test Guest");
    await see("4 results");
    assert.equal(await page.getByText("Possible duplicate").count(), 4);
    await page.locator(".filters select").first().selectOption("IT");
    await see("0 results");
    await visit("admin/qr");
    await page.locator(".qr svg").waitFor();
    await visit("admin");
    await click("Close registration");
    await see("Open registration");
    const closed = await browser.newContext();
    await closed.request.post("http://127.0.0.1:55441/api", {
      data: { op: "ticket" },
    });
    assert.equal(
      (
        await closed.request.post("http://127.0.0.1:55441/api", { data: retry })
      ).status(),
      409,
    );
    await closed.close();
    assert.equal((await (await request(retry)).json()).n, 2001);
    await click("Open registration");
    await see("Close registration");
    page.on("dialog", (d) => d.accept());
    await click("Start Lucky Draw");
    await click("Start round 1");
    await see("Start round 2");
    await page.reload();
    await see("Start round 2");
    for (let i = 2; i <= 6; i++) {
      await click("Start round " + i);
      await see("Start round " + (i + 1));
    }
    await click("Start round 7");
    await see("WINNER");
    await visit("draw-history");
    await click("Verify independently");
    await see("✓ All rounds verified");
    console.log("Browser workflow passed");
    await visit("admin");
    await click("Open registration");
    await see("Close registration");
    assert.equal(
      (await page.request.get("http://127.0.0.1:55441/api/health")).status(),
      200,
    );
    await page.locator("summary").click();
    await page.locator("details input").fill("Reception Test");
    await page.locator("details select").first().selectOption("IT");
    await page.locator("details select").last().selectOption("2016");
    await click("Register at reception");
    await page.getByText("Reception Test · 2005").waitFor();
    await page.locator("[type=search]").fill("2005");
    await see("1 results");
    const exportReady = page.waitForEvent("download");
    await click("Download attendance");
    const csv = await exportReady;
    assert.ok(
      (await import("node:fs"))
        .readFileSync(await csv.path(), "utf8")
        .includes("Reception Test"),
    );
    for (const op of [
      "list",
      "freeze",
      "advance",
      "open",
      "close",
      "host",
      "assist",
    ]) {
      const res = await page.request.post("http://127.0.0.1:55441/api", {
        headers: { Authorization: "Bearer nonadmin" },
        data: {
          op,
          requestId: crypto.randomUUID(),
          name: "No Access",
          dept: "IT",
          batch: 2016,
        },
      });
      assert.equal(res.status(), 403);
    }
    await (await import("./quality.mjs")).quality(browser);
    assert.equal(
      (await q("select count(*)::int v from meet.alumni")).valueOf(),
      2010,
    );
    console.log(
      "Network tests passed with exactly five additional registrations",
    );
  } finally {
    await browser?.close();
    stop();
  }
}
