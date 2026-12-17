import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createUnsupportedStepCounter } from "./stepCounter.ts";

describe("unsupported step counter", () => {
  const counter = createUnsupportedStepCounter(() => 1234);

  it("says plainly that counting is not available", async () => {
    assert.deepEqual(await counter.isAvailable(), { available: false });
    assert.deepEqual(await counter.checkPermission(), { status: "unsupported" });
    assert.deepEqual(await counter.requestPermission(), { status: "unsupported" });
  });

  it("reads zero steps with the time of the reading", async () => {
    assert.deepEqual(await counter.readToday(), { stepsToday: 0, readAtMs: 1234 });
  });

  it("starts and stops without failing", async () => {
    await counter.start();
    await counter.stop();
  });
});
