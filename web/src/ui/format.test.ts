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
