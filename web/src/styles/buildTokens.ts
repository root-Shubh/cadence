/** Turns design/tokens.json into the CSS custom properties in tokens.css (STEPW-78). */
export interface Tokens {
  readonly colors: { readonly dark: Record<string, string>; readonly light: Record<string, string> };
  readonly scale: Record<string, string>;
}

const vars = (colors: Record<string, string>, indent: string): string =>
  Object.entries(colors)
    .map(([k, v]) => `${indent}--c-${k}: ${v};`)
    .join("\n");

export function buildTokensCss(tokens: Tokens): string {
  const scale = Object.entries(tokens.scale)
    .map(([k, v]) => `  --${k}: ${v};`)
    .join("\n");
  return `/* Generated from design/tokens.json by scripts/tokens.mjs. Do not edit by hand. */
:root {
  color-scheme: dark;
${vars(tokens.colors.dark, "  ")}
${scale}
}

@media (prefers-color-scheme: light) {
  :root:not([data-theme="dark"]) {
    color-scheme: light;
${vars(tokens.colors.light, "    ")}
  }
}

:root[data-theme="light"] {
  color-scheme: light;
${vars(tokens.colors.light, "  ")}
}
`;
}
