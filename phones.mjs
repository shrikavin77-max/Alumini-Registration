import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { homedir } from "node:os";
import { QRCodeSVG } from "qrcode.react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
const dir = join(homedir(), "AppData", "Local", "SKCET-Alumni-2026");
const status = await fetch("http://127.0.0.1:55460/rest/v1/event_status");
if (!status.ok || !(await fetch("http://[::1]:3000/api/health")).ok)
  throw Error("Start the alumni app first");
const js = (
  await build({
    stdin: {
      contents:
        'import {createRoot} from "react-dom/client";import Registration from "./app/registration";const root=document.getElementById("root");createRoot(root).render(<Registration hasToken={root.hasAttribute("data-ticket")} ended={root.hasAttribute("data-ended")}/>);',
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    bundle: true,
    jsx: "automatic",
    minify: true,
    write: false,
  })
).outputFiles[0].contents;
const assets = new Map([
  [
    "/register",
    [
      "text/html",
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SKCET Alumni Meet 2026</title><link rel="stylesheet" href="/phone.css"><div id="root"></div><script src="/phone.js"></script></html>',
    ],
  ],
  ["/phone.js", ["text/javascript", js]],
  [
    "/phone.css",
    [
      "text/css",
      "*{box-sizing:border-box} img{display:block}input,select,button{font:inherit}" +
        readFileSync("app/style.css", "utf8").replace(
          '@import "tailwindcss";',
          "",
        ),
    ],
  ],
  ["/skcet.png", ["image/png", readFileSync("public/skcet.png")]],
]);
let origin = "";
const server = createServer(async (req, res) => {
  const fail = (code) => res.writeHead(code).end();
  res.setHeader("Cache-Control", "private,no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  try {
    const path = req.url.split("?")[0];
    const token = req.headers.cookie?.match(
      /(?:^|; *)__Host-skcet26=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (req.method === "GET" && assets.has(path)) {
      const [type, data] = assets.get(path);
      const marker =
        Date.now() >= Date.parse("2026-12-27T00:00:00+05:30")
          ? "data-ended"
          : token
            ? "data-ticket"
            : "";
      return res
        .writeHead(200, { "Content-Type": type + "; charset=utf-8" })
        .end(
          path === "/register"
            ? data.replace('id="root"', 'id="root" ' + marker)
            : data,
        );
    }
    if (
      !origin ||
      req.method !== "POST" ||
      path !== "/api" ||
      req.headers.origin !== origin ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return fail(403);
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 4096) return fail(413);
    }
    const { op, name, dept, batch } = JSON.parse(raw);
    if (!["ticket", "register"].includes(op)) return fail(403);
    const reply = await fetch("http://[::1]:3000/api", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
        Cookie: token ? "skcet26-55460=" + token : "",
      },
      body: JSON.stringify({ op, name, dept, batch }),
      signal: AbortSignal.timeout(11000),
    });
    const cookie = reply.headers.get("set-cookie");
    if (cookie?.startsWith("skcet26-55460="))
      res.setHeader(
        "Set-Cookie",
        cookie.replace("skcet26-55460=", "__Host-skcet26=") + "; Secure",
      );
    const data = await reply.json();
    res
      .writeHead(reply.status, { "Content-Type": "application/json" })
      .end(JSON.stringify(data));
  } catch {
    return fail(503);
  }
});
server.listen(55461, "127.0.0.1", () => {
  if (process.argv.includes("--local-test")) {
    origin = "http://127.0.0.1:55461";
    import("playwright-core").then(async ({ chromium }) => {
      const browser = await chromium.launch({ channel: "msedge" });
      try {
        const page = await browser.newPage({
          viewport: { width: 375, height: 760 },
        });
        await page.goto(origin + "/register");
        await page.locator("select").first().waitFor({ timeout: 8000 });
        if ((await page.request.get(origin + "/admin")).status() !== 403)
          throw Error("admin exposed");
        console.log("Mobile form loaded, admin blocked");
      } finally {
        await browser.close();
        server.close();
      }
    });
    return;
  }
  const child = spawn(
    join(dir, "cloudflared.exe"),
    ["tunnel", "--protocol", "http2", "--url", "http://127.0.0.1:55461"],
    { windowsHide: true },
  );
  child.on("exit", () => process.exit(1));
  child.stderr.on("data", (buf) => {
    const line = buf.toString();
    console.log(line);
    const url = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (!url || origin) return;
    origin = url[0];
    const value = origin + "/register";
    const qr = renderToStaticMarkup(
      createElement(QRCodeSVG, { value, level: "Q", size: 440, marginSize: 4 }),
    );
    writeFileSync(
      "PHONE_QR.html",
      '<!doctype html><meta charset=utf-8><title>Registration QR</title><body style="text-align:center;font:22px Arial;color:#17214d"><h1>SKCET Alumni Meet 2026</h1>26 December 2026<h2>Scan to register</h2>' +
        qr +
        "<p>" +
        value +
        "</p>",
    );
    writeFileSync(join(dir, "phone-url.txt"), origin);
  });
});
