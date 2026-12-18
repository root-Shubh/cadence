import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HistoryStore } from "../data/history.ts";
import { MemoryStorage } from "../data/storage.ts";
import { createNativeStepCounter, selectStepCounter, type NativeStepSource, type RawReading } from "./nativeSteps.ts";
import type { StepPermission } from "./stepCounter.ts";

interface Fake { permission: StepPermission; raw: RawReading | Error; calls: string[]; source: NativeStepSource }

function fakeSource(init: { permission?: StepPermission; raw?: RawReading | Error } = {}) {
  const calls: string[] = [];
  const s: Fake = {
    permission: init.permission ?? "prompt",
    raw: init.raw ?? { mode: "sinceBoot", value: 0, bootTimeMs: 1 },
    calls,
    source: {
      isAvailable: async () => ({ available: true }),
      checkPermission: async () => ({ status: s.permission }),
      requestPermission: async () => { calls.push("request"); s.permission = "granted"; return { status: s.permission }; },
      start: async () => { calls.push("start"); },
      stop: async () => { calls.push("stop"); },
      readRaw: async () => { calls.push("read"); if (s.raw instanceof Error) throw s.raw; return s.raw; },
    },
  };
  return s;
}
const setup = (init?: Parameters<typeof fakeSource>[0], day = { v: "2026-12-18" }) => {
  const storage = new MemoryStorage();
  const f = fakeSource(init);
  return { f, storage, day, counter: createNativeStepCounter(f.source, storage, () => day.v, () => 123) };
};

describe("createNativeStepCounter", () => {
  it("passes permission, start and stop through to the native plugin", async () => {
    const { f, counter } = setup();
    assert.equal((await counter.checkPermission()).status, "prompt");
    assert.equal((await counter.requestPermission()).status, "granted");
    await counter.start();
    await counter.stop();
    assert.deepEqual(f.calls, ["request", "start", "stop"]);
    assert.equal((await counter.isAvailable()).available, true);
  });
  it("without permission it never touches the sensor and shows the saved count", async () => {
    const { f, counter, storage } = setup({ permission: "denied", raw: { mode: "sinceMidnight", steps: 999 } });
    new HistoryStore(storage).setSteps("2026-12-18", 77);
    assert.deepEqual(await counter.readToday(), { stepsToday: 77, readAtMs: 123 });
    assert.ok(!f.calls.includes("read"), "the sensor must not be read without permission");
  });
  it("Android style: the first reading is 0, then growth is counted and saved to history", async () => {
    const { f, counter, storage } = setup({ permission: "granted" });
    f.raw = { mode: "sinceBoot", value: 5000, bootTimeMs: 1_000_000 };
    assert.equal((await counter.readToday()).stepsToday, 0);
    f.raw = { mode: "sinceBoot", value: 5400, bootTimeMs: 1_000_010 };
    assert.equal((await counter.readToday()).stepsToday, 400);
    assert.deepEqual(new HistoryStore(storage).list(), [{ dateIso: "2026-12-18", steps: 400 }]);
  });
  it("survives an app restart because the tracker state is saved", async () => {
    const { f, counter, storage, day } = setup({ permission: "granted" });
    f.raw = { mode: "sinceBoot", value: 100, bootTimeMs: 5 };
    await counter.readToday();
    f.raw = { mode: "sinceBoot", value: 160, bootTimeMs: 5 };
    await counter.readToday();
    const again = createNativeStepCounter(f.source, storage, () => day.v);
    f.raw = { mode: "sinceBoot", value: 190, bootTimeMs: 5 };
    assert.equal((await again.readToday()).stepsToday, 90);
  });
  it("saves the finished day at midnight rollover", async () => {
    const { f, counter, storage, day } = setup({ permission: "granted" });
    f.raw = { mode: "sinceBoot", value: 1000, bootTimeMs: 5 };
    await counter.readToday();
    f.raw = { mode: "sinceBoot", value: 1800, bootTimeMs: 5 };
    await counter.readToday();
    day.v = "2026-12-19";
    f.raw = { mode: "sinceBoot", value: 1850, bootTimeMs: 5 };
    assert.equal((await counter.readToday()).stepsToday, 0);
    const hist = new HistoryStore(storage).list();
    assert.deepEqual(hist.find((d) => d.dateIso === "2026-12-18"), { dateIso: "2026-12-18", steps: 850 });
  });
  it("iOS style: steps since midnight are used as given", async () => {
    const { f, counter, storage } = setup({ permission: "granted" });
    f.raw = { mode: "sinceMidnight", steps: 4321 };
    assert.equal((await counter.readToday()).stepsToday, 4321);
    assert.deepEqual(new HistoryStore(storage).list(), [{ dateIso: "2026-12-18", steps: 4321 }]);
  });
  it("a bad iOS number or a sensor error falls back to the saved count", async () => {
    const { f, counter, storage } = setup({ permission: "granted" });
    new HistoryStore(storage).setSteps("2026-12-18", 900);
    f.raw = { mode: "sinceMidnight", steps: -4 };
    assert.equal((await counter.readToday()).stepsToday, 900);
    f.raw = new Error("sensor busy");
    assert.equal((await counter.readToday()).stepsToday, 900);
    assert.deepEqual(new HistoryStore(storage).list(), [{ dateIso: "2026-12-18", steps: 900 }]);
  });
  it("a clock that goes backwards does not wipe a day that was already saved", async () => {
    const { f, counter, storage, day } = setup({ permission: "granted" });
    f.raw = { mode: "sinceBoot", value: 1000, bootTimeMs: 5 };
    await counter.readToday();
    f.raw = { mode: "sinceBoot", value: 1800, bootTimeMs: 5 };
    await counter.readToday();
    day.v = "2026-12-19";
    f.raw = { mode: "sinceBoot", value: 1850, bootTimeMs: 5 };
    await counter.readToday(); // 12-18 is finished at 850
    day.v = "2026-12-18"; // the phone's clock is set back
    f.raw = { mode: "sinceBoot", value: 1900, bootTimeMs: 5 };
    assert.equal((await counter.readToday()).stepsToday, 0);
    assert.equal(new HistoryStore(storage).list().find((d) => d.dateIso === "2026-12-18")?.steps, 850);
  });
});

describe("selectStepCounter", () => {
  const storage = new MemoryStorage();
  it("uses the unsupported fallback in a plain browser", async () => {
    for (const cap of [undefined, {}, { isNativePlatform: () => false }]) {
      assert.equal((await selectStepCounter(cap, storage, () => "2026-12-18").isAvailable()).available, false);
    }
  });
  it("registers the StepCounter plugin inside the native app", async () => {
    const f = fakeSource({ permission: "granted" });
    let name = "";
    const c = selectStepCounter({ isNativePlatform: () => true, registerPlugin: (n) => { name = n; return f.source as never; } }, storage, () => "2026-12-18");
    assert.equal((await c.isAvailable()).available, true);
    assert.equal(name, "StepCounter");
  });
});
