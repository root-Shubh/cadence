import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HistoryStore } from "../data/history.ts";
import { MemoryStorage } from "../data/storage.ts";
import { collectDebugInfo } from "./debug.ts";

const counter = { available: true, permission: "granted" } as const;

describe("collectDebugInfo", () => {
  it("is all empty for a fresh app", () => {
    assert.deepEqual(collectDebugInfo(new MemoryStorage(), counter, null), {
      counter, lastReadAtMs: null, tracker: null, counts: { profiles: 0, historyDays: 0, routes: 0 }, storageChars: {},
    });
  });
  it("counts what is stored and sizes each key", () => {
    const s = new MemoryStorage();
    new HistoryStore(s).setSteps("2026-12-18", 5);
    s.set("cadence.stepTracker", JSON.stringify({ dateIso: "2026-12-18", steps: 5, lastValue: 9, bootTimeMs: 1 }));
    s.set("cadence.routes", "garbage");
    const info = collectDebugInfo(s, counter, 42);
    assert.equal(info.counts.historyDays, 1);
    assert.equal(info.counts.routes, 0, "corrupt data counts as nothing and does not throw");
    assert.equal(info.tracker?.steps, 5);
    assert.equal(info.lastReadAtMs, 42);
    assert.equal(info.storageChars["cadence.routes"], 7);
    assert.ok(info.storageChars["cadence.history"]! > 0);
  });
});
