import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeDay, createProfile, strideCm, type Profile } from "./metrics.ts";

// Ported from MetricsTest.kt: the same inputs must give the same numbers as the Android app.
const close = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);

const profile = (p: Profile) => createProfile(p);

describe("metrics", () => {
  it("learned stride sits between the override and the height estimate", () => {
    close(strideCm(180, "male", null, 72), 72);
    close(strideCm(180, "male", 80, 72), 80);
    close(strideCm(180, "male", null, null), 74.7);
  });

  it("uses the learned stride", () => {
    const m = computeDay(
      profile({ heightCm: 180, weightKg: 80, age: 30, sex: "male" }),
      10_000,
      72,
    );
    close(m.distanceM, 7_200);
  });

  it("male formulas", () => {
    const m = computeDay(profile({ heightCm: 180, weightKg: 80, age: 30, sex: "male" }), 10_000);
    close(m.bmrKcal, 1780);
    close(m.rmrKcal, 1958);
    close(m.distanceM, 7470);
    close(m.activeKcal, 298.8);
    close(m.totalKcal, 2256.8);
  });

  it("female formulas", () => {
    const m = computeDay(profile({ heightCm: 165, weightKg: 60, age: 40, sex: "female" }), 5_000);
    close(m.bmrKcal, 1270.25);
    close(m.rmrKcal, 1397.275);
    close(strideCm(165, "female"), 68.145);
    close(m.distanceM, 3407.25);
    close(m.activeKcal, 102.2175);
    close(m.totalKcal, 1499.4925);
  });

  it("other uses the average of male and female", () => {
    const m = computeDay(profile({ heightCm: 170, weightKg: 70, age: 25, sex: "other" }), 8_000);
    close(m.bmrKcal, 1559.5);
    close(m.rmrKcal, 1715.45);
    close(strideCm(170, "other"), 70.38);
    close(m.distanceM, 5630.4);
    close(m.activeKcal, 197.064);
    close(m.totalKcal, 1912.514);
  });

  it("a stride override replaces the height estimate", () => {
    const m = computeDay(
      profile({ heightCm: 180, weightKg: 80, age: 30, sex: "male", strideOverrideCm: 80 }),
      1_000,
    );
    close(m.distanceM, 800);
    close(m.activeKcal, 32);
  });

  it("zero steps gives zero active and an RMR-only total", () => {
    const m = computeDay(profile({ heightCm: 180, weightKg: 80, age: 30, sex: "male" }), 0);
    close(m.distanceM, 0);
    close(m.activeKcal, 0);
    close(m.totalKcal, m.rmrKcal);
  });

  it("rejects invalid input", () => {
    const base: Profile = { heightCm: 180, weightKg: 80, age: 30, sex: "male" };
    assert.throws(() => createProfile({ ...base, heightCm: 0 }), RangeError);
    assert.throws(() => createProfile({ ...base, heightCm: -1 }), RangeError);
    assert.throws(() => createProfile({ ...base, weightKg: 0 }), RangeError);
    assert.throws(() => createProfile({ ...base, age: 0 }), RangeError);
    assert.throws(() => createProfile({ ...base, strideOverrideCm: 0 }), RangeError);
    assert.throws(() => computeDay(base, -1), RangeError);
  });
});
