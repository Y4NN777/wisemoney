import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const baseURL = process.env.WISEMONEY_SMOKE_URL ?? "http://127.0.0.1:4173";
const outputDir = process.env.WISEMONEY_SMOKE_OUTPUT ?? "/tmp/wisemoney-playwright";
const smokeDate = new Date();
const smokeMonthName = smokeDate.toLocaleDateString("en", { month: "long" });
await mkdir(outputDir, { recursive: true });

/** The shell clips what sticks out, so the page width alone does not show a row cut on the right. */
async function assertNothingCut(page, name) {
  const before = page.viewportSize();
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 720 });
    const cut = await page.evaluate(() => [...document.querySelectorAll("main main :is(p, span, a, button, h1, h2, dt, dd)")]
      .filter((element) => element.closest("[aria-hidden]") == null && element.getBoundingClientRect().right > window.innerWidth)
      .map((element) => (element.textContent ?? "").trim().slice(0, 40)));
    assert.deepEqual(cut, [], `${width}px: rows of ${name} are cut on the right`);
  }
  if (before != null) await page.setViewportSize(before);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox"],
});

try {
  const migrationContext = await browser.newContext();
  const migrationPage = await migrationContext.newPage();
  await migrationPage.goto(`${baseURL}/logo.svg`);
  await migrationPage.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase("WiseMoney");
      request.onsuccess = () => resolve(undefined);
      request.onerror = () => reject(request.error);
    });
    await new Promise((resolve, reject) => {
      const request = indexedDB.open("WiseMoney", 4);
      request.onupgradeneeded = () => {
        const database = request.result;
        for (const name of [
          "financialEvents", "accounts", "transactions", "categories", "budgets",
          "goals", "goalContributions", "recurringItems", "financialStateSnapshot",
          "fxRates", "keyMeta", "byoProviderKeys", "authSession",
        ]) {
          database.createObjectStore(name, { keyPath: "id" });
        }
        request.transaction.objectStore("financialEvents").put({ id: "migration-marker" });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve(undefined);
      };
      request.onerror = () => reject(request.error);
    });
  });
  await migrationPage.goto(baseURL, { waitUntil: "networkidle" });
  const migratedDatabase = await migrationPage.evaluate(async () => {
    return await new Promise((resolve, reject) => {
      const request = indexedDB.open("WiseMoney");
      request.onsuccess = () => {
        const database = request.result;
        const stores = [...database.objectStoreNames];
        const transaction = database.transaction("financialEvents", "readonly");
        const markerRequest = transaction.objectStore("financialEvents").get("migration-marker");
        markerRequest.onsuccess = () => {
          resolve({ version: database.version, stores, marker: markerRequest.result?.id ?? null });
          database.close();
        };
        markerRequest.onerror = () => reject(markerRequest.error);
      };
      request.onerror = () => reject(request.error);
    });
  });
  // Dexie stores schema version N as native IndexedDB version N * 10.
  assert.equal(migratedDatabase.version, 70);
  assert.equal(migratedDatabase.marker, "migration-marker");
  assert.ok(migratedDatabase.stores.includes("appSettings"), "appSettings missing after v6 migration");
  assert.ok(migratedDatabase.stores.includes("learnConversations"), "learnConversations missing after v7 migration");
  for (const removedStore of [
    "accounts", "transactions", "categories", "budgets", "goals",
    "goalContributions", "recurringItems",
  ]) {
    assert.ok(!migratedDatabase.stores.includes(removedStore), `${removedStore} survived v5 migration`);
  }
  await migrationContext.close();

  const reducedMotionContext = await browser.newContext({ reducedMotion: "reduce" });
  const reducedMotionPage = await reducedMotionContext.newPage();
  // The hare's demonstration plays on its own; with reduced motion it is one still picture.
  await reducedMotionPage.goto(baseURL, { waitUntil: "networkidle" });
  await reducedMotionPage.locator(".hare svg").first().waitFor();
  const stillPicture = async () => await reducedMotionPage.locator(".hare").evaluate((element) => ({ html: element.innerHTML, running: element.getAnimations({ subtree: true }).length }));
  const picture = await stillPicture();
  await reducedMotionPage.waitForTimeout(1500);
  assert.equal(picture.running, 0, "reduced motion did not stop the demonstration");
  assert.deepEqual(await stillPicture(), picture, "the hare moves under reduced motion");
  assert.equal(await reducedMotionPage.getByRole("button", { name: "Pause the animation", exact: true }).count(), 0, "a still picture offers a pause button");
  // Pages enter with an animation; it must not play when less motion is asked for.
  const pageEntrance = async () => await reducedMotionPage.evaluate(() => {
    const page = document.body.appendChild(document.createElement("div"));
    page.className = "route-transition";
    const name = getComputedStyle(page).animationName;
    page.remove();
    return name;
  });
  assert.equal(await pageEntrance(), "none", "reduced motion did not stop the entrance animation of pages");
  await reducedMotionPage.emulateMedia({ reducedMotion: "no-preference" });
  assert.notEqual(await pageEntrance(), "none", "the page entrance check no longer checks anything");
  await reducedMotionContext.close();

  for (const device of [
    { name: "desktop", viewport: { width: 1440, height: 1000 } },
    { name: "mobile", viewport: { width: 390, height: 844 }, isMobile: true },
    // iPhone 12 mini: the narrowest current iPhone.
    { name: "mini", viewport: { width: 375, height: 812 }, isMobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: device.viewport,
      isMobile: device.isMobile ?? false,
      serviceWorkers: "allow",
    });
    const page = await context.newPage();
    const errors = [];
    let offline = false;
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        !(offline && message.text().includes("ERR_INTERNET_DISCONNECTED"))
      ) {
        errors.push(`console: ${message.text()}`);
      }
    });
    page.on("requestfailed", (request) => {
      if (!offline && request.url().startsWith(baseURL)) {
        errors.push(`requestfailed: ${request.url()} (${request.failure()?.errorText ?? "unknown"})`);
      }
    });

    const response = await page.goto(baseURL, { waitUntil: "networkidle" });
    assert.equal(response?.status(), 200, `${device.name}: home did not return 200`);
    await page.waitForFunction(() => !document.body.innerText.includes("Loading"), undefined, { timeout: 10_000 });
    await page.getByRole("heading", { name: "Financial literacy, made simple." }).waitFor();
    await page.evaluate(() => localStorage.setItem("wisemoney.theme.preference.v1", "dark"));
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Financial literacy, made simple." }).waitFor();
    // The hare arrives after the first paint and stands on the dark theme's stage.
    await page.locator(".hare svg").first().waitFor();
    const darkStage = await page.locator(".woven-foot").evaluate((element) => getComputedStyle(element).backgroundColor);
    assert.equal(darkStage, "rgb(10, 74, 110)", `${device.name}: the hare's stage ignores the dark theme`);
    const start = await page.getByRole("button", { name: "Start", exact: true }).boundingBox();
    assert.ok(start != null && start.y + start.height <= device.viewport.height, `${device.name}: Start is below the first screen`);
    const darkPrimaryAction = await page.getByRole("button", { name: "Start", exact: true }).last().evaluate((element) => {
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, foreground: style.color };
    });
    assert.deepEqual(darkPrimaryAction, { background: "rgb(0, 119, 182)", foreground: "rgb(255, 255, 255)" },
      `${device.name}: dark theme primary action drifted from WiseMoney blue`);
    const chosenLanguage = await page.getByRole("button", { name: /^EN, /, pressed: true }).evaluate((element) => getComputedStyle(element).backgroundColor);
    assert.equal(chosenLanguage, "rgb(23, 63, 102)", `${device.name}: the chosen language is not marked in indigo`);
    // The demonstration moves on its own, so it can be stopped (WCAG 2.2.2), and stopping stops everything.
    await page.getByRole("button", { name: "Pause the animation", exact: true }).click();
    const heldDrawing = async () => await page.locator(".hare").evaluate((element) => [...element.querySelectorAll("[transform], [style]")].map((part) => `${part.getAttribute("transform")}${getComputedStyle(part).transform}`).join());
    const held = await heldDrawing();
    await page.waitForTimeout(700);
    assert.equal(await heldDrawing(), held, `${device.name}: the hare still moves while paused`);
    await page.getByRole("button", { name: "Resume the animation", exact: true }).click();
    await page.waitForTimeout(700);
    assert.notEqual(await heldDrawing(), held, `${device.name}: the hare did not move again after the pause`);
    await page.screenshot({ path: `${outputDir}/${device.name}-landing-dark.png`, fullPage: true });
    await page.evaluate(() => localStorage.setItem("wisemoney.theme.preference.v1", "light"));
    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Financial literacy, made simple." }).waitFor();
    await page.getByRole("button", { name: "Open help", exact: true }).click();
    await page.getByRole("heading", { name: "WiseMoney guide", exact: true }).waitFor();
    // Below the sm breakpoint the help page offers its own button; the floating one is for larger screens.
    await page.getByRole("button", { name: device.viewport.width < 640 ? "Ask WiseHelp" : "Open WiseHelp", exact: true }).click();
    const helpChatDialog = page.getByRole("dialog", { name: "WiseHelp", exact: true });
    await helpChatDialog.waitFor();
    const helpChatOverlay = page.locator(".help-chat-overlay");
    await helpChatOverlay.waitFor();
    const helpChatMotion = await helpChatDialog.evaluate((element) => ({
      animation: getComputedStyle(element).animationName,
      overlayBlur: getComputedStyle(document.querySelector(".help-chat-overlay")).backdropFilter,
    }));
    assert.equal(helpChatMotion.animation, "help-chat-panel-in", `${device.name}: WiseHelp panel has no entrance motion`);
    assert.match(helpChatMotion.overlayBlur, /blur\((?!0px\))/, `${device.name}: WiseHelp overlay has no background blur`);
    await helpChatDialog.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
    const helpChatBox = await helpChatDialog.boundingBox();
    assert.ok(helpChatBox != null, `${device.name}: WiseHelp dialog has no layout box`);
    if (device.name === "mobile") {
      assert.ok(Math.abs(helpChatBox.width - device.viewport.width) <= 1, "mobile: WiseHelp is not full width");
      assert.ok(Math.abs(helpChatBox.height - device.viewport.height) <= 1, "mobile: WiseHelp is not full height");
    } else {
      assert.ok(helpChatBox.width <= 410, "desktop: WiseHelp exceeded its floating-panel width");
    }
    await page.screenshot({ path: `${outputDir}/${device.name}-help-chat.png`, fullPage: true });
    await page.getByText("WiseHelp uses AI and can make mistakes. Your accounts and amounts stay on your device.", { exact: true }).waitFor();
    const suggestedQuestions = page.getByRole("list", { name: "Suggested questions", exact: true }).getByRole("button");
    assert.equal(await suggestedQuestions.count(), 3, `${device.name}: WiseHelp offers no suggested questions`);
    const helpBox = page.getByRole("dialog", { name: "WiseHelp", exact: true }).locator("textarea");
    await helpBox.fill("How do I add an expense?");
    assert.equal(await page.getByRole("button", { name: "Send question", exact: true }).isDisabled(), true, `${device.name}: send is enabled before consent`);
    await helpBox.fill("");
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: "Review WiseHelp information", exact: true }).click();
    await page.getByText("Your question and optional image are processed by Google to write the answer, and Google may keep them to improve its services.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Hide WiseHelp information", exact: true }).click();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    // An empty box shows the dictation button where send sits (Chrome has the speech API), never an active send.
    const emptySend = page.getByRole("button", { name: "Send question", exact: true });
    assert.ok(await emptySend.count() === 0 || await emptySend.isDisabled(), `${device.name}: send is enabled with an empty question`);
    assert.equal(await page.getByRole("dialog", { name: "WiseHelp", exact: true }).getByRole("button", { name: "Dictate", exact: true }).count(), 1, `${device.name}: no dictation button on an empty WiseHelp box`);
    await page.getByRole("dialog", { name: "WiseHelp", exact: true }).getByRole("button", { name: "Close", exact: true }).click();
    await page.getByLabel("Quick search").fill("backup");
    await page.getByText("Back up, export, and start a new cycle", { exact: true }).waitFor();
    await page.getByRole("button", { name: "See what’s new", exact: true }).click();
    await page.getByRole("heading", { name: "What’s new", exact: true }).waitFor();
    await page.getByText("1.6.0", { exact: true }).first().waitFor();
    await page.getByRole("button", { name: /^FR, / }).click();
    await page.getByRole("heading", { name: "Nouveautés", exact: true }).waitFor();
    await page.screenshot({ path: `${outputDir}/${device.name}-updates-fr.png`, fullPage: true });
    await page.getByRole("button", { name: /^EN, / }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("heading", { name: "WiseMoney guide", exact: true }).waitFor();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.getByRole("heading", { name: "Financial literacy, made simple." }).waitFor();
    await page.screenshot({ path: `${outputDir}/${device.name}.png`, fullPage: true });
    await page.getByRole("button", { name: /^FR, / }).click();
    await page.getByRole("heading", { name: "L’intelligence financière, en simple.", exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
      `${device.name}: French landing has horizontal overflow`);
    await page.screenshot({ path: `${outputDir}/${device.name}-landing-fr.png`, fullPage: true });
    await page.getByRole("button", { name: /^EN, / }).click();

    const registration = await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      return { scope: ready.scope, scriptURL: ready.active?.scriptURL ?? "" };
    });
    assert.equal(registration.scope, `${baseURL}/`);
    assert.match(registration.scriptURL, /\/sw\.js$/);

    for (const path of ["/settings", "/debts", "/goals"]) {
      const routeResponse = await page.goto(`${baseURL}${path}`, { waitUntil: "networkidle" });
      assert.equal(routeResponse?.status(), 200, `${device.name}: ${path} did not return 200`);
      await page.waitForFunction(() => !document.body.innerText.includes("Loading"), undefined, { timeout: 10_000 });
    }

    offline = true;
    await context.setOffline(true);
    await page.goto(`${baseURL}/help`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => !document.body.innerText.includes("Loading"), undefined, { timeout: 10_000 });
    await page.getByRole("heading", { name: "WiseMoney guide", exact: true }).waitFor();
    await page.getByLabel("Quick search").fill("offline");
    await page.getByText("Use WiseMoney offline and recover from a problem", { exact: true }).waitFor();
    await page.screenshot({ path: `${outputDir}/${device.name}-offline.png`, fullPage: true });
    await page.goto(`${baseURL}/updates`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "What’s new", exact: true }).waitFor();
    await page.getByText("1.6.0", { exact: true }).first().waitFor();

    assert.deepEqual(errors, [], `${device.name} runtime errors:\n${errors.join("\n")}`);
    await context.close();
  }

  const appContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: "allow",
  });
  // Counted for the two checks below: work that grows with the history, and drawing while nothing happens.
  await appContext.addInitScript(() => {
    window.smokeWork = { opened: 0, drawn: 0 };
    const decrypt = SubtleCrypto.prototype.decrypt;
    SubtleCrypto.prototype.decrypt = function (...input) { window.smokeWork.opened += 1; return decrypt.apply(this, input); };
    new MutationObserver((changes) => { window.smokeWork.drawn += changes.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  const appPage = await appContext.newPage();
  const appErrors = [];
  appPage.on("pageerror", (error) => appErrors.push(`pageerror: ${error.message}`));
  appPage.on("console", (message) => {
    if (message.type() === "error") appErrors.push(`console: ${message.text()}`);
  });
  await appPage.goto(baseURL, { waitUntil: "networkidle" });
  // A backup can be restored from the landing page, and the way back returns to it.
  await appPage.getByRole("button", { name: "Restore a backup", exact: true }).click();
  await appPage.getByRole("heading", { name: "Restore a backup", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Back to overview", exact: true }).click();
  await appPage.getByRole("button", { name: "Start", exact: true }).last().waitFor();
  await appPage.getByRole("button", { name: "Start", exact: true }).last().click();
  // Setup, screen 1: the currency guessed from the browser locale (en-US -> USD) is preselected.
  await appPage.getByRole("button", { name: /^USD/, pressed: true }).waitFor();
  await appPage.getByRole("button", { name: /^XOF/ }).click();
  await appPage.getByRole("button", { name: "Continue", exact: true }).click();
  // Screen 2: four suggested words, drawn again on demand, then one of them to tap back.
  await appPage.getByRole("heading", { name: "Your private passphrase", exact: true }).waitFor();
  const suggestedWords = async () => (await appPage.getByRole("list", { name: "Your private passphrase" }).getByRole("listitem").allInnerTexts()).map((text) => text.replace(/^\d\s*/, "").trim());
  const firstWords = await suggestedWords();
  await appPage.getByRole("button", { name: "Other words", exact: true }).click();
  const words = await suggestedWords();
  assert.equal(new Set(words).size, 4, "the suggested phrase does not have four different words");
  assert.notDeepEqual(words, firstWords, "Other words kept the same phrase");
  const passphrase = words.join(" ");
  await appContext.grantPermissions(["clipboard-read", "clipboard-write"], { origin: baseURL });
  await appPage.getByRole("button", { name: "Copy the passphrase", exact: true }).click();
  await appPage.getByRole("button", { name: "Copied", exact: true }).waitFor();
  assert.equal(await appPage.evaluate(async () => await navigator.clipboard.readText()), passphrase, "Copy did not put the phrase on the clipboard");
  await appPage.screenshot({ path: `${outputDir}/setup-phrase.png`, fullPage: true });
  await appPage.getByRole("button", { name: "I wrote it down", exact: true }).click();
  const question = await appPage.getByRole("heading", { name: /^What is the/ }).innerText();
  const askedWord = words[["first", "second", "third", "fourth"].findIndex((ordinal) => question.includes(ordinal))];
  const choices = await appPage.getByRole("group", { name: question }).getByRole("button").allInnerTexts();
  await appPage.getByRole("button", { name: choices.find((choice) => choice !== askedWord), exact: true }).click();
  await appPage.getByRole("alert").filter({ hasText: "That is not the right word." }).waitFor();
  await appPage.getByRole("button", { name: askedWord, exact: true }).click();
  // The recovery key can wait; without a screen lock to use, setup ends there.
  await appPage.getByRole("heading", { name: "Your recovery key", exact: true }).waitFor({ timeout: 90_000 });
  await appPage.screenshot({ path: `${outputDir}/setup-recovery-key.png`, fullPage: true });
  await appPage.getByRole("button", { name: "Later", exact: true }).click();
  try {
    await appPage.getByRole("heading", { name: "To get started", exact: true }).waitFor({ timeout: 90_000 });
  } catch (error) {
    await appPage.screenshot({ path: `${outputDir}/setup-failure.png`, fullPage: true });
    throw new Error(`Vault setup did not reach Dashboard. Body:\n${await appPage.locator("body").innerText()}`, { cause: error });
  }
  // « To get started », step 1: only the step to do now is a button; an account is one tap and an amount.
  assert.equal(await appPage.getByRole("button", { name: /Record an expense/ }).count(), 0, "an expense is asked for before any account");
  await appPage.screenshot({ path: `${outputDir}/start-guide.png`, fullPage: true });
  await appPage.getByRole("button", { name: /Add your accounts/ }).click();
  const accountsSheet = appPage.getByRole("dialog", { name: "Where is your money?", exact: true });
  assert.equal(await accountsSheet.getByRole("button", { name: "Cash", exact: true }).getAttribute("aria-pressed"), "true", "cash is not chosen from the start");
  await accountsSheet.getByLabel("Amount, Cash", { exact: true }).fill("a lot");
  await accountsSheet.getByRole("button", { name: "Save", exact: true }).click();
  await accountsSheet.getByRole("alert").waitFor();
  await accountsSheet.getByLabel("Amount, Cash", { exact: true }).fill("50000");
  await accountsSheet.getByRole("button", { name: "Save", exact: true }).click();
  await accountsSheet.waitFor({ state: "detached" });
  await appPage.getByText("Accounts added", { exact: true }).waitFor({ timeout: 30_000 });
  await appPage.waitForFunction(() => document.activeElement?.id === "start-guide-title");
  // Step 2: the first movement, recorded through the sheet from the step's own button.
  await appPage.getByRole("button", { name: /Record an expense/ }).click();
  // The quick line fills amount and note; erasing its number clears the amount it filled (ADR-0014).
  const quickLine = appPage.getByRole("dialog").getByLabel("Quick entry", { exact: true });
  await quickLine.fill("lunch 700");
  assert.equal(await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).inputValue(), "700", "the quick line did not fill the amount");
  await quickLine.fill("lunch");
  assert.equal(await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).inputValue(), "", "erasing the number left the amount the quick line filled");
  await quickLine.fill("lunch 700");
  await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  await appPage.getByText("First movement recorded", { exact: true }).waitFor({ timeout: 30_000 });
  // "Later" puts step 3 away.
  await appPage.getByRole("button", { name: /Set a budget/ }).waitFor();
  await appPage.waitForFunction(() => document.activeElement?.id === "start-guide-title");
  await appPage.screenshot({ path: `${outputDir}/start-guide-budget.png`, fullPage: true });
  await appPage.getByRole("button", { name: "Later", exact: true }).click();
  await appPage.getByRole("heading", { name: "To get started", exact: true }).waitFor({ state: "detached" });
  await appPage.getByRole("region", { name: "Your money at a glance", exact: true }).getByText("You have", { exact: true }).waitFor({ timeout: 90_000 });
  // The coach shows its single per-session tip about 20 s in. It is a card beside the page (no
  // backdrop), announced as a status, and it stays on the page it was chosen for.
  const coachTip = appPage.getByLabel("WiseHelp tip", { exact: true });
  await coachTip.waitFor({ timeout: 25_000 });
  assert.equal(await appPage.locator(".coach-overlay").count(), 0, "coach tip still covers the page with a backdrop");
  assert.equal(await coachTip.getAttribute("role"), "status", "coach tip is not announced as a status");
  await appPage.getByRole("link", { name: "Activity", exact: true }).click();
  await appPage.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  await coachTip.waitFor({ state: "detached" });
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByText("You have", { exact: true }).waitFor();
  assert.equal(await coachTip.count(), 0, "coach tip came back after the user left its page");
  // WiseLearn: a conversation only. No lesson list on the phone; nothing leaves the
  // browser before the tutor notice is accepted; an answer names its source lesson.
  const learnRequests = [];
  appPage.on("request", (request) => { if (request.url().includes("/api/learn/")) learnRequests.push(request.url()); });
  await appPage.getByRole("link", { name: "WiseLearn", exact: true }).click();
  await appPage.getByRole("heading", { name: "WiseLearn", exact: true }).waitFor();
  await appPage.getByText("Education, not advice.", { exact: true }).waitFor();
  assert.equal(await appPage.getByRole("button", { name: "Open WiseHelp", exact: true }).count(), 1, "inside the app WiseHelp has one entry, the header help button, and no floating launcher");
  assert.equal(await appPage.getByText(/Portfolio and the long term|Build your first budget/).count(), 0, "the page still lists lessons");
  await appPage.getByText("Questions asked by readers in Burkina Faso (LeFaso.net).", { exact: true }).waitFor();
  const starters = appPage.getByRole("list", { name: "Questions to start with", exact: true }).getByRole("button");
  assert.equal(await starters.count(), 5, "the page does not offer the five readers' questions");
  await starters.filter({ hasText: "Lending at 15%: is that allowed?" }).click();
  await appPage.getByText("Accept the notice below first.", { exact: true }).waitFor();
  assert.deepEqual(learnRequests, [], "a question left the browser before the tutor notice was accepted");
  await appPage.getByText("WiseLearn uses AI and can make mistakes. Your accounts and amounts stay on your device.", { exact: true }).waitFor();
  await appPage.getByRole("button", { name: "OK", exact: true }).click();
  // The preview has no server functions: the gateway is answered here with the event stream it sends.
  await appPage.route("**/api/learn/messages", (route) => route.fulfill({
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
    body: 'event: meta\ndata: {"unitIds":["the-legal-ceiling"],"webSearch":false,"lessons":[{"id":"the-legal-ceiling","title":"Know the legal maximum interest rate","publishers":["BCEAO"]}],"retrieval":"embeddings"}\n\n'
      + 'event: delta\ndata: {"text":"The legal ceiling is set by the central bank."}\n\nevent: done\ndata: {}\n\n',
  }));
  await starters.filter({ hasText: "Lending at 15%: is that allowed?" }).click();
  await appPage.getByText("The legal ceiling is set by the central bank.", { exact: true }).waitFor();
  await appPage.getByText("Source: Know the legal maximum interest rate — BCEAO", { exact: true }).waitFor();
  await appPage.unroute("**/api/learn/messages");
  // A host without the function answers with its HTML page; the tutor must say it is not answering.
  // (A 5xx would also work but logs a console error, which this smoke treats as a failure.)
  await appPage.route("**/api/learn/messages", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>x</title>" }));
  await appPage.getByLabel("What do you want to understand?").fill("What is a tontine?");
  await appPage.getByRole("button", { name: "Ask the tutor", exact: true }).click();
  await appPage.getByText("The service is not answering. Try again in a moment.", { exact: true }).waitFor();
  await appPage.unroute("**/api/learn/messages");
  assert.equal(await appPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "learn page has horizontal overflow");
  await appPage.screenshot({ path: `${outputDir}/learn.png`, fullPage: true });
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByRole("region", { name: "Your money at a glance", exact: true }).waitFor();
  // The header's help button opens the WiseHelp panel.
  assert.equal(await appPage.getByRole("banner").getByRole("combobox").count(), 0, "the app header still carries a language picker");
  assert.equal(await appPage.getByRole("banner").getByRole("button", { name: /^(FR|EN), / }).count(), 0, "the app header still carries a language picker");
  assert.equal(await appPage.getByRole("banner").getByRole("button", { name: /Install/ }).count(), 0, "the app header still carries an install button");
  await appPage.getByRole("banner").getByRole("button", { name: "Open WiseHelp", exact: true }).click();
  await appPage.getByRole("dialog", { name: "WiseHelp", exact: true }).waitFor();
  await appPage.getByRole("dialog", { name: "WiseHelp", exact: true }).getByRole("button", { name: "Close", exact: true }).click();
  await appPage.getByRole("dialog", { name: "WiseHelp", exact: true }).waitFor({ state: "detached" });

  const syncPage = await appContext.newPage();
  syncPage.on("pageerror", (error) => appErrors.push(`sync pageerror: ${error.message}`));
  syncPage.on("console", (message) => {
    if (message.type() === "error") appErrors.push(`sync console: ${message.text()}`);
  });
  // A device that holds a space opens straight on unlock, without the overview.
  await syncPage.goto(baseURL, { waitUntil: "networkidle" });
  await syncPage.getByLabel("Private passphrase", { exact: true }).waitFor();
  await syncPage.getByRole("button", { name: /^FR, / }).click();
  try {
    await syncPage.getByLabel("Phrase privée", { exact: true }).waitFor({ timeout: 5_000 });
  } catch (error) {
    await syncPage.screenshot({ path: `${outputDir}/unlock-language-switch-failure.png`, fullPage: true });
    throw new Error(`Language switch did not preserve the unlock screen. Body:\n${await syncPage.locator("body").innerText()}`, { cause: error });
  }
  assert.equal(
    await syncPage.getByText("Ouvrir WiseMoney", { exact: true }).count(),
    1,
    "language switch left the passphrase unlock screen",
  );
  await syncPage.getByRole("button", { name: /^EN, / }).click();
  await syncPage.getByLabel("Private passphrase", { exact: true }).waitFor();
  await syncPage.getByLabel("Private passphrase", { exact: true }).fill(passphrase);
  await syncPage.getByRole("button", { name: "Open", exact: true }).click();
  await syncPage.getByRole("region", { name: "Your money at a glance", exact: true }).waitFor({ timeout: 90_000 });
  await syncPage.setViewportSize({ width: 390, height: 844 });
  // Inside the app the language is changed from Settings only.
  assert.equal(await syncPage.getByRole("button", { name: /^(FR|EN), / }).count(), 0, "the app header still carries a language picker");
  await syncPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await syncPage.getByRole("button", { name: "Français", exact: true }).click();
  await syncPage.getByRole("heading", { name: "Paramètres", exact: true }).waitFor();
  await syncPage.getByRole("navigation", { name: "Navigation principale", exact: true }).getByRole("link", { name: "Accueil", exact: true }).click();
  // The link is named by its visible label (WCAG 2.5.3), not by a longer hidden one.
  const compactDashboardLink = syncPage.getByRole("navigation", { name: "Navigation principale", exact: true }).getByRole("link", { name: "Accueil", exact: true });
  await compactDashboardLink.waitFor();
  const bottomNav = syncPage.getByRole("navigation", { name: "Navigation principale", exact: true });
  assert.equal(await bottomNav.getByRole("link").count(), 3, "bottom navigation should hold exactly three destinations");
  assert.equal(await bottomNav.getByRole("button").count(), 1, "bottom navigation should hold exactly one capture button");
  await syncPage.getByRole("button", { name: "Ajouter un mouvement", exact: true }).click();
  await syncPage.getByRole("dialog").getByRole("tab", { name: "Transfert", exact: true }).waitFor();
  await syncPage.keyboard.press("Escape");
  await syncPage.getByRole("dialog").waitFor({ state: "detached" });
  await compactDashboardLink.click();
  assert.equal(await syncPage.locator(".route-transition").evaluate((element) => getComputedStyle(element).animationName), "route-transition-in",
    "app navigation did not animate the incoming page");
  await syncPage.screenshot({ path: `${outputDir}/bottom-navigation-fr.png`, fullPage: true });
  await syncPage.getByRole("banner").getByRole("link", { name: "Paramètres", exact: true }).click();
  await syncPage.getByRole("button", { name: "English", exact: true }).click();
  await syncPage.getByRole("heading", { name: "Settings", exact: true }).waitFor();
  await syncPage.setViewportSize({ width: 1280, height: 900 });
  await syncPage.getByRole("link", { name: "Plan", exact: true }).click();
  await syncPage.getByRole("link", { name: /^Debts & Receivables/ }).click();
  await syncPage.getByRole("heading", { name: "Debts & Receivables", exact: true }).waitFor();

  await appPage.getByRole("link", { name: "Plan", exact: true }).click();
  await appPage.getByRole("link", { name: /^Debts & Receivables/ }).click();
  await appPage.getByRole("heading", { name: "Debts & Receivables", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByLabel("Debtor name").fill("Smoke Debtor");
  await appPage.getByLabel("Motive").fill("Invoice smoke test");
  await appPage.getByLabel(/^Amount \(F.CFA\)/).fill("12500");
  await appPage.locator("form").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.locator("main").getByText("Smoke Debtor", { exact: true }).first().waitFor();
  await appPage.locator("main").getByText("Invoice smoke test", { exact: true }).first().waitFor();
  await syncPage.locator("main").getByText("Smoke Debtor", { exact: true }).first().waitFor();
  await appPage.getByLabel("Update status for Smoke Debtor").first().click();
  await appPage.getByRole("option", { name: "Partially paid", exact: true }).click();
  await appPage.locator("main").getByText("Partially paid", { exact: true }).first().waitFor();
  await appPage.screenshot({ path: `${outputDir}/debts.png`, fullPage: true });

  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await appPage.getByText("Accounts & categories", { exact: true }).click();
  await appPage.getByRole("button", { name: "Edit Cash", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Account name", { exact: true }).fill("Smoke Cash");
  await appPage.getByRole("dialog").getByRole("button", { name: "Save Account", exact: true }).click();
  await appPage.getByText("Smoke Cash", { exact: true }).first().waitFor();
  for (const [name, balance] of [["Smoke Savings", "0"]]) {
    await appPage.getByRole("button", { name: "New", exact: true }).last().click();
    await appPage.getByLabel("Account name", { exact: true }).fill(name);
    await appPage.getByLabel("Opening balance", { exact: true }).fill(balance);
    await appPage.getByRole("button", { name: "Create Account", exact: true }).click();
    await appPage.getByText(name, { exact: true }).first().waitFor();
  }
  // An account set up with a wrong opening balance: correct it, then archive it (nothing moved on it).
  await appPage.getByRole("button", { name: "New", exact: true }).last().click();
  await appPage.getByLabel("Account name", { exact: true }).fill("Smoke Mistake");
  await appPage.getByLabel("Opening balance", { exact: true }).fill("5000");
  await appPage.getByRole("button", { name: "Create Account", exact: true }).click();
  await appPage.getByText("Smoke Mistake", { exact: true }).first().waitFor();
  await appPage.getByRole("button", { name: "Edit Smoke Mistake", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel(/^Opening balance/).fill("4000");
  await appPage.getByRole("dialog").getByRole("button", { name: "Save Account", exact: true }).click();
  await appPage.getByText(/^Opening balance corrected/).first().waitFor({ timeout: 30_000 });
  const confirmed = [];
  appPage.on("dialog", (dialog) => { confirmed.push(dialog.message()); void dialog.accept(); });
  await appPage.getByRole("button", { name: "Archive Smoke Mistake", exact: true }).click();
  await appPage.getByText("Account archived", { exact: true }).first().waitFor({ timeout: 30_000 });
  assert.equal(confirmed.length, 1, "archiving a setup-only account should ask once");
  appPage.removeAllListeners("dialog");
  await appPage.getByRole("tab", { name: "Categories", exact: true }).click();
  await appPage.getByPlaceholder("Search categories", { exact: true }).waitFor();
  await appPage.getByRole("link", { name: "Plan", exact: true }).click();
  await appPage.getByRole("link", { name: /^Planned expenses/ }).click();
  await appPage.getByRole("heading", { name: "Planned expenses", exact: true }).waitFor();
  await appPage.getByRole("link", { name: "Plan", exact: true }).click();
  await appPage.getByRole("link", { name: /Recurring/ }).click();
  await appPage.getByRole("heading", { name: "Recurring", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Add Recurring", exact: true }).click();
  await appPage.getByLabel("Label", { exact: true }).fill("Smoke subscription");
  await appPage.getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await appPage.getByLabel(/^Amount \(F.CFA\)$/).fill("2500");
  await appPage.getByRole("button", { name: "Create Recurring Item", exact: true }).click();
  await appPage.locator("main").getByText("Smoke subscription", { exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Archive Smoke subscription", exact: true }).click();
  await appPage.locator("main").getByText("Smoke subscription", { exact: true }).waitFor({ state: "detached" });

  await appPage.getByRole("button", { name: "Add a movement", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Account", { exact: true }).click();
  await appPage.getByRole("option", { name: "Smoke Cash", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("1000");
  await appPage.getByRole("dialog").getByLabel("Note", { exact: true }).fill("Smoke transaction");
  await appPage.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByText(/Smoke transaction/).waitFor();
  await appPage.getByRole("listitem").filter({ hasText: "Smoke transaction" }).getByRole("button").click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Edit transaction", exact: true }).click();
  await appPage.getByLabel(/^Amount \(F.CFA\)$/).fill("1500");
  await appPage.getByLabel("Note", { exact: true }).last().fill("Smoke transaction updated");
  await appPage.getByRole("button", { name: "Save", exact: true }).click();
  await appPage.getByText(/Smoke transaction updated/).waitFor();
  await appPage.getByRole("listitem").filter({ hasText: "Smoke transaction updated" }).getByRole("button").click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Delete transaction", exact: true }).click();
  await appPage.getByRole("button", { name: "Delete", exact: true }).click();
  await appPage.getByText(/Smoke transaction updated/).waitFor({ state: "detached" });

  await appPage.getByRole("button", { name: "Add a movement", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Account", { exact: true }).click();
  await appPage.getByRole("option", { name: "Smoke Cash", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("500");
  await appPage.getByRole("dialog").getByLabel("Note", { exact: true }).fill("Smoke retained transaction");
  await appPage.evaluate(() => { window.smokeWork.opened = 0; });
  await appPage.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  await appPage.waitForTimeout(1500);
  const opened = await appPage.evaluate(() => window.smokeWork.opened);
  assert.ok(opened <= 60, `noting one movement decrypted ${opened} records: the history is read again`);
  await appPage.getByRole("button", { name: "Add a movement", exact: true }).click();
  await appPage.getByRole("dialog").getByRole("tab", { name: "Transfer", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel("From Account", { exact: true }).click();
  await appPage.getByRole("option", { name: "Smoke Cash", exact: true }).click();
  await appPage.getByRole("dialog").getByRole("button", { name: "One of my accounts", exact: true }).click();
  await appPage.getByRole("dialog").getByLabel(/To Account/).click();
  await appPage.getByRole("option", { name: /Smoke Savings/ }).click();
  await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("10000");
  await appPage.getByRole("dialog").getByLabel("Note", { exact: true }).fill("Smoke transfer motive");
  await appPage.getByRole("dialog").getByRole("button", { name: "Move between my accounts", exact: true }).click();
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByText("Smoke Cash → Smoke Savings", { exact: true }).waitFor();
  await appPage.getByText(/Smoke transfer motive/).waitFor();
  const financialOverview = appPage.getByRole("region", { name: "Your money at a glance", exact: true });
  await financialOverview.getByText("You have", { exact: true }).waitFor();
  // Once settled, the hare only blinks: a phone must not keep drawing a page nobody touches.
  await appPage.waitForTimeout(4500);
  await appPage.evaluate(() => { window.smokeWork.drawn = 0; });
  await appPage.waitForTimeout(3000);
  const drawn = await appPage.evaluate(() => window.smokeWork.drawn);
  assert.ok(drawn < 1500, `Home at rest changed ${drawn} times in 3 s`);
  // The arrows change the month's part only: the money you have is always today's.
  const balanceToday = await financialOverview.innerText();
  await appPage.getByRole("heading", { name: smokeMonthName, exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Previous month", exact: true }).click();
  await appPage.getByRole("heading", { name: smokeMonthName, exact: true }).waitFor({ state: "detached" });
  assert.equal(await financialOverview.innerText(), balanceToday, "changing the month changed the balance");
  // The rest of the month has its own page, which opens on the month chosen and walks through the others.
  await appPage.getByRole("link", { name: "The whole month", exact: true }).click();
  // The accounts were opened this month: the month before has no balance to tell.
  await appPage.getByRole("heading", { name: "Where the money went", exact: true }).waitFor();
  assert.equal(await appPage.getByRole("button", { name: "My balance", exact: true }).count(), 0, "a balance is told for a month before the first account");
  assert.match(appPage.url(), /\/month\?month=\d{4}-\d{2}$/, "the month has no page of its own");
  await appPage.getByRole("button", { name: "Next month", exact: true }).click();
  await appPage.getByRole("heading", { level: 1, name: smokeMonthName, exact: true }).waitFor();
  await appPage.getByRole("button", { name: "My balance", exact: true }).waitFor();
  await appPage.getByText("Today, you have", { exact: false }).waitFor();
  await appPage.getByRole("slider", { name: "Choose a day", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "In and out", exact: true }).click();
  await appPage.getByText("See the figures", { exact: true }).click();
  await appPage.getByRole("heading", { name: "Where the money went", exact: true }).waitFor();
  await appPage.screenshot({ path: `${outputDir}/month.png`, fullPage: true });
  await assertNothingCut(appPage, "the month");
  await appPage.getByRole("link", { name: "See the movements", exact: true }).click();
  await appPage.getByRole("heading", { name: "Activity", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "CSV", exact: true }).waitFor();
  await appPage.getByRole("button", { name: "XLSX", exact: true }).waitFor();
  const [activityCsvDownload] = await Promise.all([
    appPage.waitForEvent("download"),
    appPage.getByRole("button", { name: "CSV", exact: true }).click(),
  ]);
  assert.match(activityCsvDownload.suggestedFilename(), /^wisemoney-activity-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.ok(await activityCsvDownload.path(), "activity CSV download has no local path");
  const [activityXlsxDownload] = await Promise.all([
    appPage.waitForEvent("download"),
    appPage.getByRole("button", { name: "XLSX", exact: true }).click(),
  ]);
  assert.match(activityXlsxDownload.suggestedFilename(), /^wisemoney-activity-\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.xlsx$/);
  assert.ok(await activityXlsxDownload.path(), "activity XLSX download has no local path");
  await appPage.getByPlaceholder("Label, account, or category", { exact: true }).fill("Smoke retained transaction");
  await appPage.getByText("Smoke retained transaction", { exact: true }).waitFor();
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  // Touching where the money is, then an account, opens that account's own page.
  await appPage.getByRole("button", { name: /^in \d+ accounts$/ }).click();
  await appPage.getByRole("dialog", { name: "Where your money is", exact: true }).getByRole("link", { name: /Smoke Cash/ }).click();
  await appPage.getByRole("heading", { name: /Smoke Cash/ }).waitFor();
  assert.match(appPage.url(), /\/accounts\/[^/]+$/, "the account has no page of its own");
  await appPage.getByText("To Smoke Savings", { exact: true }).waitFor();
  await appPage.screenshot({ path: `${outputDir}/account.png`, fullPage: true });
  await appPage.getByRole("main").getByRole("link", { name: "View All", exact: true }).click();
  assert.match(appPage.url(), /accountId=/, "Activity does not keep the account");
  await appPage.goBack();
  await appPage.getByRole("main").getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByRole("region", { name: "Your money at a glance", exact: true }).waitFor();
  // "Month" is the default; "All" widens the range.
  await appPage.getByRole("link", { name: "Activity", exact: true }).click();
  const monthPreset = appPage.getByRole("tab", { name: "Month", exact: true });
  await monthPreset.waitFor();
  assert.equal(await monthPreset.getAttribute("aria-selected"), "true", "Activity should default to the month preset");
  await appPage.getByRole("tab", { name: "All", exact: true }).click();
  assert.equal(await appPage.getByRole("tab", { name: "All", exact: true }).getAttribute("aria-selected"), "true", "All preset did not select");
  assert.match(appPage.url(), /preset=all/, "preset is not carried in the URL");
  // A movement can be corrected from its detail sheet in Activity, however old it is.
  await appPage.locator("main li").getByRole("button").filter({ hasText: "Food & Dining" }).first().click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Edit transaction", exact: true }).click();
  await appPage.getByLabel("Note", { exact: true }).last().fill("Edited from activity");
  await appPage.getByRole("button", { name: "Save", exact: true }).click();
  await appPage.getByText("Transaction updated.", { exact: true }).waitFor();
  await appPage.getByText(/Edited from activity/).first().waitFor();
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByRole("region", { name: "Your money at a glance", exact: true }).waitFor();
  // The full guide is one tap inside the WiseHelp panel.
  await appPage.getByRole("banner").getByRole("button", { name: "Open WiseHelp", exact: true }).click();
  await appPage.getByRole("dialog", { name: "WiseHelp", exact: true }).getByRole("button", { name: "Open the full guide", exact: true }).click();
  await appPage.getByRole("heading", { name: "WiseMoney guide", exact: true }).waitFor();
  await appPage.getByLabel("Quick search").fill("total balance");
  await appPage.getByText("Read the dashboard and activity", { exact: true }).waitFor();
  await appPage.getByRole("button", { name: "Back", exact: true }).click();
  await appPage.getByText("Smoke Cash → Smoke Savings", { exact: true }).waitFor();
  await appPage.screenshot({ path: `${outputDir}/transfer-history.png`, fullPage: true });
  await appPage.setViewportSize({ width: 320, height: 720 });
  assert.equal(await appPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "320px dashboard has horizontal page overflow");
  await assertNothingCut(appPage, "Home");
  await appPage.setViewportSize({ width: 320, height: 720 });
  await appPage.screenshot({ path: `${outputDir}/dashboard-320.png`, fullPage: true });
  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 1000 },
    { width: 844, height: 390 },
  ]) {
    await appPage.setViewportSize(viewport);
    assert.equal(
      await appPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      true,
      `${viewport.width}x${viewport.height} dashboard has horizontal page overflow`,
    );
  }
  await appPage.setViewportSize({ width: 390, height: 844 });
  await appPage.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const overflowingAt200 = await appPage.evaluate(() => [...document.querySelectorAll("body *")]
    .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
    .slice(0, 5)
    .map((element) => `${element.tagName.toLowerCase()}.${String(element.className).slice(0, 80)} "${(element.textContent ?? "").trim().slice(0, 30)}"`));
  assert.equal(await appPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `dashboard overflows with 200% root text size: ${overflowingAt200.join(" | ")}`);
  await appPage.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await appPage.screenshot({ path: `${outputDir}/transfer-history-mobile.png`, fullPage: true });
  await appPage.setViewportSize({ width: 1280, height: 900 });

  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await appPage.getByRole("radio", { name: "Dark", exact: true }).click();
  assert.equal(await appPage.locator("html").evaluate((element) => element.classList.contains("dark")), true, "dark theme was not applied");
  assert.equal(await appPage.locator('meta[name="theme-color"]').getAttribute("content"), "#111318", "dark theme-color was not applied");
  assert.equal(await appPage.evaluate(() => localStorage.getItem("wisemoney.theme.preference.v1")), "dark", "dark theme choice was not persisted");
  await appPage.screenshot({ path: `${outputDir}/settings-dark.png`, fullPage: true });
  await appPage.setViewportSize({ width: 390, height: 844 });
  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await appPage.getByText("Accounts & categories", { exact: true }).click();
  const inactiveCategoriesTab = appPage.getByRole("tab", { name: "Categories", exact: true });
  // The theme switch's colour transition is still running when the tabs are queried: wait for it to finish.
  await inactiveCategoriesTab.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  assert.notEqual(
    await inactiveCategoriesTab.evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(255, 255, 255)",
    "dark management tabs use a hard-coded white surface",
  );
  await inactiveCategoriesTab.click();
  const categoriesCardHeading = appPage.getByText("Categories", { exact: true }).last();
  await categoriesCardHeading.evaluate((element) => Promise.all(element.parentElement.getAnimations().map((animation) => animation.finished)));
  assert.notEqual(
    await categoriesCardHeading.evaluate((element) => getComputedStyle(element.parentElement).backgroundColor),
    "rgb(255, 255, 255)",
    "dark management card header uses a hard-coded white surface",
  );
  await appPage.screenshot({ path: `${outputDir}/capture-management-dark.png`, fullPage: true });
  // Smoke Cash now holds money from real movements: the archive is refused before any confirmation.
  let refusedAfterConfirm = false;
  appPage.on("dialog", (dialog) => { refusedAfterConfirm = true; void dialog.dismiss(); });
  await appPage.getByRole("tab", { name: "Accounts", exact: true }).click();
  await appPage.getByRole("button", { name: "Archive Smoke Cash", exact: true }).click();
  await appPage.getByText(/can’t be archived yet/).first().waitFor({ timeout: 30_000 });
  assert.equal(refusedAfterConfirm, false, "a refused archive asked for a confirmation first");
  appPage.removeAllListeners("dialog");
  await appPage.setViewportSize({ width: 1280, height: 900 });
  // Two purchases on one quick line are saved one after the other; the sheet stays open between them.
  await appPage.getByRole("button", { name: "Add a movement", exact: true }).click();
  const chainLine = appPage.getByRole("dialog").getByLabel("Quick entry", { exact: true });
  await chainLine.fill("bread 250 and taxi 300");
  await appPage.getByRole("dialog").getByText(/Then: taxi/).waitFor();
  await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Food & Dining", exact: true }).click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByRole("dialog").getByText(/1 purchase from this line already saved/).waitFor({ timeout: 30_000 });
  assert.equal(await chainLine.inputValue(), "taxi 300", "the next purchase of the line is not ready");
  assert.equal(await appPage.getByRole("dialog").getByLabel("Amount", { exact: true }).inputValue(), "300", "the next purchase's amount is not filled");
  await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).click();
  await appPage.getByRole("option", { name: "Transport", exact: true }).click();
  await appPage.getByRole("dialog").getByRole("button", { name: "Add", exact: true }).click();
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  // The same note again: its category comes back from history, marked as suggested.
  await appPage.getByRole("button", { name: "Add a movement", exact: true }).click();
  // The user's frequent purchases are one tap away, and the line's example is one of theirs.
  await appPage.getByRole("dialog").getByRole("group", { name: "Your frequent purchases" }).getByRole("button").first().waitFor({ timeout: 30_000 });
  assert.match(await appPage.getByRole("dialog").getByLabel("Quick entry", { exact: true }).getAttribute("placeholder"), /^E\.g\. /, "the quick line has no example");
  await appPage.getByRole("dialog").getByLabel("Quick entry", { exact: true }).fill("Bread 300");
  await appPage.getByRole("dialog").getByText("Suggested", { exact: true }).waitFor({ timeout: 30_000 });
  assert.equal(await appPage.getByRole("dialog").getByLabel("Category", { exact: true }).innerText(), "Food & Dining", "the category chosen for this note was not suggested");
  await appPage.keyboard.press("Escape");
  await appPage.getByRole("dialog").waitFor({ state: "detached" });
  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  // Voice set-up: with no on-device recognition the keyboard's microphone is tested; the
  // dictated text is simulated by filling the field. Removing the API makes the path deterministic.
  await appPage.evaluate(() => {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
  });
  await appPage.getByText("Voice", { exact: true }).click();
  await appPage.getByRole("button", { name: "Start the test", exact: true }).click();
  const voicePhrases = ["Fuel for the moto 2500", "Orange airtime one thousand francs", "Rent 90000", "Salary one hundred seventy-five thousand", "Refund from Awa 12 500"];
  for (const [index, heard] of voicePhrases.entries()) {
    await appPage.getByText(`Phrase ${index + 1} of 5`, { exact: false }).first().waitFor();
    await appPage.getByLabel("Dictated text", { exact: true }).fill(index === 2 ? "Rent nine thousand" : heard);
    await appPage.getByRole("button", { name: "Check", exact: true }).click();
    await appPage.getByText(index === 2 ? /^Misheard:/ : /^Understood:/).waitFor();
    await appPage.getByRole("button", { name: index === 4 ? "See the result" : "Next phrase", exact: true }).click();
  }
  await appPage.getByText("Your keyboard’s microphone understands you well", { exact: true }).waitFor();
  await appPage.getByText("4 of 5 phrases understood.", { exact: true }).waitFor();
  // With no keyboard microphone either, the set-up ends on typing. The voice pack is not offered yet
  // (PACK_OFFERED, src/voice/pack/packFiles.ts), so nothing is downloaded.
  await appPage.getByRole("button", { name: "Test again", exact: true }).click();
  await appPage.getByRole("button", { name: "My keyboard has no microphone", exact: true }).click();
  await appPage.getByText("Dictation is not reliable enough here", { exact: true }).waitFor();
  assert.equal(await appPage.getByText("Try the WiseMoney voice pack?", { exact: true }).count(), 0, "the voice pack is offered before it is ready");
  assert.equal(await appPage.evaluate(async () => (await caches.keys()).includes("transformers-cache")), false, "the voice set-up created a pack store without a download");
  await appPage.getByRole("link", { name: "Settings", exact: true }).first().click();
  await appPage.getByText("Security and session", { exact: true }).click();
  await appPage.getByRole("button", { name: "Lock private space", exact: true }).click();
  await appPage.getByLabel("Private passphrase", { exact: true }).waitFor();
  await appPage.setViewportSize({ width: 390, height: 844 });
  const unlockBackButton = appPage.getByRole("button", { name: "Back to overview", exact: true });
  const unlockBackBox = await unlockBackButton.boundingBox();
  // Returning users open on unlock, so the way to the overview is named on a phone too.
  assert.ok(unlockBackBox != null && unlockBackBox.height >= 44, "mobile unlock overview link is under 44 px");
  assert.equal(await unlockBackButton.locator("span").innerText(), "Overview", "mobile unlock overview link has no visible name");
  const unlockLanguageBox = await appPage.getByRole("group", { name: "Choose language", exact: true }).boundingBox();
  assert.ok(unlockLanguageBox != null && unlockLanguageBox.width <= 96,
    "mobile unlock language switcher is not compact");
  assert.equal(await appPage.locator('main svg[aria-label^="WiseMoney"]').count(), 0,
    "the unlock screen shows the logo besides the hare");
  assert.equal(await appPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
    "mobile unlock header has horizontal overflow");
  await appPage.screenshot({ path: `${outputDir}/unlock-mobile-dark.png`, fullPage: true });
  // As a phone keyboard would type it: a capital first, a space after.
  await appPage.getByLabel("Private passphrase", { exact: true }).fill(`${passphrase[0].toUpperCase()}${passphrase.slice(1)} `);
  await appPage.getByRole("button", { name: "Open", exact: true }).click();
  // At phone width the bottom bar names the link by its visible label, "Home".
  await appPage.getByRole("link", { name: "Home", exact: true }).waitFor({ timeout: 90_000 });
  await appPage.setViewportSize({ width: 1280, height: 900 });
  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await appPage.getByRole("radio", { name: "Light", exact: true }).click();
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByText("Smoke Cash → Smoke Savings", { exact: true }).waitFor();

  await appPage.getByRole("banner").getByRole("link", { name: "Settings", exact: true }).click();
  await appPage.getByText("Data and backup", { exact: true }).click();
  // The cycle card starts folded; open it before using what is inside.
  await appPage.getByRole("button", { name: "Cycles and archives", exact: true }).click();
  await appPage.getByRole("button", { name: "Archive and start again", exact: true }).click();
  await appPage.getByLabel("Cycle name", { exact: true }).fill("Smoke cycle 2026");
  await appPage.getByLabel("Backup passphrase", { exact: true }).fill("Smoke-Archive-Only-2026");
  await appPage.getByLabel("Confirm backup passphrase", { exact: true }).fill("Smoke-Archive-Only-2026");
  await appPage.getByRole("button", { name: "Prepare archive", exact: true }).click();
  await appPage.getByText("Both documents are ready", { exact: true }).waitFor({ timeout: 90_000 });
  await appPage.screenshot({ path: `${outputDir}/cycle-archive-ready.png`, fullPage: true });

  const [backupDownload] = await Promise.all([
    appPage.waitForEvent("download"),
    appPage.getByRole("button", { name: "Download backup", exact: true }).click(),
  ]);
  assert.match(backupDownload.suggestedFilename(), /^wisemoney-smoke-cycle-2026-\d{4}-\d{2}-\d{2}\.wmexport$/);
  const backupPath = await backupDownload.path();
  assert.ok(backupPath, "cycle backup download has no local path");
  const backupEnvelope = JSON.parse(await readFile(backupPath, "utf8"));
  assert.equal(backupEnvelope.version, 2);
  assert.equal(backupEnvelope.encoding, "base64");
  assert.equal(typeof backupEnvelope.ciphertext, "string");

  const [reportDownload] = await Promise.all([
    appPage.waitForEvent("download"),
    appPage.getByRole("button", { name: "Download XLSX statement", exact: true }).click(),
  ]);
  assert.match(reportDownload.suggestedFilename(), /^wisemoney-smoke-cycle-2026-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const reportPath = await reportDownload.path();
  assert.ok(reportPath, "cycle XLSX download has no local path");
  const reportBytes = await readFile(reportPath);
  assert.equal(reportBytes.subarray(0, 4).toString("binary"), "PK\u0003\u0004");

  await appPage.getByLabel("I confirm that I saved both files in a safe location.", { exact: true }).check();
  await appPage.getByLabel("Type RESET to confirm", { exact: true }).fill("RESET");
  await appPage.getByRole("button", { name: "Close and start again", exact: true }).click();
  await appPage.getByText("Smoke cycle 2026", { exact: true }).waitFor({ timeout: 90_000 });
  await appPage.getByText("Cycle actions", { exact: true }).locator("..").getByText("0", { exact: true }).waitFor();
  await appPage.screenshot({ path: `${outputDir}/cycle-archive-history.png`, fullPage: true });
  await appPage.getByRole("link", { name: "Home", exact: true }).click();
  await appPage.getByRole("heading", { name: "Your space is ready", exact: true }).waitFor({ timeout: 90_000 });

  assert.deepEqual(appErrors, [], `app runtime errors:\n${appErrors.join("\n")}`);
  await appContext.close();

  const response = await fetch(`${baseURL}/manifest.webmanifest`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/manifest\+json/);
  const manifest = await response.json();
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "maskable"));

  console.log(`PWA smoke test passed. Screenshots: ${outputDir}`);
} finally {
  await browser.close();
}
