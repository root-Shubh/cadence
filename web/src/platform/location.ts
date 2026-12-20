/**
 * Where GPS fixes come from. Android records them in its step service (see device.ts), so routes
 * continue with the screen off; iOS and browsers use navigator.geolocation while the app is open.
 */
import type { Fix } from "./routeRecorder.ts";

export interface LocationSource {
  /** Starts watching. Returns a function that stops. Errors are reported as plain words. */
  watch(onFix: (fix: Fix) => void, onError: (message: string) => void): () => void;
  /** Delivers fixes still waiting on the device. Call before stopping. */
  drain?(): Promise<void>;
}

/** The part of `navigator.geolocation` that is used, so tests can supply a fake. */
export interface GeolocationLike {
  watchPosition(
    success: (p: { coords: { latitude: number; longitude: number; accuracy: number }; timestamp: number }) => void,
    error: (e: { code: number; message: string }) => void,
    options?: { enableHighAccuracy?: boolean; maximumAge?: number; timeout?: number },
  ): number;
  clearWatch(id: number): void;
}

export function describeLocationError(code: number): string {
  if (code === 1) return "Location is blocked. Allow location for Cadence in your settings, then try again.";
  if (code === 2) return "Your location is not available right now.";
  if (code === 3) return "Finding your location took too long.";
  return "Could not get your location.";
}

export function createWebLocationSource(geo: GeolocationLike | undefined): LocationSource | null {
  if (!geo) return null;
  return {
    watch(onFix, onError) {
      const id = geo.watchPosition(
        (p) => onFix({ lat: p.coords.latitude, lon: p.coords.longitude, t: p.timestamp, accuracyM: p.coords.accuracy }),
        (e) => onError(describeLocationError(e.code)),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
      );
      return () => geo.clearWatch(id);
    },
  };
}
