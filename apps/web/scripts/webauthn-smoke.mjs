import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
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
  // The hare acts the step out once, for less than five seconds, then only breathes (WCAG 2.2.2); a choice replays it.
  const acting = async () => await page.locator(".hare").evaluate((element) => element.getAnimations({ subtree: true }).length);
  await page.locator(".hare svg").first().waitFor();
  await page.waitForTimeout(5_000);
  assert.equal(await acting(), 0, "a setup scene is still playing after five seconds");
  await page.getByRole("button", { name: /^EUR/ }).click();
  assert.ok(await acting() > 0, "choosing a currency does not play the scene again");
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
  // The recovery key: downloaded as a file, then device unlock is offered and left for later.
  await page.getByRole("heading", { name: "Your recovery key", exact: true }).waitFor({ timeout: 90_000 });
  const recoveryKey = await page.getByLabel("Your recovery key", { exact: true }).innerText();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download the key", exact: true }).click()]);
  const recoveryFile = `${outputDir}/${download.suggestedFilename()}`;
  await download.saveAs(recoveryFile);
  assert.ok((await readFile(recoveryFile, "utf8")).includes(recoveryKey), "the downloaded file does not hold the recovery key");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("heading", { name: "Open with this device?", exact: true }).waitFor();
  await page.screenshot({ path: `${outputDir}/setup-device.png` });
  await page.getByRole("button", { name: "Later", exact: true }).click();
  await page.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 90_000 });
  // Something written before any change of passphrase: it must still be readable after each one.
  await page.getByRole("button", { name: /Add your accounts/ }).click();
  await page.getByRole("button", { name: "Bank", exact: true }).click();
  await page.getByLabel("Amount, Bank", { exact: true }).fill("4321");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dataIsReadable = async () => {
    await page.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 60_000 });
    await page.getByText("Accounts added", { exact: true }).waitFor({ timeout: 30_000 });
  };
  await dataIsReadable();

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
  await page.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 30_000 });

  // Forgotten passphrase, first way back: this device, then a new phrase. The data does not move.
  const toForgot = async () => {
    await page.goto(baseURL, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
    await page.getByRole("button", { name: "Forgot your passphrase?", exact: true }).click();
  };
  const writeNewPhrase = async (phrase) => {
    await page.getByRole("button", { name: "Write my own", exact: true }).click();
    await ownPhrase.fill(phrase);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("heading", { name: "Write it once more", exact: true }).waitFor();
    await ownPhrase.fill(phrase);
    await page.getByRole("button", { name: "Open", exact: true }).click();
  };
  const secondPhrase = "second river lantern orange";
  await dataIsReadable();
  await toForgot();
  await page.getByRole("button", { name: "I have my recovery key", exact: true }).waitFor();
  await page.screenshot({ path: `${outputDir}/forgot-ways-mobile.png` });
  await page.getByRole("button", { name: "Use this device", exact: true }).click();
  await writeNewPhrase(secondPhrase);
  await dataIsReadable();

  // Turning device unlock off and on again after the change must still wrap the key that reads the data.
  await page.goto(`${baseURL}/settings?panel=security`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("button", { name: "Turn off device unlock", exact: true }).click();
  await page.getByRole("button", { name: "Turn on device unlock", exact: true }).click();
  await page.getByLabel("Private passphrase", { exact: true }).fill(secondPhrase);
  await page.getByRole("button", { name: "Turn on", exact: true }).click();
  await page.getByRole("button", { name: "Turn off device unlock", exact: true }).waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Replace the key", exact: true }).waitFor();
  await page.screenshot({ path: `${outputDir}/settings-security.png`, fullPage: true });
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await dataIsReadable();

  // Second way back: the recovery key, refused when wrong, read from its file.
  const thirdPhrase = "third window market candle";
  const passingPhrase = "passing garden silver bridge";
  // Pasted where the phrase goes, the key is recognised and leads straight to a new phrase.
  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
  await page.getByLabel("Private passphrase", { exact: true }).fill(recoveryKey);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByText("This is your recovery key. Choose a new passphrase.", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Write my own", exact: true }).waitFor();
  await toForgot();
  await page.getByRole("button", { name: "I have my recovery key", exact: true }).click();
  await page.getByLabel("Paste or type the key", { exact: true }).fill(recoveryKey.replace(/^./, (first) => (first === "2" ? "3" : "2")));
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "not the key of this space" }).waitFor();
  await page.screenshot({ path: `${outputDir}/forgot-key-mobile.png` });
  await page.getByLabel("Or open its file", { exact: true }).setInputFiles(recoveryFile);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await writeNewPhrase(passingPhrase);
  await dataIsReadable();
  // The phrase changes but opening fails (an unreadable session record): the screen says it has changed.
  const setSession = async (record) => await page.evaluate(async (value) => await new Promise((resolve, reject) => {
    const request = indexedDB.open("WiseMoney");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction("authSession", "readwrite");
      if (value) transaction.objectStore("authSession").put({ id: "primary", ciphertext: new Uint8Array(32), iv: new Uint8Array(12) });
      else transaction.objectStore("authSession").clear();
      transaction.oncomplete = () => { request.result.close(); resolve(undefined); };
      transaction.onerror = () => reject(transaction.error);
    };
  }), record);
  await toForgot();
  await setSession(true);
  await page.getByRole("button", { name: "I have my recovery key", exact: true }).click();
  await page.getByLabel("Paste or type the key", { exact: true }).fill(recoveryKey);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await writeNewPhrase(thirdPhrase);
  await page.getByText("New passphrase saved. Open with it.", { exact: true }).waitFor({ timeout: 30_000 });
  await page.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor();
  await setSession(false);

  await page.goto(baseURL, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Use my private passphrase", exact: true }).click();
  await page.getByLabel("Private passphrase", { exact: true }).fill(secondPhrase);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Incorrect passphrase" }).waitFor({ timeout: 30_000 });
  await page.getByLabel("Private passphrase", { exact: true }).fill(thirdPhrase);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await dataIsReadable();

  // Last resort: keeping changes nothing; erasing empties the device and starts over.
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
  await page.evaluate(async () => await new Promise((resolve, reject) => {
    const request = indexedDB.open("WiseMoneyReminderQueue");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction("reminders", "readwrite");
      transaction.objectStore("reminders").put({ id: "debt-smoke", kind: "financial", label: "Loan from Moussa", triggerAt: Date.now() + 1e8, expiresAt: Date.now() + 2e8, locale: "en", href: "/", claimUntil: null });
      transaction.oncomplete = () => { request.result.close(); resolve(undefined); };
      transaction.onerror = () => reject(transaction.error);
    };
  }));
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Erase everything", exact: true }).click();
  await page.getByRole("button", { name: "Start", exact: true }).waitFor();
  await otherTab.getByRole("button", { name: "Start", exact: true }).waitFor();
  const recordsIn = async (name) => await page.evaluate(async (databaseName) => await new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const names = [...database.objectStoreNames];
      const transaction = database.transaction(names, "readonly");
      let total = 0;
      for (const name of names) transaction.objectStore(name).count().onsuccess = (event) => { total += event.target.result; };
      transaction.oncomplete = () => { database.close(); resolve(total); };
    };
  }), name);
  assert.equal(await recordsIn("WiseMoney"), 0, "erasing the space left records behind");
  // Reminders carry names in clear, in a database of their own.
  assert.equal(await recordsIn("WiseMoneyReminderQueue"), 0, "erasing the space left reminders behind");
  await otherTab.close();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("heading", { name: "Your currency", exact: true }).waitFor();
  // The same device can be chosen during setup; the recovery key left for later does not exist.
  // A second tab that was also setting up is sent to the space that exists instead of replacing it.
  const lateTab = await context.newPage();
  await lateTab.goto(baseURL, { waitUntil: "networkidle" });
  await lateTab.getByRole("button", { name: "Start", exact: true }).click();
  await lateTab.getByRole("button", { name: "Continue", exact: true }).click();
  await page.bringToFront();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await writeNewPhrase(passphrase);
  await page.getByRole("heading", { name: "Your recovery key", exact: true }).waitFor({ timeout: 90_000 });
  await lateTab.bringToFront();
  const lateField = lateTab.getByRole("textbox", { name: "Private passphrase", exact: true });
  await lateTab.getByRole("button", { name: "Write my own", exact: true }).click();
  await lateField.fill(secondPhrase);
  await lateTab.getByRole("button", { name: "Continue", exact: true }).click();
  await lateTab.getByRole("heading", { name: "Write it once more", exact: true }).waitFor();
  await lateField.fill(secondPhrase);
  await lateTab.getByRole("button", { name: "Open", exact: true }).click();
  await lateTab.getByRole("heading", { name: "Open WiseMoney", exact: true }).waitFor({ timeout: 60_000 });
  await lateTab.close();
  await page.bringToFront();
  await page.getByRole("button", { name: "Later", exact: true }).click();
  await page.getByRole("button", { name: "Use this device", exact: true }).click();
  await page.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 90_000 });
  // The guide to its end: accounts, a first movement, a first budget, then it goes away for good.
  await page.getByRole("button", { name: /Add your accounts/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: /Record an expense/ }).click();
  await page.getByRole("dialog").getByLabel("Quick entry", { exact: true }).fill("bread 250");
  await page.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await page.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: /Set a budget/ }).click();
  await page.getByRole("dialog").getByRole("combobox").filter({ hasText: "Food & Dining" }).waitFor();
  await page.getByLabel("Limit per month", { exact: true }).fill("20000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("heading", { name: "All set", exact: true }).waitFor({ timeout: 30_000 });
  await page.screenshot({ path: `${outputDir}/guide-finished.png`, fullPage: true });
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("heading", { name: "All set", exact: true }).waitFor({ state: "detached" });
  assert.equal(await page.getByRole("heading", { name: "To get started", exact: true }).count(), 0, "the finished guide came back");
  await toForgot();
  await page.getByRole("button", { name: "Use this device", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "I have my recovery key", exact: true }).count(), 0, "a recovery key that was never kept is offered");

  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  await context.close();
  console.log("WebAuthn PRF smoke test passed.");
} finally {
  await browser.close();
}
