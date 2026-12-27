// A new version arrives while WiseMoney is open: what happens to the page. Serves dist/ itself, because
// the test needs to publish a second version in the middle of a session.
import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const outputDir = process.env.WISEMONEY_SMOKE_OUTPUT ?? "/tmp/wisemoney-playwright";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
await mkdir(outputDir, { recursive: true });

let version = 1;
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  let path = join(DIST, normalize(pathname));
  if (pathname === "/sw.js") {
    response.writeHead(200, { "content-type": TYPES[".js"], "cache-control": "no-cache" });
    response.end(`${await readFile(path, "utf8")}\n// version ${version}`);
    return;
  }
  const found = await stat(path).then((entry) => entry.isFile(), () => false);
  if (!found) path = join(DIST, "index.html");
  response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
  createReadStream(path).pipe(response);
});
await new Promise((resolve) => server.listen(0, "localhost", resolve));
const baseURL = `http://localhost:${server.address().port}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });

const openControlled = async (context) => {
  const page = await context.newPage();
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.waitForFunction(() => navigator.serviceWorker.controller != null);
  await page.reload({ waitUntil: "networkidle" });
  return page;
};
/** Marks the page, so a reload can be told from a page that stayed. */
const mark = (page) => page.evaluate(() => { window.__samePage = true; });
const reloaded = (page) => page.waitForFunction(() => window.__samePage !== true && document.readyState === "complete", null, { timeout: 30_000 });
const checkNow = (page) => page.evaluate(() => window.dispatchEvent(new Event("focus")));
const waitingVersion = (page) => page.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.waiting != null, null, { timeout: 30_000 });
const noVersionWaits = (page) => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting == null);

try {
  const context = await browser.newContext({ locale: "en-US" });

  // 1. Nothing touched, space closed: the new version installs itself.
  let page = await openControlled(context);
  await mark(page);
  version = 2;
  await checkNow(page);
  await reloaded(page);
  await page.getByRole("button", { name: "Start", exact: true }).last().waitFor();
  assert.equal(await noVersionWaits(page), true, "the version is still waiting after the automatic install");

  // 2. Someone is creating a space: nothing moves under them, and nothing covers the screen.
  await page.getByRole("button", { name: "Start", exact: true }).last().click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Write my own", exact: true }).click();
  const phrase = page.getByRole("textbox", { name: "Private passphrase", exact: true });
  await phrase.fill("river candle mango drum");
  await mark(page);
  version = 3;
  await checkNow(page);
  await waitingVersion(page);
  await page.waitForTimeout(1_500);
  assert.equal(await phrase.inputValue(), "river candle mango drum", "an update dropped the passphrase being typed");
  assert.equal(await page.getByText("A new version is ready", { exact: true }).count(), 0, "the update is offered over the passphrase");

  // 3. Once the space is open, the version is offered, and installs on one tap.
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await phrase.fill("river candle mango drum");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("heading", { name: "Your recovery key", exact: true }).waitFor({ timeout: 90_000 });
  assert.equal(await page.evaluate(() => window.__samePage), true, "the page reloaded during the setup");
  await page.getByRole("button", { name: "Later", exact: true }).click();
  await page.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 90_000 });
  await page.getByText("A new version is ready", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outputDir}/update-offer.png` });
  await page.getByRole("button", { name: "Update", exact: true }).click();
  await reloaded(page);
  await page.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  assert.equal(await noVersionWaits(page), true, "the version is still waiting after Update");

  // 4. Back in the space, a version that arrives mid-session is offered there and then.
  const open = async (landing) => {
    await page.getByRole("textbox", { name: "Private passphrase", exact: true }).fill("river candle mango drum");
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await landing.waitFor({ timeout: 90_000 });
  };
  await open(page.getByRole("heading", { name: "To get started", exact: true }));
  await mark(page);
  version = 4;
  await checkNow(page);
  await page.getByText("A new version is ready", { exact: true }).waitFor({ timeout: 30_000 });
  assert.equal(await page.evaluate(() => window.__samePage), true, "a version installed itself in an open space");

  // 5. Put off, it leaves the header free and does not come back, then installs when the space is locked.
  for (const name of ["Update", "Later"]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox();
    // Rounded: the entrance animation leaves 43.999996 px behind.
    assert.ok(Math.round(box.height) >= 44 && Math.round(box.width) >= 44, `${name} is smaller than 44 px: ${JSON.stringify(box)}`);
  }
  await page.getByRole("button", { name: "Later", exact: true }).click();
  await page.getByText("A new version is ready", { exact: true }).waitFor({ state: "detached" });
  await page.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(1_000);
  assert.equal(await page.getByText("A new version is ready", { exact: true }).count(), 0, "a version put off is offered again");
  await page.getByText("Security and session", { exact: true }).click();
  await page.getByRole("button", { name: /^Lock/ }).first().click();
  await reloaded(page);
  await page.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  assert.equal(await noVersionWaits(page), true, "the version put off did not install on lock");

  // 6. Put off here, then installed by a second window: the old files are gone, so it is offered again.
  await open(page.getByText("Security and session", { exact: true }).first());
  await mark(page);
  version = 5;
  await checkNow(page);
  await page.getByRole("button", { name: "Later", exact: true }).click({ timeout: 30_000 });
  await page.getByText("A new version is ready", { exact: true }).waitFor({ state: "detached" });
  const second = await context.newPage();
  await second.goto(baseURL);
  await page.getByText("A new version is ready", { exact: true }).waitFor({ timeout: 30_000 });
  assert.equal(await page.evaluate(() => window.__samePage), true, "a second window reloaded an open space");

  console.log(`Update smoke test passed. Screenshots: ${outputDir}`);
} finally {
  await browser.close();
  server.close();
}
