// End-to-end check of the web screens in a real browser. Run: npm run e2e (after npm run build).
// Screenshots go to e2e-shots/ (uploaded by CI). Uses Chrome from the machine; no downloads.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 5199;
const OUT = new URL("../e2e-shots/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ["scripts/serve.mjs", String(PORT)], { stdio: "inherit" });
await new Promise((r) => setTimeout(r, 800));

const step = (msg) => console.log("PASS " + msg);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", args: ["--no-sandbox"] }).catch(() => chromium.launch({ args: ["--no-sandbox"] }));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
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
