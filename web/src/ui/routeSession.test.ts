import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RouteStore } from "../data/routes.ts";
import { MemoryStorage } from "../data/storage.ts";
import type { LocationSource } from "../platform/location.ts";
import type { Fix } from "../platform/routeRecorder.ts";
import { RouteSession } from "./routeSession.ts";

function fakeSource() {
  const h = { fix: (_f: Fix) => {}, error: (_m: string) => {}, stopped: 0 };
  const source: LocationSource = { watch: (f, e) => { h.fix = f; h.error = e; return () => { h.stopped++; }; } };
  return { h, source };
}
const fix = (lat: number, t: number): Fix => ({ lat, lon: 0, t, accuracyM: 5 });

describe("RouteSession", () => {
  it("records, then saves distance, duration and points on finish", () => {
    const { h, source } = fakeSource();
    let changes = 0;
    const s = new RouteSession(source, () => 1_000, () => changes++);
    h.fix(fix(0, 1000)); h.fix(fix(0.0001, 11_000)); h.fix(fix(0.0001, 12_000)); // last one is jitter
    assert.deepEqual(s.live(), { recording: true, distanceM: s.live().distanceM, durationMs: 10_000, points: 2, ignored: 1, path: s.live().path });
    assert.equal(s.live().path.length, 2);
    assert.ok(Math.abs(s.live().distanceM - 11.12) < 0.05);
    const store = new RouteStore(new MemoryStorage());
    assert.equal(s.finish(store, "r1"), true);
    assert.equal(h.stopped, 1);
    const [saved] = store.list();
    assert.equal(saved?.id, "r1");
    assert.equal(saved?.startedAtMs, 1000);
    assert.equal(saved?.points.length, 2);
    assert.equal(s.live().recording, false);
    assert.ok(changes >= 3);
  });
  it("fixes that arrive after Stop are ignored", () => {
    const { h, source } = fakeSource();
    const s = new RouteSession(source, () => 0, () => {});
    h.fix(fix(0, 1000)); h.fix(fix(0.0001, 11_000));
    s.finish(new RouteStore(new MemoryStorage()), "a");
    h.fix(fix(0.0002, 21_000)); // a perfectly good fix, but recording has stopped
    assert.equal(s.live().points, 2);
  });
  it("too little to save: nothing is stored, location watching still stops", () => {
    const { h, source } = fakeSource();
    const store = new RouteStore(new MemoryStorage());
    const s = new RouteSession(source, () => 0, () => {});
    h.fix(fix(0, 1000));
    assert.equal(s.finish(store, "x"), false);
    assert.equal(h.stopped, 1);
    assert.deepEqual(store.list(), []);
  });
  it("keeps the error message for the screen", () => {
    const { h, source } = fakeSource();
    const s = new RouteSession(source, () => 0, () => {});
    h.error("Location is blocked.");
    assert.equal(s.error, "Location is blocked.");
    h.fix(fix(0, 1000));
    assert.equal(s.error, null, "cleared once a fix arrives");
  });
});
