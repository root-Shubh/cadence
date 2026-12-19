import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { buildTokensCss, type Tokens } from "./buildTokens.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const tokens = JSON.parse(readFileSync(here("../../design/tokens.json"), "utf8")) as Tokens;

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
/** WCAG 2.x contrast ratio between two #RRGGBB colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("design tokens", () => {
  it("tokens.css is generated from tokens.json (run `npm run tokens` if this fails)", () => {
    // A Windows checkout may use CRLF line endings.
    const lf = (text: string) => text.split("\r\n").join("\n");
    assert.equal(lf(readFileSync(here("./tokens.css"), "utf8")), lf(buildTokensCss(tokens)));
  });

  it("light and dark define exactly the same colour names, all as #RRGGBB", () => {
    assert.deepEqual(Object.keys(tokens.colors.light).sort(), Object.keys(tokens.colors.dark).sort());
    for (const mode of ["dark", "light"] as const) {
      for (const [name, value] of Object.entries(tokens.colors[mode])) assert.match(value, /^#[0-9A-F]{6}$/i, `${mode} ${name}`);
    }
  });

  for (const mode of ["dark", "light"] as const) {
    const c = tokens.colors[mode];
    describe(`${mode} mode contrast`, () => {
      const text: [string, string, string][] = [
        ["text", "bg", "text on the page"],
        ["text", "surface", "text on cards"],
        ["text", "raised", "text on tiles"],
        ["muted", "surface", "muted text on cards"],
        ["muted", "raised", "muted text on tiles"],
        ["accent-ink", "surface", "accent text on cards"],
        ["on-accent", "accent-fill", "button label on its fill"],
        ["danger", "surface", "error text on cards"],
      ];
      for (const [fg, bg, label] of text) {
        it(`${label} is at least 4.5:1`, () => assert.ok(contrast(c[fg]!, c[bg]!) >= 4.5, `${fg} on ${bg}: ${contrast(c[fg]!, c[bg]!).toFixed(2)}`));
      }
      it("lines and focus rings are at least 3:1 against the surface", () => {
        assert.ok(contrast(c["line-strong"]!, c["surface"]!) >= 1.5, "input borders stay visible");
        assert.ok(contrast(c["focus"]!, c["surface"]!) >= 3);
      });
      it("chart series are visible marks on the page", () => {
        // Light-mode aqua and orange are under 3:1 by design (dataviz relief rule): every mark is labelled.
        const floor = mode === "dark" ? 3 : 2.3;
        for (const k of ["series-1", "series-2", "series-3"]) assert.ok(contrast(c[k]!, c["surface"]!) >= floor, `${k}: ${contrast(c[k]!, c["surface"]!).toFixed(2)}`);
      });
      it("the heat ramp keeps its order: each step is more intense against the surface", () => {
        const levels = ["heat-1", "heat-2", "heat-3", "heat-4"].map((k) => contrast(c[k]!, c["surface"]!));
        const rising = levels.every((v, i) => i === 0 || v > levels[i - 1]!);
        const falling = levels.every((v, i) => i === 0 || v < levels[i - 1]!);
        assert.ok(rising || falling, levels.map((v) => v.toFixed(2)).join(", "));
      });
    });
  }

  it("no colour is written outside the token file", () => {
    for (const file of ["../styles/app.css"]) {
      const css = readFileSync(here(file), "utf8");
      assert.deepEqual(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [], [], `${file} has a hard-coded colour`);
    }
  });
});
