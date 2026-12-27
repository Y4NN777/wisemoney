import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const baseURL = process.env.WISEMONEY_SMOKE_URL ?? "http://localhost:4173";
const outputDir = process.env.WISEMONEY_SMOKE_OUTPUT ?? "/tmp/wisemoney-playwright";
await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const context = await browser.newContext({ serviceWorkers: "allow" });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      ctap2Version: "ctap2_1",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      hasPrf: true,
      hasHmacSecret: true,
      automaticPresenceSimulation: true,
      isUserVerified: true,
    },
  });
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("WiseMoney");
      request.onsuccess = () => resolve(undefined);
      request.onerror = () => reject(request.error);
    });
    localStorage.clear();
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Start", exact: true }).last().click();
  const passphrase = "WiseMoney-WebAuthn-Smoke-2026";
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Write my own", exact: true }).click();
  // A phrase of one's own: too short is refused, a different second entry is refused.
  const ownPhrase = page.getByRole("textbox", { name: "Private passphrase", exact: true });
  await ownPhrase.fill("one two");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Too easy to guess" }).waitFor();
  await ownPhrase.fill(passphrase);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("heading", { name: "Write it once more", exact: true }).waitFor();
  assert.equal(await ownPhrase.inputValue(), "", "the second entry starts filled");
  await ownPhrase.fill("something else entirely here");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "not the same phrase" }).waitFor();
  await ownPhrase.fill(passphrase);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("heading", { name: "Currency and accounts", exact: true }).waitFor({ timeout: 90_000 });

  // Device unlock is enabled after setup, from Settings > Security, by confirming the passphrase once.
  await page.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByText("Security and session", { exact: true }).click();
  await page.getByRole("button", { name: "Turn on device unlock", exact: true }).click();
  // The space a phone keyboard adds after a word is forgiven here as on the unlock screen.
  await page.getByLabel("Private passphrase", { exact: true }).fill(`${passphrase} `);
  await page.getByRole("button", { name: "Turn on", exact: true }).click();
  await page.getByRole("button", { name: "Turn off device unlock", exact: true }).waitFor({ timeout: 30_000 });

  const keyMeta = await page.evaluate(async () => await new Promise((resolve, reject) => {
    const request = indexedDB.open("WiseMoney");
    request.onsuccess = () => {
      const db = request.result;
      const get = db.transaction("keyMeta", "readonly").objectStore("keyMeta").get("primary");
      get.onsuccess = () => {
        resolve({
          hasHandle: get.result?.webAuthnHandle?.byteLength > 0,
          hasWrappedKey: get.result?.wrappedKey?.byteLength > 0,
          hasWrappedIv: get.result?.wrappedIv?.byteLength > 0,
        });
        db.close();
      };
      get.onerror = () => reject(get.error);
    };
    request.onerror = () => reject(request.error);
  }));
  const virtualCredentials = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  const setupBody = await page.locator("body").innerText();
  assert.deepEqual(
    keyMeta,
    { hasHandle: true, hasWrappedKey: true, hasWrappedIv: true },
    `WebAuthn metadata was not stored. Virtual credentials: ${virtualCredentials.credentials.length}. Body:\n${setupBody}`,
  );

  // Start from the root: the vault was enabled from /settings, and a plain reload would reopen there.
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.setViewportSize({ width: 390, height: 844 });
  // A device that holds a space opens straight on unlock, without the overview.
  await page.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  await page.getByRole("button", { name: /^FR, / }).click();
  await page.getByRole("heading", { name: "Ouvrir WiseMoney", exact: true }).waitFor();
  await page.getByText("Utilisez le déverrouillage de cet appareil.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Utiliser ma phrase privée", exact: true }).waitFor();
  await page.screenshot({ path: `${outputDir}/device-unlock-mobile-fr.png`, fullPage: true });
  await page.getByRole("button", { name: /^EN, / }).click();
  await page.getByText("Use this device’s screen lock.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
    "device unlock page has horizontal overflow");
  await page.screenshot({ path: `${outputDir}/device-unlock-mobile.png`, fullPage: true });
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
  await page.getByLabel("Private passphrase", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Back to overview", exact: true }).click();
  await page.getByRole("button", { name: "Open my space", exact: true }).click();
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("heading", { name: "Currency and accounts", exact: true }).waitFor({ timeout: 30_000 });

  // Forgotten passphrase: keeping changes nothing; erasing empties the device and starts over.
  await page.reload({ waitUntil: "networkidle" });
  // A double click never erases, wherever the second click lands (its place depends on the text's length).
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
  await page.getByRole("button", { name: "Forgot your passphrase?", exact: true }).click();
  await page.getByRole("button", { name: "Erase and start over", exact: true }).click();
  // The worst case on purpose: the second click right on the erase button.
  await page.getByRole("button", { name: "Erase everything", exact: true }).click();
  await page.waitForTimeout(800);
  await page.getByRole("heading", { name: "Erase everything on this device?", exact: true }).waitFor({ timeout: 2_000 });
  await page.getByRole("button", { name: "Keep my data", exact: true }).click();
  await page.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  const otherTab = await context.newPage();
  await otherTab.goto(baseURL, { waitUntil: "networkidle" });
  await otherTab.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
  await page.getByRole("button", { name: "Forgot your passphrase?", exact: true }).click();
  await page.getByRole("button", { name: "Erase and start over", exact: true }).click();
  await page.getByRole("heading", { name: "Erase everything on this device?", exact: true }).waitFor();
  await page.screenshot({ path: `${outputDir}/erase-mobile.png`, fullPage: true });
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Erase everything", exact: true }).click();
  await page.getByRole("button", { name: "Start", exact: true }).waitFor();
  await otherTab.getByRole("button", { name: "Start", exact: true }).waitFor();
  const left = await page.evaluate(async () => await new Promise((resolve, reject) => {
    const request = indexedDB.open("WiseMoney");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const names = [...database.objectStoreNames];
      const transaction = database.transaction(names, "readonly");
      let total = 0;
      for (const name of names) transaction.objectStore(name).count().onsuccess = (event) => { total += event.target.result; };
      transaction.oncomplete = () => { database.close(); resolve(total); };
    };
  }));
  assert.equal(left, 0, "erasing the space left records behind");
  await otherTab.close();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("heading", { name: "Your currency", exact: true }).waitFor();

  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  await context.close();
  console.log("WebAuthn PRF smoke test passed.");
} finally {
  await browser.close();
}
