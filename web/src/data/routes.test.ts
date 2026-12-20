import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RouteStore, buildGpx, decodeRoutes, type SavedRoute } from "./routes.ts";
import { MemoryStorage } from "./storage.ts";

const route = (id: string, startedAtMs: number, n = 3): SavedRoute => ({
  id, startedAtMs, distanceM: 100, durationMs: 60_000,
  points: Array.from({ length: n }, (_, i) => ({ lat: 19 + i * 0.001, lon: 72.8, t: startedAtMs + i * 1000 })),
});

describe("RouteStore", () => {
  it("saves newest first, replaces the same id, deletes, clears", () => {
    const s = new RouteStore(new MemoryStorage());
    s.save(route("a", 1000));
    s.save(route("b", 2000));
    s.save({ ...route("a", 1000), distanceM: 555 });
    assert.deepEqual(s.list().map((r) => [r.id, r.distanceM]), [["b", 100], ["a", 555]]);
    s.delete("b");
    assert.deepEqual(s.list().map((r) => r.id), ["a"]);
    s.clear();
    assert.deepEqual(s.list(), []);
  });
  it("refuses a route with fewer than two points", () => {
    const s = new RouteStore(new MemoryStorage());
    assert.throws(() => s.save(route("x", 1, 1)), /at least two points/);
    assert.deepEqual(s.list(), []);
  });
  it("corrupt data never throws; bad routes are dropped", () => {
    assert.deepEqual(decodeRoutes("{{"), []);
    assert.deepEqual(decodeRoutes('{"a":1}'), []);
    const good = route("g", 5);
    const bad = [{ ...good, id: "" }, { ...good, id: "n", distanceM: -1 }, { ...good, id: "p", points: [{ lat: 99, lon: 0, t: 1 }] }, null, 7, { ...good, id: "m", points: "x" }];
    assert.deepEqual(decodeRoutes(JSON.stringify([...bad, good, good])).map((r) => r.id), ["g"]);
  });
});

describe("buildGpx", () => {
  it("writes one track with every point and escapes the name", () => {
    const gpx = buildGpx(route("a", Date.UTC(2026, 11, 19, 6, 0, 0)), `Walk <1> & "2"`);
    assert.ok(gpx.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.match(gpx, /<name>Walk &lt;1&gt; &amp; &quot;2&quot;<\/name>/);
    assert.equal((gpx.match(/<trkpt /g) ?? []).length, 3);
    assert.match(gpx, /<trkpt lat="19.000000" lon="72.800000"><time>2026-12-19T06:00:00.000Z<\/time>/);
    assert.equal((gpx.match(/<trkseg>/g) ?? []).length, 1);
  });
});
