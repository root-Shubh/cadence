/** One route recording from Start to Stop: location source -> filter rules -> saved route. */
import { RouteStore } from "../data/routes.ts";
import type { LocationSource } from "../platform/location.ts";
import { RouteRecorder } from "../platform/routeRecorder.ts";
import type { LiveRoute } from "./types.ts";

export class RouteSession {
  private readonly recorder = new RouteRecorder();
  private readonly startedAtMs: number;
  private readonly stopWatching: () => void;
  private readonly onChange: () => void;
  private stopped = false;
  private readonly source: LocationSource;
  error: string | null = null;

  constructor(source: LocationSource, now: () => number, onChange: () => void) {
    this.source = source;
    this.startedAtMs = now();
    this.onChange = onChange;
    this.stopWatching = source.watch(
      (fix) => {
        if (this.stopped) return;
        this.error = null; // a fix arrived, so an earlier error no longer applies
        this.recorder.add(fix);
        onChange();
      },
      (message) => {
        this.error = message;
        onChange();
      },
    );
  }

  live(): LiveRoute {
    return {
      recording: !this.stopped,
      distanceM: this.recorder.distanceMeters,
      durationMs: this.recorder.durationMs,
      points: this.recorder.points.length,
      ignored: this.recorder.rejectedCount,
      path: this.recorder.points,
    };
  }

  /** Collects fixes still waiting on the device. */
  drain(): Promise<void> {
    return this.source.drain?.() ?? Promise.resolve();
  }

  /** Stops watching without saving. */
  discard(): void {
    this.stopped = true;
    this.stopWatching();
  }

  /** Stops watching and saves the route. Returns false when there was too little to save. */
  finish(store: RouteStore, id: string): boolean {
    this.stopped = true;
    this.stopWatching();
    if (this.recorder.points.length < 2) return false;
    store.save({
      id,
      startedAtMs: this.startedAtMs,
      distanceM: this.recorder.distanceMeters,
      durationMs: this.recorder.durationMs,
      points: [...this.recorder.points],
    });
    return true;
  }
}
