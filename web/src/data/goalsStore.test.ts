import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GoalsStore, NO_GOALS, parseGoalInput } from "./goalsStore.ts";
import { MemoryStorage } from "./storage.ts";

// parseGoalInput cases ported from GoalInputTest.kt.
describe("parseGoalInput", () => {
  it("blank and whitespace are empty", () => {
    for (const t of ["", "   ", "\t\n"]) assert.deepEqual(parseGoalInput(t), { kind: "empty" });
  });
  it("plain, comma and space separated numbers are valid", () => {
    for (const t of ["7000", " 7000 ", "7,000", "7 000"]) assert.deepEqual(parseGoalInput(t), { kind: "valid", value: 7000 });
    assert.deepEqual(parseGoalInput("1,000,000"), { kind: "valid", value: 1_000_000 });
    assert.deepEqual(parseGoalInput("12,345"), { kind: "valid", value: 12345 });
  });
  it("zero, negative, decimal, text, too large and bad grouping are invalid", () => {
    for (const t of ["0", "-5", "12.5", "abc", "7k", "2000000", "1,000,001", "70,00", "99999999999999999999"]) {
      assert.deepEqual(parseGoalInput(t), { kind: "invalid" }, t);
    }
  });
});

describe("GoalsStore", () => {
  it("loads no goals from empty storage", () => {
    assert.deepEqual(new GoalsStore(new MemoryStorage()).load(), NO_GOALS);
  });
  it("round-trips and removes unset periods", () => {
    const storage = new MemoryStorage();
    const store = new GoalsStore(storage);
    store.save({ dailySteps: 8000, weeklySteps: 50000, monthlySteps: null });
    assert.deepEqual(store.load(), { dailySteps: 8000, weeklySteps: 50000, monthlySteps: null });
    store.save({ dailySteps: null, weeklySteps: 50000, monthlySteps: null });
    assert.equal(storage.get("cadence.goal.daily"), null);
    assert.deepEqual(store.load(), { dailySteps: null, weeklySteps: 50000, monthlySteps: null });
  });
  it("garbage or non-positive stored values load as unset", () => {
    const storage = new MemoryStorage();
    storage.set("cadence.goal.daily", "abc");
    storage.set("cadence.goal.weekly", "0");
    storage.set("cadence.goal.monthly", "-4");
    assert.deepEqual(new GoalsStore(storage).load(), NO_GOALS);
  });
});
