/**
 * The Capacitor bridge as this app uses it. The script Android and iOS inject has no
 * `registerPlugin`; it comes from @capacitor/core, so that is loaded inside the native app.
 * Without it every native feature silently falls back to "not supported".
 */
import type { CapacitorLike } from "./nativeSteps.ts";

export async function loadCapacitor(
  injected: CapacitorLike | undefined,
  core: () => Promise<{ registerPlugin: <T>(name: string) => T; platform: () => string }> = async () => {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    return { registerPlugin: <T>(name: string) => registerPlugin<T>(name) as T, platform: () => Capacitor.getPlatform() };
  },
): Promise<CapacitorLike | undefined> {
  if (injected?.isNativePlatform?.() !== true || injected.registerPlugin) return injected;
  const { registerPlugin, platform } = await core();
  // A plugin may only be registered once, and both the counter and the route recorder use it.
  const made = new Map<string, unknown>();
  const once = <T>(name: string): T => {
    if (!made.has(name)) made.set(name, registerPlugin<T>(name));
    return made.get(name) as T;
  };
  return { isNativePlatform: () => true, getPlatform: platform, registerPlugin: once };
}
