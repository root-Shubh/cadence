import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateProfile } from "./validation.ts";

// Ported from ProfileValidationTest.kt.
const valid = (o: Partial<Parameters<typeof validateProfile>[0]> = {}) =>
  validateProfile({ heightCm: 170, weightKg: 70, age: 30, sex: "MALE", strideOverrideCm: null, ...o });

describe("validateProfile", () => {
  it("accepts a valid profile", () => {
    assert.deepEqual(valid(), []);
    assert.deepEqual(valid({ strideOverrideCm: 70 }), []);
  });
  it("height boundaries", () => {
    assert.deepEqual(valid({ heightCm: 100 }), []);
    assert.deepEqual(valid({ heightCm: 250 }), []);
    assert.equal(valid({ heightCm: 99.9 }).length, 1);
    assert.equal(valid({ heightCm: 250.1 }).length, 1);
  });
  it("weight boundaries", () => {
    assert.deepEqual(valid({ weightKg: 30 }), []);
    assert.deepEqual(valid({ weightKg: 300 }), []);
    assert.equal(valid({ weightKg: 29.9 }).length, 1);
    assert.equal(valid({ weightKg: 300.1 }).length, 1);
  });
  it("age boundaries, whole years only", () => {
    assert.deepEqual(valid({ age: 10 }), []);
    assert.deepEqual(valid({ age: 100 }), []);
    assert.equal(valid({ age: 9 }).length, 1);
    assert.equal(valid({ age: 101 }).length, 1);
    assert.equal(valid({ age: 30.5 }).length, 1);
  });
  it("sex accepts only the three codes", () => {
    for (const s of ["MALE", "FEMALE", "OTHER"]) assert.deepEqual(valid({ sex: s }), []);
    for (const s of ["male", "", "X"]) assert.equal(valid({ sex: s }).length, 1);
  });
  it("stride override boundaries", () => {
    assert.deepEqual(valid({ strideOverrideCm: 30 }), []);
    assert.deepEqual(valid({ strideOverrideCm: 120 }), []);
    assert.equal(valid({ strideOverrideCm: 29.9 }).length, 1);
    assert.equal(valid({ strideOverrideCm: 120.1 }).length, 1);
  });
  it("reports missing required fields", () => {
    const errors = validateProfile({ heightCm: null, weightKg: null, age: null, sex: null, strideOverrideCm: null });
    assert.equal(errors.length, 4);
  });
  it("NaN is rejected, not silently accepted", () => {
    assert.equal(valid({ heightCm: NaN }).length, 1);
  });
  it("reports every invalid field with the Kotlin wording", () => {
    const errors = validateProfile({ heightCm: 50, weightKg: 500, age: 5, sex: "UNKNOWN", strideOverrideCm: 200 });
    assert.deepEqual(errors, [
      "Height must be between 100 and 250 cm.",
      "Weight must be between 30 and 300 kg.",
      "Age must be between 10 and 100 years.",
      "Sex must be MALE, FEMALE or OTHER.",
      "Stride override must be between 30 and 120 cm.",
    ]);
  });
});
