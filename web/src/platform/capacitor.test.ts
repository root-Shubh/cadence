import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadCapacitor } from "./capacitor.ts";

const core = async () => ({ registerPlugin: <T>(name: string) => name as T, platform: () => "android" });

describe("loadCapacitor", () => {
  it("adds registerPlugin to the bare native bridge", async () => {
    const cap = await loadCapacitor({ isNativePlatform: () => true }, core);
    assert.equal(cap?.getPlatform?.(), "android");
    assert.equal(cap?.registerPlugin?.<string>("StepCounter"), "StepCounter");
  });
  it("leaves a browser and a complete bridge alone", async () => {
    const never = () => Promise.reject(new Error("must not load"));
    assert.equal(await loadCapacitor(undefined, never), undefined);
    const full = { isNativePlatform: () => true, registerPlugin: <T>() => ({}) as T };
    assert.equal(await loadCapacitor(full, never), full);
  });
});
