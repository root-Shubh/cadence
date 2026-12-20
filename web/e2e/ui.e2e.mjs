// End-to-end check of the web screens in a real browser. Run: npm run e2e (after npm run build).
// Screenshots go to e2e-shots/ (uploaded by CI). Uses Chrome from the machine; no downloads.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const PORT = 5199;
const OUT = fileURLToPath(new URL("../e2e-shots/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["scripts/serve.mjs", String(PORT)], { stdio: "inherit" });
await new Promise((r) => setTimeout(r, 800));

const step = (msg) => console.log("PASS " + msg);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", args: ["--no-sandbox"] }).catch(() => chromium.launch({ args: ["--no-sandbox"] }));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.addInitScript(() => localStorage.setItem("cadence.onboarded", "1"));
  const pg = await ctx.newPage();
  const problems = [];
  pg.on("pageerror", (e) => problems.push(String(e)));
  pg.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  pg.on("dialog", (d) => d.accept());
  const text = (sel) => pg.innerText(sel);
  const shot = (name) => pg.screenshot({ path: OUT + name });

  await pg.goto(`http://127.0.0.1:${PORT}/`);
  await pg.waitForSelector("#steps-today");
  assert.equal(await text("#steps-today"), "0");
  assert.match(await text("main"), /Add your profile to see calories/);
  await shot("1-today-fresh.png"); step("fresh Today asks for a profile");

  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#profile-form");
  await pg.fill("[name=height]", "50");
  await pg.click("#profile-form button[type=submit]");
  await pg.waitForSelector(".errors");
  const errs = await text(".errors");
  for (const m of ["Height must be between 100 and 250 cm.", "Weight is required.", "Sex is required."]) assert.ok(errs.includes(m), m);
  await shot("2-profile-errors.png"); step("invalid profile shows every error");

  await pg.fill("[name=height]", "170"); await pg.fill("[name=weight]", "70"); await pg.fill("[name=age]", "30");
  await pg.selectOption("[name=sex]", "MALE");
  await pg.click("#profile-form button[type=submit]");
  await pg.waitForSelector("#notice");
  assert.equal(await text("#notice"), "Profile saved.");
  await pg.fill("#goals-form [name=daily]", "8,000");
  await pg.click("#goals-form button[type=submit]");
  await pg.waitForFunction(() => document.getElementById("notice")?.textContent === "Goals saved.");
  await pg.fill("#goals-form [name=weekly]", "abc");
  await pg.click("#goals-form button[type=submit]");
  await pg.waitForSelector(".errors");
  assert.match(await text(".errors"), /Weekly goal must be/);
  await pg.click("[data-action=sample]");
  await pg.waitForSelector("#notice");
  await shot("3-profile-filled.png"); step("profile and goals save; bad goal is rejected");

  await pg.reload();
  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#profile-form");
  assert.equal(await pg.inputValue("[name=height]"), "170");
  assert.equal(await pg.inputValue("#goals-form [name=daily]"), "8000");
  step("data survives a reload");

  await pg.click("[data-tab=today]");
  await pg.waitForSelector("#distance");
  const today = await text("main");
  assert.ok(today.includes("Calories") && today.includes("no step counter") && !today.includes("Add your profile"));
  await shot("4-today-with-profile.png"); step("Today shows calories and the no-counter notice");

  await pg.click("[data-tab=trend]");
  await pg.waitForSelector("#avg-steps");
  assert.equal(await pg.locator("rect.bar").count(), 7);
  const avg7 = await text("#avg-steps");
  assert.doesNotMatch(await text("#trend-stats"), /-0%/);
  await shot("5-trend-7.png");
  await pg.click("[data-days='30']");
  await pg.waitForSelector("#avg-steps");
  assert.equal(await pg.locator("rect.bar").count(), 30);
  await shot("6-trend-30.png"); step("Trend draws 7 and 30 days");

  // Interaction: hovering or focusing a day shows its steps; the arrow keys move between days.
  await pg.click("[data-days='7']");
  await pg.waitForSelector("#avg-steps");
  assert.match(await text("#trend-readout"), /Tap or hover/);
  await pg.hover(".hit >> nth=2");
  assert.match(await text("#trend-readout"), /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}: [\d,]+ steps/);
  const before = await text("#trend-readout");
  await pg.focus(".hit >> nth=2");
  await pg.keyboard.press("ArrowRight");
  assert.notEqual(await text("#trend-readout"), before);
  await shot("7b-trend-selected.png");
  assert.equal(await pg.locator("#weekday-strip .wd").count(), 7);
  await pg.click("#trend-table summary");
  assert.ok((await pg.locator("#trend-table tbody tr").count()) >= 7);
  step("trend: hover and keyboard readout, weekday strip, table view");

  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#profile-form");
  const [download] = await Promise.all([pg.waitForEvent("download"), pg.click("[data-action=export]")]);
  const file = OUT + "export.csv";
  await download.saveAs(file);
  const csv = readFileSync(file, "utf8");
  assert.match(download.suggestedFilename(), /^cadence-export-\d{4}-\d{2}-\d{2}\.csv$/);
  assert.ok(csv.startsWith("date,steps,distance_m,bmr_kcal,rmr_kcal,active_kcal,total_kcal\r\n"));
  assert.equal(csv.split("\r\n").length - 1, 31);
  step("export downloads a CSV with 30 days");

  await pg.click("[data-action=clear-history]");
  await pg.waitForSelector("#notice");
  await pg.click("[data-tab=trend]");
  await pg.waitForSelector("#trend-stats");
  assert.match(await text("#trend-stats"), /No step history/);
  await shot("7-trend-empty.png");
  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#import-file", { state: "attached" });
  await pg.setInputFiles("#import-file", file);
  await pg.waitForSelector("#import-result");
  assert.match(await text("#import-result"), /Imported 30 day\(s\); skipped 0\./);
  await pg.click("[data-tab=trend]");
  await pg.waitForSelector("#avg-steps");
  await pg.click("[data-days='7']"); // the 30-day window was still selected
  await pg.waitForSelector("#avg-steps");
  assert.equal(await text("#avg-steps"), avg7);
  step("delete then import restores the same 7-day average (" + avg7 + ")");

  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#new-name");
  await pg.fill("#new-name", "<img src=x onerror=alert(1)>");
  await pg.click("[data-action=add-profile]");
  await pg.waitForSelector("#notice");
  assert.equal(await pg.locator("#profile-select option").count(), 2);
  assert.equal(await pg.locator("main img").count(), 0);
  await pg.selectOption("#profile-select", "default");
  await pg.waitForSelector("#profile-form");
  assert.equal(await pg.inputValue("[name=height]"), "170");
  await shot("8-profile-two.png"); step("second profile; names are shown as text; switching works");

  // Appearance: the choice is applied, saved and survives a reload.
  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#appearance");
  await pg.click("[data-theme=light]");
  assert.equal(await pg.getAttribute("html", "data-theme"), "light");
  await pg.reload();
  await pg.waitForSelector("#steps-today, #profile-form, #avg-steps, main");
  assert.equal(await pg.getAttribute("html", "data-theme"), "light");
  await pg.click("[data-tab=profile]");
  await pg.click("[data-theme=system]");
  assert.equal(await pg.getAttribute("html", "data-theme"), null);
  step("appearance: light is applied and kept after a reload, device setting removes it");

  // Route recording with an emulated GPS (a real browser geolocation path).
  await ctx.grantPermissions(["geolocation"]);
  const at = (lat, accuracy = 5) => ctx.setGeolocation({ latitude: lat, longitude: 72.8, accuracy });
  await at(19.0);
  await pg.click("[data-tab=route]");
  await pg.waitForSelector("#route-start");
  assert.match(await text("#no-routes"), /No saved routes/);
  await pg.click("#route-start");
  await pg.waitForSelector("#route-stop");
  await pg.waitForFunction(() => document.getElementById("route-points")?.textContent === "1");
  await pg.waitForTimeout(2200);
  await at(19.0001); // about 11 m north
  await pg.waitForFunction(() => document.getElementById("route-points")?.textContent === "2");
  await pg.waitForTimeout(2200);
  await at(19.0002);
  await pg.waitForFunction(() => document.getElementById("route-points")?.textContent === "3");
  await pg.waitForTimeout(1200);
  await at(19.00021); // 1 m of drift: ignored
  await pg.waitForFunction(() => /1 ignored/.test(document.getElementById("screen-route")?.textContent ?? ""));
  await pg.waitForTimeout(1200);
  await at(19.0003, 200); // too inaccurate: ignored
  await pg.waitForFunction(() => /2 ignored/.test(document.getElementById("screen-route")?.textContent ?? ""));
  assert.equal(await text("#route-distance"), "22 m");
  await shot("12-route-recording.png");
  await pg.click("#route-stop");
  await pg.waitForSelector("#route-message");
  assert.equal(await text("#route-message"), "Route saved.");
  assert.equal(await pg.locator(".route").count(), 1);
  assert.match(await text(".route"), /22 m in 0:0[4-9]/);
  await shot("13-route-saved.png");
  const [gpx] = await Promise.all([pg.waitForEvent("download"), pg.click("[data-action=export-route]")]);
  await gpx.saveAs(OUT + "route.gpx");
  const gpxText = readFileSync(OUT + "route.gpx", "utf8");
  assert.match(gpx.suggestedFilename(), /^cadence-route-\d{4}-\d{2}-\d{2}\.gpx$/);
  assert.equal((gpxText.match(/<trkpt /g) ?? []).length, 3);
  // Stopping with almost nothing recorded saves nothing.
  await at(19.0);
  await pg.click("#route-start");
  await pg.waitForSelector("#route-stop");
  await pg.waitForFunction(() => document.getElementById("route-points")?.textContent === "1");
  await pg.click("#route-stop");
  await pg.waitForFunction(() => /Not enough movement/.test(document.getElementById("route-message")?.textContent ?? ""));
  assert.equal(await pg.locator(".route").count(), 1);
  await pg.click("[data-action=delete-route]");
  await pg.waitForSelector("#no-routes");
  step("route: record with GPS, jitter and inaccurate fixes ignored, save, GPX export, short route not saved, delete");

  // First run: the flow is shown once, saves a profile and a goal, and never comes back.
  const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const fp = await fresh.newPage();
  await fp.goto(`http://127.0.0.1:${PORT}/`);
  await fp.waitForSelector("#onboarding");
  assert.match(await fp.innerText("#onboarding"), /Your data stays on this device/);
  await fp.screenshot({ path: OUT + "15-onboarding-welcome.png" });
  await fp.click("#onboarding-start");
  await fp.waitForSelector("#onboarding-profile");
  await fp.click("#onboarding-profile button[type=submit]");
  await fp.waitForSelector("#onboarding-profile .errors");
  await fp.fill("[name=height]", "170");
  await fp.fill("[name=weight]", "70");
  await fp.fill("[name=age]", "30");
  await fp.selectOption("[name=sex]", "MALE");
  await fp.screenshot({ path: OUT + "16-onboarding-profile.png" });
  await fp.click("#onboarding-profile button[type=submit]");
  await fp.waitForSelector("#onboarding-goal");
  await fp.fill("#onboarding-goal-input", "0");
  await fp.click("#onboarding-finish");
  await fp.waitForSelector("#onboarding-goal .errors");
  await fp.click(".chip >> text=10,000");
  await fp.screenshot({ path: OUT + "17-onboarding-goal.png" });
  await fp.click("#onboarding-finish");
  await fp.waitForSelector("#steps-today");
  assert.match(await fp.innerText("main"), /10,000/);
  assert.match(await fp.innerText("main"), /Calories/);
  await fp.reload();
  await fp.waitForSelector("#steps-today");
  assert.equal(await fp.locator("#onboarding").count(), 0);
  await fresh.close();
  // Skipping goes straight to the app and is remembered too.
  const skipper = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const sp = await skipper.newPage();
  await sp.goto(`http://127.0.0.1:${PORT}/`);
  await sp.click("#onboarding-skip");
  await sp.waitForSelector("#steps-today");
  await sp.reload();
  await sp.waitForSelector("#steps-today");
  assert.equal(await sp.locator("#onboarding").count(), 0);
  await skipper.close();
  step("onboarding: shown once, validates, saves profile and goal, can be skipped, never returns");

  // A denied location is explained in words.
  const denied = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await denied.addInitScript(() => localStorage.setItem("cadence.onboarded", "1"));
  const dp = await denied.newPage();
  await dp.goto(`http://127.0.0.1:${PORT}/`);
  await dp.click("[data-tab=route]");
  await dp.waitForSelector("#route-start");
  await dp.click("#route-start");
  await dp.waitForSelector("#route-message", { timeout: 8000 }).catch(() => {});
  await dp.waitForFunction(() => /blocked|not available|too long|Could not/.test(document.getElementById("screen-route")?.textContent ?? ""), null, { timeout: 8000 });
  await denied.close();
  step("route: denied location is explained");

  // Debug panel.
  await pg.click("[data-tab=profile]");
  await pg.waitForSelector("#debug-panel");
  await pg.click("#debug-panel summary");
  const dbg = await text("#debug-panel");
  assert.match(dbg, /Step counter\s+not available/);
  assert.match(dbg, /Profiles\s+2/);
  assert.match(dbg, /Days of history\s+30/);
  assert.match(dbg, /cadence\.history\s+[\d,]+ characters/);
  await shot("14-debug-panel.png");
  step("debug panel shows counter state and what is stored");

  // A phone: Capacitor injects window.Capacitor with the native StepCounter plugin.
  const phone = await ctx.newPage();
  const phoneProblems = [];
  phone.on("pageerror", (e) => phoneProblems.push(String(e)));
  phone.on("console", (m) => m.type() === "error" && phoneProblems.push(m.text()));
  await phone.addInitScript(() => {
    // The Android service keeps its data when the app restarts, so the fake uses sessionStorage.
    const saved = (k, v) => (v === undefined ? JSON.parse(sessionStorage.getItem(k) ?? "null") : sessionStorage.setItem(k, JSON.stringify(v)));
    const today = () => {
      const d = new Date();
      return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
    };
    const state = {
      starts: 0,
      get steps() { return saved("fakeSteps") ?? 0; },
      set steps(v) { saved("fakeSteps", v); },
      recording: false,
      fixes: [],
    };
    window.__fake = state;
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      registerPlugin: () => ({
        isAvailable: async () => ({ available: true }),
        checkPermission: async () => ({ status: saved("fakePerm") ?? "prompt" }),
        requestPermission: async () => { saved("fakePerm", "granted"); return { status: "granted" }; },
        start: async () => { state.starts++; saved("fakeCounting", true); },
        stop: async () => { saved("fakeCounting", false); },
        readRaw: async () => ({
          mode: "service",
          counting: saved("fakeCounting") ?? false,
          days: [{ dateIso: today(), steps: state.steps, slots: state.steps ? [[96, state.steps]] : [] }],
        }),
        setGoals: async (g) => { window.__goals = g; },
        clearSteps: async () => { state.steps = 0; },
        startRoute: async () => { state.recording = true; state.fixes = []; },
        readRoute: async ({ from }) => ({ recording: state.recording, fixes: state.fixes.slice(from) }),
        stopRoute: async () => { state.recording = false; },
      }),
    };
  });
  await phone.bringToFront(); // a hidden tab deliberately stops refreshing
  await phone.goto(`http://127.0.0.1:${PORT}/`);
  await phone.waitForSelector("#permission-notice");
  assert.doesNotMatch(await phone.innerText("main"), /no step counter/);
  await phone.screenshot({ path: OUT + "10-phone-permission.png" });
  await phone.click("[data-action=allow-steps]");
  await phone.waitForSelector("#permission-notice", { state: "detached" });
  assert.equal(await phone.evaluate(() => window.__fake.starts), 1);
  await phone.evaluate(() => { window.__fake.steps = 1234; });
  await phone.waitForFunction(() => document.getElementById("steps-today")?.textContent === "1,234", null, { timeout: 8000 });
  await phone.screenshot({ path: OUT + "11-phone-counting.png" });
  assert.equal(await phone.evaluate(() => window.__goals.daily), 8000); // the goal reaches the widgets
  await phone.click("[data-action=counting]");
  await phone.waitForFunction(() => document.querySelector("[data-action=counting]")?.textContent === "Start counting");
  await phone.click("[data-action=counting]");
  await phone.waitForFunction(() => document.querySelector("[data-action=counting]")?.textContent === "Stop counting");
  await phone.reload();
  await phone.waitForSelector("#steps-today");
  assert.equal(await phone.innerText("#steps-today"), "1,234"); // survives a restart
  step("phone: permission, background counting, start and stop");

  await phone.click("[data-tab=pattern]");
  await phone.waitForSelector("#screen-pattern .chart");
  assert.match(await phone.innerText("#screen-pattern"), /08:00 to 08:05[\s\S]*1,234 steps/);
  await phone.screenshot({ path: OUT + "12-phone-pattern.png" });
  step("pattern: hours, walks and the week grid");

  await phone.click("[data-tab=route]");
  await phone.click("#route-start");
  await phone.evaluate(() => {
    const t = Date.now();
    window.__fake.fixes.push([51.5, -0.1, t, 5], [51.5005, -0.1, t + 30000, 5], [51.501, -0.099, t + 60000, 5]);
  });
  await phone.waitForSelector("#screen-route .route-map", { timeout: 8000 });
  await phone.click("#route-stop");
  await phone.waitForFunction(() => document.getElementById("route-message")?.textContent === "Route saved.");
  assert.equal(await phone.locator("li.route .route-map").count() >= 1, true);
  await phone.screenshot({ path: OUT + "13-phone-route.png" });
  step("route: the service's fixes are drawn and saved");

  await phone.click("[data-tab=profile]");
  await phone.click("[data-action=calibrate-start]");
  await phone.waitForSelector("[data-action=calibrate-finish]");
  await phone.evaluate(() => {
    const t = Date.now();
    window.__fake.fixes.push([51.5, -0.1, t, 5], [51.5009, -0.1, t + 90000, 5]); // about 100 m
    window.__fake.steps += 133;
  });
  await phone.waitForTimeout(2500);
  await phone.click("[data-action=calibrate-finish]");
  await phone.waitForSelector("#calibration-message");
  assert.match(await phone.innerText("#calibration-message"), /Saved a stride of 75 cm/);
  assert.deepEqual(phoneProblems, []);
  step("calibration: stride from a measured walk");
  await phone.close();

  await pg.emulateMedia({ colorScheme: "dark" });
  await pg.click("[data-tab=today]");
  await pg.waitForSelector("#distance");
  await shot("9-today-dark.png");
  assert.deepEqual(problems, []);
  step("no console or page errors");
} finally {
  await browser?.close();
  server.kill();
}
