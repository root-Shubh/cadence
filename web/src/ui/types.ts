/** Plain shapes shared by the screens and the app shell. */
import type { CsvImportResult } from "../data/csv.ts";

export interface ProfileForm {
  readonly errors: readonly string[];
  readonly goalErrors: readonly string[];
  readonly notice: string | null;
  readonly importResult: CsvImportResult | null;
}
export const EMPTY_FORM: ProfileForm = { errors: [], goalErrors: [], notice: null, importResult: null };

/** What the Route screen shows about a recording in progress. */
export interface LiveRoute {
  readonly recording: boolean;
  readonly distanceM: number;
  readonly durationMs: number;
  readonly points: number;
  readonly ignored: number;
  readonly path: readonly { lat: number; lon: number }[];
}

/** The stride calibration card on Profile. */
export interface CalibrationView {
  readonly walking: { steps: number; distanceM: number } | null;
  readonly message: string | null;
}
export const IDLE_ROUTE: LiveRoute = { recording: false, distanceM: 0, durationMs: 0, points: 0, ignored: 0, path: [] };
