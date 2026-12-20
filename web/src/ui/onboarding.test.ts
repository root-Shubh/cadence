import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryStorage } from "../data/storage.ts";
import { saveProfile, loadSampleData } from "./actions.ts";
import { GOAL_CHOICES, isOnboarded, markOnboarded } from "./onboarding.ts";

describe("onboarding", () => {
  it("a brand new install is not onboarded", () => {
    assert.equal(isOnboarded(new MemoryStorage()), false);
  });
  it("finishing or skipping is remembered", () => {
    const s = new MemoryStorage();
    markOnboarded(s);
    assert.equal(isOnboarded(s), true);
  });
  it("someone who already has a profile or history is never sent through it", () => {
    const a = new MemoryStorage();
    saveProfile(a, { height: "170", weight: "70", age: "30", sex: "MALE", stride: "" });
    assert.equal(isOnboarded(a), true);
    const b = new MemoryStorage();
    loadSampleData(b, "2026-12-18");
    assert.equal(isOnboarded(b), true);
  });
  it("the one-tap goals are sensible and in order", () => {
    assert.deepEqual([...GOAL_CHOICES].sort((x, y) => x - y), [...GOAL_CHOICES]);
    assert.ok(GOAL_CHOICES.every((g) => g >= 1000 && g <= 100000));
  });
});
