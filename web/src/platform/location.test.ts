import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWebLocationSource, describeLocationError, type GeolocationLike } from "./location.ts";

describe("createWebLocationSource", () => {
  it("is null without geolocation", () => assert.equal(createWebLocationSource(undefined), null));
  it("maps positions to fixes, maps errors to words, and stops the watch", () => {
    let ok: Parameters<GeolocationLike["watchPosition"]>[0] = () => {};
    let bad: Parameters<GeolocationLike["watchPosition"]>[1] = () => {};
    const cleared: number[] = [];
    const geo: GeolocationLike = {
      watchPosition: (s, e) => { ok = s; bad = e; return 7; },
      clearWatch: (id) => { cleared.push(id); },
    };
    const fixes: unknown[] = [];
    const errors: string[] = [];
    const stop = createWebLocationSource(geo)!.watch((f) => fixes.push(f), (m) => errors.push(m));
    ok({ coords: { latitude: 1.5, longitude: 2.5, accuracy: 9 }, timestamp: 1234 });
    bad({ code: 1, message: "denied" });
    assert.deepEqual(fixes, [{ lat: 1.5, lon: 2.5, t: 1234, accuracyM: 9 }]);
    assert.match(errors[0]!, /blocked/);
    stop();
    assert.deepEqual(cleared, [7]);
  });
  it("describes each error code", () => {
    assert.match(describeLocationError(2), /not available/);
    assert.match(describeLocationError(3), /too long/);
    assert.match(describeLocationError(99), /Could not/);
  });
});
