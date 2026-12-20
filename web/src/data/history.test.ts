import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HistoryStore, decodeHistory } from "./history.ts";
import { MemoryStorage } from "./storage.ts";

describe("HistoryStore", () => {
  it("starts empty, sets and replaces a day, and sorts by date", () => {
    const store = new HistoryStore(new MemoryStorage());
    assert.deepEqual(store.list(), []);
    store.setSteps("2026-12-02", 20);
    store.setSteps("2026-12-01", 10);
    store.setSteps("2026-12-02", 25);
    assert.deepEqual(store.list(), [
      { dateIso: "2026-12-01", steps: 10 },
      { dateIso: "2026-12-02", steps: 25 },
    ]);
  });
  it("rejects bad dates and counts", () => {
    const store = new HistoryStore(new MemoryStorage());
    assert.throws(() => store.setSteps("2026-02-30", 1), /Invalid date/);
    assert.throws(() => store.setSteps("2026-02-01", -1), /whole number/);
    assert.throws(() => store.setSteps("2026-02-01", 1.5), /whole number/);
    assert.deepEqual(store.list(), []);
  });
  it("corrupt storage reads as empty; bad entries are dropped", () => {
    assert.deepEqual(decodeHistory("{{"), []);
    assert.deepEqual(decodeHistory('{"a":1}'), []);
    assert.deepEqual(
      decodeHistory(JSON.stringify([{ dateIso: "2026-01-01", steps: 5 }, { dateIso: "x", steps: 1 }, { dateIso: "2026-01-02", steps: -1 }, null, { dateIso: "2026-01-03", steps: "9" }])),
      [{ dateIso: "2026-01-01", steps: 5 }],
    );
  });
  it("clear empties it", () => {
    const store = new HistoryStore(new MemoryStorage());
    store.setSteps("2026-01-01", 1);
    store.clear();
    assert.deepEqual(store.list(), []);
  });
});

describe("replaceAll", () => {
  it("stores sorted, de-duplicated, valid days only", () => {
    const store = new HistoryStore(new MemoryStorage());
    store.replaceAll([
      { dateIso: "2026-01-02", steps: 2 },
      { dateIso: "2026-01-01", steps: 1 },
      { dateIso: "2026-01-02", steps: 3 },
      { dateIso: "bad", steps: 9 },
    ]);
    assert.deepEqual(store.list(), [{ dateIso: "2026-01-01", steps: 1 }, { dateIso: "2026-01-02", steps: 3 }]);
  });
});
