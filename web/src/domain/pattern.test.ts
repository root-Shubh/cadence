import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryStorage } from "../data/storage.ts";
import { decodeSlots, SlotStore } from "../data/slots.ts";
import { createServiceLocationSource, decodeFix, type DevicePlugin } from "../platform/device.ts";
import { calibrateStride } from "./calibration.ts";
import { busiestHour, clockOf, findWalks, heatLevel, hourTotals } from "./pattern.ts";
import { projectRoute } from "./project.ts";

describe("pattern", () => {
  it("adds five-minute slots into hours", () => {
    const hours = hourTotals([[96, 100], [107, 50], [108, 7]]);
    assert.equal(hours[8], 150);
    assert.equal(hours[9], 7);
    assert.equal(hours.length, 24);
  });
  it("names a walk and allows one quiet slot inside it", () => {
    assert.deepEqual(findWalks([[96, 150], [98, 120], [110, 150]]), [{ startMinute: 480, endMinute: 495, steps: 270 }]);
  });
  it("picks the busiest hour and grades the heat", () => {
    assert.equal(busiestHour([hourTotals([[96, 10]]), hourTotals([[120, 30]])]), 10);
    assert.equal(busiestHour([hourTotals([])]), null);
    assert.deepEqual([0, 1, 50, 100].map((v) => heatLevel(v, 100)), [0, 1, 2, 4]);
    assert.equal(clockOf(485), "08:05");
  });
});

describe("slot store", () => {
  it("drops bad data and keeps only recent days", () => {
    assert.deepEqual(decodeSlots('{"2026-12-01":[[1,5],[999,1],["x",2]],"bad":[[1,1]]}'), { "2026-12-01": [[1, 5]] });
    assert.deepEqual(decodeSlots("garbage"), {});
    const store = new SlotStore(new MemoryStorage());
    for (let i = 0; i < 70; i++) store.set(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), [[1, 1]]);
    assert.equal(Object.keys(store.all()).length, 62);
  });
});

describe("stride calibration", () => {
  it("divides distance by steps", () => {
    assert.deepEqual(calibrateStride(75, 100), { ok: true, strideCm: 75 });
  });
  it("refuses walks too short or implausible", () => {
    assert.equal(calibrateStride(75, 10).ok, false);
    assert.equal(calibrateStride(5, 100).ok, false);
    assert.equal(calibrateStride(400, 100).ok, false);
  });
});

describe("route drawing", () => {
  it("fits inside the box with north up and a round scale", () => {
    const drawing = projectRoute([{ lat: 0, lon: 0 }, { lat: 0.001, lon: 0.002 }], 320, 200, 16)!;
    assert.ok(drawing.points.every((p) => p.x >= 15 && p.x <= 305 && p.y >= 15 && p.y <= 185));
    assert.ok(drawing.points[1]!.y < drawing.points[0]!.y);
    assert.ok([10, 20, 50, 100].includes(drawing.scale.metres));
  });
  it("draws nothing for fewer than two places", () => {
    assert.equal(projectRoute([{ lat: 1, lon: 1 }], 320, 200, 16), null);
    assert.equal(projectRoute([{ lat: 1, lon: 1 }, { lat: 1, lon: 1 }], 320, 200, 16), null);
  });
});

describe("service location source", () => {
  it("decodes fixes and reads only the new ones", async () => {
    assert.equal(decodeFix([1, 2, 3]), null);
    const asked: number[] = [];
    let stopped = false;
    const plugin: DevicePlugin = {
      setGoals: async () => {},
      clearSteps: async () => {},
      startRoute: async () => {},
      stopRoute: async () => void (stopped = true),
      readRoute: async ({ from }) => {
        asked.push(from);
        return { recording: true, fixes: from === 0 ? [[1, 2, 3, 4], "bad"] : [] };
      },
    };
    const got: number[] = [];
    const source = createServiceLocationSource(plugin, 100_000);
    const stop = source.watch((fix) => got.push(fix.lat), () => {});
    await source.drain!();
    await source.drain!();
    stop();
    assert.deepEqual(got, [1]);
    assert.deepEqual(asked, [0, 2]);
    assert.equal(stopped, true);
  });
});
