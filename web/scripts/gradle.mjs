// Runs the Android Gradle wrapper on every OS (cmd.exe cannot run "./gradlew").
// Usage: node scripts/gradle.mjs assembleDebug
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../android/", import.meta.url));
const win = process.platform === "win32";
const wrapper = join(cwd, win ? "gradlew.bat" : "gradlew");
const args = ["--no-daemon", ...process.argv.slice(2)];
const result = win
  ? spawnSync(`"${wrapper}" ${args.join(" ")}`, { cwd, stdio: "inherit", shell: true })
  : spawnSync("sh", [wrapper, ...args], { cwd, stdio: "inherit" });
if (result.error) console.error("Could not run Gradle:", result.error.message);
process.exit(result.status ?? 1);
