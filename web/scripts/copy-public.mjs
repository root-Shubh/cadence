// Copies public/ (index.html, styles.css) next to the compiled JavaScript in dist/.
import { cpSync } from "node:fs";
cpSync(new URL("../public", import.meta.url), new URL("../dist", import.meta.url), { recursive: true });
