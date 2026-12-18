import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { escapeHtml, formatCount, goalPercent, localIsoDate, progressFraction } from "./format.ts";

describe("format", () => {
  it("formatCount groups thousands", () => {
    assert.equal(formatCount(0), "0");
    assert.equal(formatCount(999), "999");
    assert.equal(formatCount(1000), "1,000");
    assert.equal(formatCount(1234567), "1,234,567");
  });
  it("goalPercent is whole, uncapped, and null without a goal", () => {
    assert.equal(goalPercent(5000, 10000), 50);
    assert.equal(goalPercent(12000, 10000), 120);
    assert.equal(goalPercent(9999, 10000), 99);
    assert.equal(goalPercent(1, null), null);
    assert.equal(goalPercent(1, 0), null);
  });
  it("progressFraction is clamped", () => {
    assert.equal(progressFraction(5, 10), 0.5);
    assert.equal(progressFraction(50, 10), 1);
    assert.equal(progressFraction(5, 0), 0);
  });
  it("escapeHtml neutralises markup", () => {
    assert.equal(escapeHtml(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  });
  it("localIsoDate pads", () => assert.equal(localIsoDate(new Date(2026, 0, 5)), "2026-01-05"));
});

import { formatDistance, formatDuration, formatStart } from "./format.ts";
describe("distance, duration, start", () => {
  it("formatDistance", () => {
    assert.equal(formatDistance(0), "0 m");
    assert.equal(formatDistance(849.6), "850 m");
    assert.equal(formatDistance(999.4), "999 m");
    assert.equal(formatDistance(1000), "1.00 km");
    assert.equal(formatDistance(12_345), "12.35 km");
    assert.equal(formatDistance(NaN), "0 m");
    assert.equal(formatDistance(-5), "0 m");
  });
  it("formatDuration", () => {
    assert.equal(formatDuration(0), "0:00");
    assert.equal(formatDuration(65_000), "1:05");
    assert.equal(formatDuration(3_599_999), "59:59");
    assert.equal(formatDuration(3_725_000), "1:02:05");
    assert.equal(formatDuration(-1), "0:00");
  });
  it("formatStart uses local time", () => assert.equal(formatStart(new Date(2026, 11, 9, 6, 5).getTime()), "9 Dec 2026, 06:05"));
});
