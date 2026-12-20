/** Stride length from a measured walk: the distance GPS saw divided by the steps counted. */
export const CALIBRATION_MIN_STEPS = 50;
export const CALIBRATION_MIN_METRES = 30;
export const STRIDE_MIN_CM = 40;
export const STRIDE_MAX_CM = 120;

export type Calibration = { ok: true; strideCm: number } | { ok: false; reason: string };

export function calibrateStride(distanceM: number, steps: number): Calibration {
  if (!(steps >= CALIBRATION_MIN_STEPS)) return { ok: false, reason: `Walk at least ${CALIBRATION_MIN_STEPS} steps.` };
  if (!(distanceM >= CALIBRATION_MIN_METRES))
    return { ok: false, reason: `GPS measured under ${CALIBRATION_MIN_METRES} m. Walk further, outdoors.` };
  const strideCm = Math.round((distanceM * 100) / steps);
  if (strideCm < STRIDE_MIN_CM || strideCm > STRIDE_MAX_CM)
    return { ok: false, reason: `That gives ${strideCm} cm a step, which is not plausible. Try a longer, straighter walk.` };
  return { ok: true, strideCm };
}
