import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWidgetSync, widgetContent, type WidgetContent } from "./widgetContent.ts";

describe("widgetContent", () => {
  it("shows progress against the goal", () => {
    assert.deepEqual(widgetContent(2500, 10_000), { title: "2,500 steps", subtitle: "25% of 10,000", progress: 0.25, steps: 2500, goal: 10_000 });
  });
  it("goal reached caps the ring at 1 but keeps the real percentage", () => {
    const c = widgetContent(12_000, 10_000);
    assert.equal(c.subtitle, "Goal reached (120%)");
    assert.equal(c.progress, 1);
    assert.equal(widgetContent(10_000, 10_000).subtitle, "Goal reached (100%)");
    assert.equal(widgetContent(9_999, 10_000).subtitle, "99% of 10,000");
  });
  it("no goal", () => {
    const c = widgetContent(500, null);
    assert.equal(c.subtitle, "Set a daily goal in Cadence");
    assert.equal(c.progress, 0);
  });
  it("junk steps count as zero", () => {
    for (const bad of [NaN, -3, Infinity]) assert.equal(widgetContent(bad, 100).steps, 0);
    assert.equal(widgetContent(5.9, 10).steps, 5);
  });
});

describe("createWidgetSync", () => {
  const c = (n: number): WidgetContent => widgetContent(n, 100);
  it("sends only changes", async () => {
    const sent: number[] = [];
    const sync = createWidgetSync({ update: async (x) => { sent.push(x.steps); } });
    assert.equal(await sync(c(1)), true);
    assert.equal(await sync(c(1)), false);
    assert.equal(await sync(c(2)), true);
    assert.deepEqual(sent, [1, 2]);
  });
  it("a failing widget does not throw and is retried", async () => {
    let fail = true;
    const sync = createWidgetSync({ update: async () => { if (fail) throw new Error("no widget"); } });
    assert.equal(await sync(c(1)), false);
    fail = false;
    assert.equal(await sync(c(1)), true);
  });
  it("no plugin means nothing happens", async () => assert.equal(await createWidgetSync(null)(c(1)), false));
});
