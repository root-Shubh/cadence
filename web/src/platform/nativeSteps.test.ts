import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { HistoryStore } from "../data/history.ts";
import { SlotStore } from "../data/slots.ts";
import { MemoryStorage } from "../data/storage.ts";
import { createNativeStepCounter, selectStepCounter, type NativeStepSource, type RawReading } from "./nativeSteps.ts";
import type { StepPermission } from "./stepCounter.ts";

const TODAY = "2026-12-18";

function setup(init: { permission?: StepPermission; raw?: RawReading | Error } = {}) {
  const calls: string[] = [];
  const state = {
    permission: init.permission ?? ("granted" as StepPermission),
    raw: init.raw ?? ({ mode: "service", counting: true, days: [] } as RawReading | Error),
  };
  const source: NativeStepSource = {
    isAvailable: async () => ({ available: true }),
    checkPermission: async () => ({ status: state.permission }),
    requestPermission: async () => ({ status: "granted" }),
    start: async () => void calls.push("start"),
    stop: async () => void calls.push("stop"),
    readRaw: async () => {
      calls.push("read");
      if (state.raw instanceof Error) throw state.raw;
      return state.raw;
    },
  };
  const storage = new MemoryStorage();
  return { calls, state, storage, counter: createNativeStepCounter(source, storage, () => TODAY, () => 123) };
}

const day = (dateIso: string, steps: number, slots?: [number, number][]) => ({ dateIso, steps, ...(slots ? { slots } : {}) });

describe("createNativeStepCounter", () => {
  it("passes start and stop through to the native plugin", async () => {
    const { calls, counter } = setup();
    await counter.start();
    await counter.stop();
    assert.deepEqual(calls, ["start", "stop"]);
  });
  it("without permission it never touches the sensor and shows the saved count", async () => {
    const { calls, counter, storage } = setup({ permission: "denied" });
    new HistoryStore(storage).setSteps(TODAY, 77);
    assert.deepEqual(await counter.readToday(), { stepsToday: 77, readAtMs: 123 });
    assert.deepEqual(calls, []);
  });
  it("saves every day and its slots from the Android service", async () => {
    const { counter, storage } = setup({
      raw: { mode: "service", counting: true, days: [day("2026-12-17", 900), day(TODAY, 400, [[96, 400]])] },
    });
    assert.deepEqual(await counter.readToday(), { stepsToday: 400, readAtMs: 123, counting: true });
    assert.deepEqual(new HistoryStore(storage).list(), [day("2026-12-17", 900), day(TODAY, 400)]);
    assert.deepEqual(new SlotStore(storage).all()[TODAY], [[96, 400]]);
  });
  it("never lowers a saved day", async () => {
    const { counter, storage } = setup({ raw: { mode: "service", counting: false, days: [day(TODAY, 10)] } });
    new HistoryStore(storage).setSteps(TODAY, 500);
    assert.equal((await counter.readToday()).stepsToday, 500);
  });
  it("skips bad days from the phone", async () => {
    const { counter, storage } = setup({
      raw: { mode: "service", counting: true, days: [day("nonsense", 5), day(TODAY, -3), day("2026-12-16", 8)] },
    });
    assert.equal((await counter.readToday()).stepsToday, 0);
    assert.deepEqual(new HistoryStore(storage).list(), [day("2026-12-16", 8)]);
  });
  it("iOS style: steps since midnight are used as given", async () => {
    const { counter } = setup({ raw: { mode: "sinceMidnight", steps: 321 } });
    assert.deepEqual(await counter.readToday(), { stepsToday: 321, readAtMs: 123 });
  });
  it("shows the saved count when the read fails", async () => {
    const { counter, storage } = setup({ raw: new Error("sensor") });
    new HistoryStore(storage).setSteps(TODAY, 12);
    assert.equal((await counter.readToday()).stepsToday, 12);
  });
});

describe("selectStepCounter", () => {
  it("uses the native plugin only inside the app", async () => {
    const web = selectStepCounter(undefined, new MemoryStorage(), () => TODAY);
    assert.equal((await web.isAvailable()).available, false);
    const names: string[] = [];
    selectStepCounter(
      {
        isNativePlatform: () => true,
        registerPlugin: <T,>(name: string) => {
          names.push(name);
          return {} as T;
        },
      },
      new MemoryStorage(),
      () => TODAY,
    );
    assert.deepEqual(names, ["StepCounter"]);
  });
});
