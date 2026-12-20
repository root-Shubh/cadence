/**
 * The native "StepCounter" plugin beyond reading steps: goals for the widgets, clearing, and the
 * route recording that the Android service keeps running with the screen off.
 */
import type { LocationSource } from "./location.ts";
import type { Fix } from "./routeRecorder.ts";

export interface DevicePlugin {
  setGoals(goals: { daily: number; weekly: number; monthly: number }): Promise<void>;
  clearSteps(): Promise<void>;
  startRoute(): Promise<void>;
  readRoute(options: { from: number }): Promise<{ recording: boolean; fixes: unknown[] }>;
  stopRoute(): Promise<void>;
}

/** A native fix is [lat, lon, time, accuracy]. Anything else gives null. */
export function decodeFix(raw: unknown): Fix | null {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const [lat, lon, t, accuracyM] = raw as [number, number, number, number];
  return { lat, lon, t, accuracyM };
}

export const ROUTE_POLL_MS = 2000;

/** Route fixes collected by the Android service, delivered through the LocationSource contract. */
export function createServiceLocationSource(plugin: DevicePlugin, pollMs = ROUTE_POLL_MS): LocationSource {
  let current: (() => Promise<void>) | null = null;
  return {
    watch(onFix, onError) {
      let from = 0;
      let stopped = false;
      let reading: Promise<void> = Promise.resolve();
      const read = () => {
        reading = reading.then(async () => {
          try {
            const { fixes } = await plugin.readRoute({ from });
            from += fixes.length;
            for (const raw of fixes) {
              const fix = decodeFix(raw);
              if (fix) onFix(fix);
            }
          } catch {
            onError("Could not read the route from the phone.");
          }
        });
        return reading;
      };
      current = read;
      let timer: ReturnType<typeof setInterval> | undefined;
      void plugin.startRoute().then(
        () => {
          if (!stopped) timer = setInterval(() => void read(), pollMs);
        },
        (err: unknown) => onError(err instanceof Error ? err.message : "Could not start recording."),
      );
      return () => {
        stopped = true;
        clearInterval(timer);
        current = null;
        void plugin.stopRoute();
      };
    },
    drain: () => current?.() ?? Promise.resolve(),
  };
}
