import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyReading, decodeTracker, type TrackerState } from "./dayTracker.ts";

const D1 = "2026-12-18", D2 = "2026-12-19", BOOT = 1_000_000;
const read = (value: number, bootTimeMs = BOOT) => ({ value, bootTimeMs });

describe("applyReading", () => {
  it("first reading starts at zero (earlier steps are unknown)", () => {
    const r = applyReading(null, read(5000), D1);
    assert.equal(r.stepsToday, 0);
    assert.deepEqual(r.state, { dateIso: D1, steps: 0, lastValue: 5000, bootTimeMs: BOOT });
  });
  it("counts growth within a day, with boot-time wobble", () => {
    let s = applyReading(null, read(5000), D1).state;
    s = applyReading(s, read(5120, BOOT + 15), D1).state;
    const r = applyReading(s, read(5300, BOOT - 40), D1);
    assert.equal(r.stepsToday, 300);
    assert.equal(r.finishedDay, null);
  });
  it("same value again adds nothing", () => {
    const s = applyReading(null, read(10), D1).state;
    assert.equal(applyReading(s, read(10), D1).stepsToday, 0);
  });
  it("a reboot restarts the sensor: the new value counts in full and today's total keeps what was there", () => {
    let s = applyReading(null, read(8000), D1).state;
    s = applyReading(s, read(8400), D1).state; // 400
    const r = applyReading(s, read(250, BOOT + 3_600_000), D1);
    assert.equal(r.stepsToday, 650);
  });
  it("a value that shrinks without a boot change is treated as a restart, not a negative day", () => {
    let s = applyReading(null, read(900), D1).state;
    s = applyReading(s, read(950), D1).state;
    assert.equal(applyReading(s, read(20), D1).stepsToday, 70);
  });
  it("day rollover credits the gap to the finished day and starts today at zero", () => {
    let s = applyReading(null, read(1000), D1).state;
    s = applyReading(s, read(1500), D1).state;
    const r = applyReading(s, read(1560), D2);
    assert.deepEqual(r.finishedDay, { dateIso: D1, steps: 560 });
    assert.equal(r.stepsToday, 0);
    assert.equal(r.state.dateIso, D2);
    assert.equal(applyReading(r.state, read(1600), D2).stepsToday, 40);
  });
  it("several days skipped still finishes only the last saved day", () => {
    const s = applyReading(null, read(0), D1).state;
    const r = applyReading(s, read(100), "2026-12-25");
    assert.deepEqual(r.finishedDay, { dateIso: D1, steps: 100 });
  });
  it("a clock that goes backwards keeps counting on the saved day, today shows 0, nothing finishes", () => {
    const s = applyReading(applyReading(null, read(100), D2).state, read(150), D2).state;
    const r = applyReading(s, read(180), D1);
    assert.equal(r.finishedDay, null);
    assert.equal(r.state.dateIso, D2);
    assert.equal(r.state.steps, 80);
    assert.equal(r.stepsToday, 0);
  });
  it("garbage readings never change the count", () => {
    const s = applyReading(applyReading(null, read(100), D1).state, read(160), D1).state;
    for (const bad of [NaN, -5, Infinity]) {
      const r = applyReading(s, read(bad), D1);
      assert.equal(r.stepsToday, 60);
      assert.deepEqual(r.state, s);
    }
    assert.equal(applyReading(null, read(NaN), D1).stepsToday, 0);
  });
});

describe("decodeTracker", () => {
  const good: TrackerState = { dateIso: D1, steps: 5, lastValue: 10, bootTimeMs: 1 };
  it("round trips", () => assert.deepEqual(decodeTracker(JSON.stringify(good)), good));
  it("rejects anything else", () => {
    for (const raw of [null, "", "x", "[]", "{}", JSON.stringify({ ...good, steps: -1 }), JSON.stringify({ ...good, steps: 1.5 }), JSON.stringify({ ...good, dateIso: "today" }), JSON.stringify({ ...good, lastValue: "9" })]) {
      assert.equal(decodeTracker(raw), null, String(raw));
    }
  });
});
