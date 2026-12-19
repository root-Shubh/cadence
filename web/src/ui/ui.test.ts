import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryStorage } from "../data/storage.ts";
import { exportCsv, importCsv, loadSampleData, parseNumberField, saveGoals, saveProfile } from "./actions.ts";
import { percentLabel } from "./format.ts";

const today = "2026-12-18";
const good = { height: "170", weight: "70", age: "30", sex: "MALE", stride: "" };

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
