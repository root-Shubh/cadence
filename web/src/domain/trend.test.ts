import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeTrend, type DailyRecord } from "./trend.ts";

// Ported from TrendTest.kt.
const end = "2026-11-18";
const close = (actual: number | null, expected: number) => {
  assert.ok(actual !== null && Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);
};
const day = (dateIso: string, steps: number, totalKcal: number): DailyRecord => ({
  dateIso,
  steps,
  totalKcal,
});

describe("trend", () => {
  it("seven-day window with missing days", () => {
    const t = computeTrend(
      [
        day("2026-11-12", 1000, 2000),
        day("2026-11-14", 3000, 2200),
        day("2026-11-18", 5000, 2400),
        day("2026-11-05", 2000, 1900),
      ],
      end,
      7,
    );
    assert.equal(t.series.length, 7);
    assert.equal(t.series[0]!.dateIso, "2026-11-12");
    assert.equal(t.series[6]!.dateIso, "2026-11-18");
    assert.equal(t.series.filter((p) => p.missing).length, 4);
    const missing = t.series.find((p) => p.dateIso === "2026-11-13")!;
    assert.deepEqual([missing.missing, missing.steps, missing.totalKcal], [true, 0, 0]);
    assert.equal(t.series.find((p) => p.dateIso === "2026-11-14")!.missing, false);
    close(t.avgSteps, 3000);
    close(t.avgKcal, 2200);
    assert.equal(t.totalSteps, 9000);
    close(t.percentChangeSteps, 50);
  });

  it("empty history does not crash", () => {
    const t = computeTrend([], end, 7);
    assert.equal(t.series.length, 7);
    assert.ok(t.series.every((p) => p.missing && p.steps === 0));
    assert.equal(t.avgSteps, null);
    assert.equal(t.avgKcal, null);
    assert.equal(t.totalSteps, 0);
    assert.equal(t.percentChangeSteps, null);
  });

  it("a previous window with no data gives a null percent change", () => {
    const t = computeTrend([day("2026-11-18", 4000, 2100)], end, 7);
    close(t.avgSteps, 4000);
    assert.equal(t.percentChangeSteps, null);
  });

  it("thirty-day window", () => {
    const t = computeTrend(
      [day("2026-10-19", 1000, 1800), day("2026-10-20", 1000, 1800), day("2026-11-18", 3000, 2300)],
      end,
      30,
    );
    assert.equal(t.series.length, 30);
    assert.equal(t.series[0]!.dateIso, "2026-10-20");
    assert.equal(t.series[29]!.dateIso, "2026-11-18");
    assert.equal(t.series.filter((p) => p.missing).length, 28);
    close(t.avgSteps, 2000);
    close(t.avgKcal, 2050);
    assert.equal(t.totalSteps, 4000);
    close(t.percentChangeSteps, 100);
  });

  it("the last record for a date wins", () => {
    const t = computeTrend([day("2026-11-18", 1, 1), day("2026-11-18", 9, 9)], end, 1);
    assert.equal(t.totalSteps, 9);
  });

  it("steps across a month change and a leap day without drifting", () => {
    const t = computeTrend([], "2028-03-01", 3);
    assert.deepEqual(
      t.series.map((p) => p.dateIso),
      ["2028-02-28", "2028-02-29", "2028-03-01"],
    );
  });

  it("a non-positive window throws", () => {
    assert.throws(() => computeTrend([], end, 0), RangeError);
  });
});
