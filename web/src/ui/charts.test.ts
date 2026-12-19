import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DayPoint } from "../domain/trend.ts";
import { compactCount, dayMonth, labelIndexes, layoutBars, longDay, niceScale, roundedTopBar, shortDay, tickValues, weekdayAverages, yOf, type Plot } from "./charts.ts";

const day = (dateIso: string, steps: number, missing = false): DayPoint => ({ dateIso, steps, totalKcal: 0, missing });
const plot: Plot = { width: 340, height: 220, left: 36, right: 8, top: 12, bottom: 28 };

describe("niceScale", () => {
  it("rounds the top of the scale up to a round number", () => {
    assert.deepEqual(niceScale(9120), { max: 10000, step: 2500 });
    assert.deepEqual(niceScale(12345), { max: 15000, step: 5000 });
    assert.deepEqual(niceScale(800), { max: 800, step: 200 });
    assert.deepEqual(niceScale(850), { max: 1000, step: 250 });
  });
  it("never returns a zero scale", () => {
    assert.ok(niceScale(0).max > 0);
    assert.ok(niceScale(Number.NaN).max > 0);
    assert.ok(niceScale(-5).max > 0);
  });
  it("ticks start at zero and end at the maximum", () => {
    const { max, step } = niceScale(9120);
    assert.deepEqual(tickValues(max, step), [0, 2500, 5000, 7500, 10000]);
  });
});

describe("labels", () => {
  it("compactCount", () => {
    assert.equal(compactCount(0), "0");
    assert.equal(compactCount(800), "800");
    assert.equal(compactCount(2500), "2.5k");
    assert.equal(compactCount(12000), "12k");
  });
  it("weekday names do not depend on the device time zone", () => {
    assert.equal(shortDay("2026-12-19"), "Sat");
    assert.equal(shortDay("2026-12-21"), "Mon");
    assert.equal(longDay("2026-12-17"), "Thu 17 Dec");
    assert.equal(dayMonth("2026-12-07"), "7/12");
  });
  it("labelIndexes: every bar for a week, about five for a month, always the last", () => {
    assert.deepEqual(labelIndexes(7), [0, 1, 2, 3, 4, 5, 6]);
    const month = labelIndexes(30);
    assert.equal(month.at(-1), 29);
    assert.ok(month.length >= 4 && month.length <= 6, String(month.length));
    assert.deepEqual(month, [...month].sort((a, b) => a - b));
  });
});

describe("layoutBars", () => {
  const series = [day("2026-12-13", 5000), day("2026-12-14", 10000), day("2026-12-15", 0, true), day("2026-12-16", 0)];
  const bars = layoutBars(series, plot, 10000);
  it("a bar is as tall as its share of the scale and sits on the baseline", () => {
    const innerH = plot.height - plot.top - plot.bottom;
    assert.equal(bars[1]!.h, innerH);
    assert.equal(bars[1]!.y, plot.top);
    assert.ok(Math.abs(bars[0]!.h - innerH / 2) < 1e-9);
    assert.ok(Math.abs(bars[0]!.y + bars[0]!.h - (plot.top + innerH)) < 1e-9);
  });
  it("missing days and zero-step days have no height", () => {
    assert.equal(bars[2]!.h, 0);
    assert.equal(bars[3]!.h, 0);
  });
  it("bars stay inside the plot, in order, and the hit column is at least as wide as the bar", () => {
    for (const [i, b] of bars.entries()) {
      assert.ok(b.x >= plot.left && b.x + b.w <= plot.width - plot.right, `bar ${i}`);
      assert.ok(b.slotW >= b.w);
      if (i > 0) assert.ok(b.x > bars[i - 1]!.x);
    }
  });
  it("a day with a few steps is still visible", () => {
    assert.ok(layoutBars([day("2026-12-13", 3)], plot, 100000)[0]!.h >= 2);
  });
  it("yOf clamps to the plot", () => {
    assert.equal(yOf(20000, plot, 10000), plot.top);
    assert.equal(yOf(-1, plot, 10000), plot.height - plot.bottom);
  });
});

describe("roundedTopBar", () => {
  it("draws a closed path and nothing for an empty bar", () => {
    assert.match(roundedTopBar(10, 20, 12, 40), /^M10,60V24Q10,20 14,20H18Q22,20 22,24V60Z$/);
    assert.equal(roundedTopBar(10, 20, 12, 0), "");
  });
  it("the corner never exceeds half the width or the height", () => {
    assert.match(roundedTopBar(0, 0, 4, 40), /Q0,0 2,0/);
    assert.match(roundedTopBar(0, 0, 40, 2), /V2Q0,0 2,0/);
  });
});

describe("weekdayAverages", () => {
  it("averages over days with data, Monday first, and leaves empty weekdays null", () => {
    const series = [day("2026-12-14", 6000), day("2026-12-21", 10000), day("2026-12-15", 0, true), day("2026-12-19", 4000)];
    const avgs = weekdayAverages(series);
    assert.deepEqual(avgs.map((a) => a.label), ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    assert.equal(avgs[0]!.avg, 8000);
    assert.equal(avgs[0]!.days, 2);
    assert.equal(avgs[1]!.avg, null, "a missing day is not a zero");
    assert.equal(avgs[5]!.avg, 4000);
    assert.equal(avgs[6]!.avg, null);
  });
});
