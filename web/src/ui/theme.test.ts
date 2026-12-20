import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MemoryStorage } from "../data/storage.ts";
import { applyTheme, loadTheme, parseTheme, saveTheme, THEME_KEY } from "./theme.ts";

describe("theme preference", () => {
  it("unknown, empty or tampered values mean the device setting", () => {
    assert.equal(parseTheme(null), "system");
    assert.equal(parseTheme(""), "system");
    assert.equal(parseTheme("<script>"), "system");
    assert.equal(parseTheme("dark"), "dark");
    assert.equal(parseTheme("light"), "light");
  });
  it("saves dark and light, and forgets the choice for the device setting", () => {
    const s = new MemoryStorage();
    saveTheme(s, "light");
    assert.equal(s.get(THEME_KEY), "light");
    assert.equal(loadTheme(s), "light");
    saveTheme(s, "system");
    assert.equal(s.get(THEME_KEY), null);
    assert.equal(loadTheme(s), "system");
  });
  it("applies the choice to the root element", () => {
    const root = { dataset: {} as Record<string, string | undefined> };
    applyTheme(root, "dark");
    assert.equal(root.dataset["theme"], "dark");
    applyTheme(root, "system");
    assert.equal("theme" in root.dataset, false);
  });
});
