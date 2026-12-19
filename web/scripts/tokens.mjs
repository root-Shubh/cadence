// Writes src/styles/tokens.css from design/tokens.json. The tokens test fails if the file is stale.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildTokensCss } from "../src/styles/buildTokens.ts";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const tokens = JSON.parse(readFileSync(here("../design/tokens.json"), "utf8"));
writeFileSync(here("../src/styles/tokens.css"), buildTokensCss(tokens));
console.log("wrote src/styles/tokens.css");
