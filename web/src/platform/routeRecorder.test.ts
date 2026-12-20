import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RouteRecorder, distanceM, type Fix } from "./routeRecorder.ts";

const fix = (lat: number, lon: number, t: number, accuracyM = 5): Fix => ({ lat, lon, t, accuracyM });
// One degree of latitude is 111,195 m on this sphere, so 0.001 degrees is 111.2 m.
const DEG = 111_194.93;

describe("distanceM", () => {
  it("matches known distances", () => {
    assert.ok(Math.abs(distanceM({ lat: 0, lon: 0 }, { lat: 0.001, lon: 0 }) - DEG / 1000) < 0.01);
    assert.ok(Math.abs(distanceM({ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }) - DEG / 1000) < 0.01);
    // Mumbai to Pune is about 120 km in a straight line.
    const d = distanceM({ lat: 19.076, lon: 72.8777 }, { lat: 18.5204, lon: 73.8567 });
    assert.ok(d > 115_000 && d < 125_000, String(d));
  });
  it("is zero for the same point, symmetric, and handles the date line", () => {
    const p = { lat: 12.3, lon: 45.6 };
    assert.equal(distanceM(p, p), 0);
    const q = { lat: 13, lon: 46 };
    assert.equal(distanceM(p, q), distanceM(q, p));
    assert.ok(distanceM({ lat: 0, lon: 179.9995 }, { lat: 0, lon: -179.9995 }) < 120);
  });
});

describe("RouteRecorder", () => {
  it("sums a straight walk", () => {
    const r = new RouteRecorder();
    for (let i = 0; i < 5; i++) assert.equal(r.add(fix(i * 0.0001, 0, i * 10_000)), null); // 11 m every 10 s
    assert.ok(Math.abs(r.distanceMeters - (4 * DEG) / 10_000) < 0.05);
    assert.equal(r.points.length, 5);
    assert.equal(r.durationMs, 40_000);
  });
  it("ignores inaccurate fixes, even the first", () => {
    const r = new RouteRecorder();
    assert.equal(r.add(fix(0, 0, 0, 80)), "inaccurate");
    assert.equal(r.add(fix(0, 0, 1000, 50)), null);
    assert.equal(r.add(fix(0.0001, 0, 11_000, 50.1)), "inaccurate");
    assert.equal(r.points.length, 1);
  });
  it("standing still does not grow the distance (GPS jitter)", () => {
    const r = new RouteRecorder();
    r.add(fix(0, 0, 0));
    for (let i = 1; i <= 50; i++) {
      // about 2 m of wander
      assert.equal(r.add(fix(0.00001 * (i % 2), 0.00001 * (i % 3), i * 1000)), "too-close");
    }
    assert.equal(r.distanceMeters, 0);
    assert.equal(r.rejectedCount, 50);
  });
  it("drops a GPS jump but keeps going from the last good point", () => {
    const r = new RouteRecorder();
    r.add(fix(0, 0, 0));
    r.add(fix(0.0001, 0, 10_000));
    assert.equal(r.add(fix(0.05, 0, 11_000)), "too-fast"); // 5.5 km in a second
    assert.equal(r.add(fix(0.0002, 0, 20_000)), null);
    assert.ok(Math.abs(r.distanceMeters - (2 * DEG) / 10_000) < 0.05);
  });
  it("drops out-of-order and repeated timestamps", () => {
    const r = new RouteRecorder();
    r.add(fix(0, 0, 5000));
    assert.equal(r.add(fix(0.0001, 0, 5000)), "out-of-order");
    assert.equal(r.add(fix(0.0001, 0, 4000)), "out-of-order");
  });
  it("drops invalid fixes", () => {
    const r = new RouteRecorder();
    for (const bad of [fix(NaN, 0, 0), fix(91, 0, 0), fix(0, 181, 0), fix(0, 0, NaN), fix(0, 0, 0, -1), fix(0, 0, 0, NaN)]) {
      assert.equal(r.add(bad), "bad-fix");
    }
    assert.equal(r.points.length, 0);
  });
  it("options can be tightened", () => {
    const r = new RouteRecorder({ minMoveM: 50 });
    r.add(fix(0, 0, 0));
    assert.equal(r.add(fix(0.0002, 0, 10_000)), "too-close"); // 22 m
  });
  it("empty and single-point routes have no distance or duration", () => {
    const r = new RouteRecorder();
    assert.equal(r.distanceMeters, 0);
    assert.equal(r.durationMs, 0);
    r.add(fix(1, 1, 1));
    assert.equal(r.durationMs, 0);
  });
});

describe("a wrong first fix", () => {
  it("is dropped once three fixes in a row agree it was elsewhere", () => {
    const recorder = new RouteRecorder();
    recorder.add({ lat: 37.42, lon: -122.08, t: 0, accuracyM: 5 });
    for (let i = 1; i <= 5; i++) recorder.add({ lat: 51.5 + i * 0.0001, lon: -0.1, t: i * 3000, accuracyM: 5 });
    assert.equal(recorder.points.length, 3);
    assert.ok(recorder.points.every((p) => p.lat > 51));
    assert.ok(recorder.distanceMeters < 30);
  });
});
