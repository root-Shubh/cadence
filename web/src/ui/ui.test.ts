import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryStorage } from "../data/storage.ts";
import { createUnsupportedStepCounter, type StepCounterPlugin } from "../platform/stepCounter.ts";
import { exportCsv, importCsv, loadSampleData, parseNumberField, saveGoals, saveProfile } from "./actions.ts";
import { loadModel } from "./model.ts";
import { EMPTY_FORM, percentLabel, renderProfile, renderToday, renderTrend } from "./screens.ts";

const today = "2026-12-18";
const good = { height: "170", weight: "70", age: "30", sex: "MALE", stride: "" };
const web = createUnsupportedStepCounter();
const phone = (steps: number): StepCounterPlugin => ({
  ...web,
  isAvailable: async () => ({ available: true }),
  checkPermission: async () => ({ status: "granted" }),
  readToday: async () => ({ stepsToday: steps, readAtMs: 0 }),
});

describe("form actions", () => {
  it("parseNumberField", () => {
    assert.equal(parseNumberField(" "), null);
    assert.equal(parseNumberField(" 170.5 "), 170.5);
    assert.ok(Number.isNaN(parseNumberField("17o")!));
    assert.ok(Number.isNaN(parseNumberField("1e3")!));
  });
  it("saveProfile saves valid data and reports every problem otherwise", () => {
    const s = new MemoryStorage();
    assert.equal(saveProfile(s, { ...good, height: "", sex: "" }).length, 2);
    assert.equal(s.get("cadence.profiles"), null, "nothing saved on error");
    assert.equal(saveProfile(s, { ...good, age: "30.5" }).length, 1);
    assert.equal(saveProfile(s, { ...good, height: "abc" }).length, 1);
    assert.deepEqual(saveProfile(s, good), []);
    assert.ok(s.get("cadence.profiles"));
  });
  it("saveGoals", () => {
    const s = new MemoryStorage();
    assert.deepEqual(saveGoals(s, { daily: "8,000", weekly: "", monthly: "300000" }), []);
    assert.equal(saveGoals(s, { daily: "0", weekly: "x", monthly: "" }).length, 2);
    assert.equal(s.get("cadence.goal.daily"), "8000", "bad input saves nothing");
  });
  it("import merges, skips bad rows, and leaves history alone on a wrong header", () => {
    const s = new MemoryStorage();
    loadSampleData(s, today);
    const header = "date,steps,distance_m,bmr_kcal,rmr_kcal,active_kcal,total_kcal";
    const r = importCsv(s, `${header}\r\n2026-12-17,111,0,0,0,0,0\r\n2026-12-16,x,0,0,0,0,0\r\n`);
    assert.equal(r.rows.length, 1);
    assert.equal(r.errors.length, 1);
    const before = s.get("cadence.history");
    assert.equal(importCsv(s, "nope\r\n1,2").rows.length, 0);
    assert.equal(s.get("cadence.history"), before);
    assert.match(before!, /"2026-12-17","steps":111|"dateIso":"2026-12-17","steps":111/);
  });
  it("export then import round trips the steps", () => {
    const a = new MemoryStorage();
    saveProfile(a, good);
    loadSampleData(a, today);
    const { name, text } = exportCsv(a, today);
    assert.equal(name, "cadence-export-2026-12-18.csv");
    const b = new MemoryStorage();
    assert.equal(importCsv(b, text).errors.length, 0);
    assert.equal(b.get("cadence.history"), a.get("cadence.history"));
  });
});

describe("percentLabel", () => {
  it("signs and rounds", () => {
    assert.equal(percentLabel(12.4), "+12%");
    assert.equal(percentLabel(-8.6), "-9%");
    assert.equal(percentLabel(-0.3), "0%");
    assert.equal(percentLabel(0.4), "0%");
    assert.equal(percentLabel(0), "0%");
  });
});

describe("screens", () => {
  it("fresh app: Today asks for a profile and a goal, and says counting is unavailable", async () => {
    const m = await loadModel(new MemoryStorage(), web, today);
    const html = renderToday(m);
    assert.match(html, /Add your profile to see calories/);
    assert.match(html, /Set a daily goal in Profile/);
    assert.match(html, /no step counter/);
    assert.match(html, /id="distance">-</);
  });
  it("with a phone counter, profile and goal, Today shows steps, distance and calories", async () => {
    const s = new MemoryStorage();
    saveProfile(s, good);
    saveGoals(s, { daily: "10000", weekly: "", monthly: "" });
    const m = await loadModel(s, phone(5000), today);
    const html = renderToday(m);
    assert.match(html, /id="steps-today">5,000</);
    assert.match(html, /5,000 of 10,000 steps today \(50%\)/);
    assert.match(html, /id="distance">3\.53 km</); // 5000 steps * 70.55 cm = 3527.5 m
    assert.match(html, /BMR kcal/);
    assert.doesNotMatch(html, /no step counter/);
  });
  it("Trend: empty state, then sample data with an average", async () => {
    const s = new MemoryStorage();
    assert.match(renderTrend(await loadModel(s, web, today), 7), /No step history/);
    loadSampleData(s, today);
    const html = renderTrend(await loadModel(s, web, today), 7);
    assert.match(html, /steps a day on average/);
    assert.equal((html.match(/<rect /g) ?? []).length, 7);
    assert.equal((renderTrend(await loadModel(s, web, today), 30).match(/<rect /g) ?? []).length, 30);
  });
  it("Profile escapes names and errors", async () => {
    const s = new MemoryStorage();
    const { ProfileStore } = await import("../data/profiles.ts");
    new ProfileStore(s).addProfile('<script>alert(1)</script>');
    const html = renderProfile(await loadModel(s, web, today), { ...EMPTY_FORM, errors: ["<b>x</b>"] });
    assert.doesNotMatch(html, /<script>|<b>x/);
    assert.match(html, /&lt;script&gt;/);
  });
  it("a corrupt profile store shows the empty Profile screen, not a crash", async () => {
    const s = new MemoryStorage();
    s.set("cadence.profiles", "garbage");
    assert.match(renderProfile(await loadModel(s, web, today), EMPTY_FORM), /No profile yet/);
  });
});
