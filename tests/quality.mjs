import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const url = "http://127.0.0.1:55441/register";
export async function quality(browser) {
  const result = [];
  for (const [name, width, latency, kbps] of [
    ["cold", 390, 0, 0],
    ["slow3g", 320, 400, 400],
    ["slow4g", 430, 150, 1600],
    ["latency", 375, 850, 5000],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    let lookups = 0;
    p.on("request", (req) => {
      if (req.url().endsWith("/api") && req.postDataJSON()?.op === "ticket")
        lookups++;
    });
    p.on("pageerror", (e) => errors.push(e.message));
    const net = await p.context().newCDPSession(p);
    await net.send("Network.enable");
    await net.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (kbps)
      await net.send("Network.emulateNetworkConditions", {
        offline: false,
        latency,
        downloadThroughput: kbps * 125,
        uploadThroughput: kbps * 60,
      });
    let bytes = 0,
      requests = 0;
    net.on("Network.loadingFinished", (ev) => {
      bytes += ev.encodedDataLength;
      requests++;
    });
    const begin = Date.now();
    const initial = await p.goto(url, {
      waitUntil: "networkidle",
      timeout: 90000,
    });
    assert.match(await initial.text(), /<form/);
    assert.equal(lookups, 0);
    await p.locator("form button").waitFor({ timeout: 45000 });
    const readyMs = Date.now() - begin;
    await p.evaluate(() => document.fonts.ready.then(() => true));
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    result.push({ name, width, latency, kbps, bytes, requests, readyMs });
    console.log(result.at(-1));
    await p.locator("[name=name]").fill("Network Test");
    await p.locator("[name=dept]").selectOption("IT");
    await p.locator("[name=batch]").selectOption("2005");
    if (name === "cold") {
      await p.context().setOffline(true);
      await p.locator("form button").click();
      await p.locator("form [role=alert]").waitFor({ timeout: 45000 });
      assert.equal(await p.locator(".success").count(), 0);
      await p.context().setOffline(false);
      await p.reload();
      assert.equal(await p.locator("[name=name]").inputValue(), "Network Test");
      let dropped = false;
      await p.route("**/api", async (route) => {
        if (!dropped && route.request().postDataJSON().op === "register") {
          const accepted = await route.fetch();
          assert.equal(accepted.status(), 200);
          dropped = true;
          await route.abort("failed");
        } else await route.continue();
      });
    }
    await p.locator("form button").click();
    await p.locator(".success").waitFor({ timeout: 45000 });
    if (name === "cold") {
      const number = await p.locator(".lucky strong").innerText();
      await p.unroute("**/api");
      for (const stall of [false, true]) {
        await p.route("**/api", (route) =>
          stall ? undefined : route.fulfill({ status: 503 }),
        );
        await p.reload();
        await p
          .getByRole("button", { name: "Retry" })
          .waitFor({ timeout: 11000 });
        assert.equal(await p.locator("form").count(), 0);
        await p.unroute("**/api");
        await p.getByRole("button", { name: "Retry" }).click();
        assert.equal(await p.locator(".lucky strong").innerText(), number);
      }
      console.log("Ticket server failure, timeout and safe retry passed");
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
  const edge = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await edge.newPage();
    await page.goto(url);
    await page.locator("[name=name]").fill("Edge Guest");
    await page.locator("[name=dept]").selectOption("CSE");
    await page.locator("[name=batch]").selectOption("2018");
    await page.locator("form button").click();
    await page.locator(".success").waitFor();
    await page.reload();
    await page.locator(".success").waitFor();
    console.log("Edge passed");
  } finally {
    await edge.close();
  }
  writeFileSync("browser-results.json", JSON.stringify(result, null, 2));
}
