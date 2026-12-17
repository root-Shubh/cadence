/**
 * Port of app/src/main/java/com/cadence/domain/Metrics.kt (STEPW-70). Same formulas and
 * constants, so both apps give the same numbers for the same profile and steps.
 * Plain TypeScript with no platform imports: it runs on Android, iOS and the web.
 */

/** Biological sex used for BMR and stride estimates. "other" uses the average of the two. */
export type Sex = "male" | "female" | "other";

/** Assumption: resting metabolic rate is approximated as BMR * 1.1 for the whole day. */
export const RMR_FACTOR = 1.1;

/** Walking energy cost: kcal per kg of body weight per km walked. */
export const WALK_KCAL_PER_KG_KM = 0.5;

const STRIDE_FACTOR_MALE = 0.415;
const STRIDE_FACTOR_FEMALE = 0.413;

/** User body profile. `strideOverrideCm`, when set, replaces the height-based estimate. */
export interface Profile {
  readonly heightCm: number;
  readonly weightKg: number;
  readonly age: number;
  readonly sex: Sex;
  readonly strideOverrideCm?: number | null;
}

export interface DayMetrics {
  readonly steps: number;
  readonly distanceM: number;
  readonly activeKcal: number;
  readonly bmrKcal: number;
  readonly rmrKcal: number;
  readonly totalKcal: number;
}

function require(condition: boolean, message: string): void {
  if (!condition) throw new RangeError(message);
}

/** Builds a profile. Throws RangeError for a non-positive height, weight, age or override. */
export function createProfile(profile: Profile): Profile {
  require(profile.heightCm > 0, `heightCm must be > 0, was ${profile.heightCm}`);
  require(profile.weightKg > 0, `weightKg must be > 0, was ${profile.weightKg}`);
  require(profile.age > 0, `age must be > 0, was ${profile.age}`);
  const override = profile.strideOverrideCm;
  if (override !== undefined && override !== null) {
    require(override > 0, `strideOverrideCm must be > 0, was ${override}`);
  }
  return profile;
}

/** Mifflin-St Jeor basal metabolic rate in kcal/day. */
export function bmrKcal(weightKg: number, heightCm: number, age: number, sex: Sex): number {
  require(weightKg > 0, `weightKg must be > 0, was ${weightKg}`);
  require(heightCm > 0, `heightCm must be > 0, was ${heightCm}`);
  require(age > 0, `age must be > 0, was ${age}`);
  const base = 10.0 * weightKg + 6.25 * heightCm - 5.0 * age;
  const offset = sex === "male" ? 5.0 : sex === "female" ? -161.0 : (5.0 + -161.0) / 2.0;
  return base + offset;
}

/**
 * Stride length in cm. Order: the profile override if set (it always wins), then the
 * GPS-learned stride if given and positive, otherwise the height-based estimate.
 */
export function strideCm(
  heightCm: number,
  sex: Sex,
  overrideCm: number | null = null,
  learnedCm: number | null = null,
): number {
  if (overrideCm !== null) {
    require(overrideCm > 0, `strideOverrideCm must be > 0, was ${overrideCm}`);
    return overrideCm;
  }
  if (learnedCm !== null && learnedCm > 0) return learnedCm;
  require(heightCm > 0, `heightCm must be > 0, was ${heightCm}`);
  if (sex === "male") return heightCm * STRIDE_FACTOR_MALE;
  if (sex === "female") return heightCm * STRIDE_FACTOR_FEMALE;
  return (heightCm * (STRIDE_FACTOR_MALE + STRIDE_FACTOR_FEMALE)) / 2.0;
}

/** Computes all metrics for one day from a step count. Negative steps throw RangeError. */
export function computeDay(
  profile: Profile,
  steps: number,
  learnedCm: number | null = null,
): DayMetrics {
  createProfile(profile);
  require(steps >= 0, `steps must be >= 0, was ${steps}`);
  const stride = strideCm(
    profile.heightCm,
    profile.sex,
    profile.strideOverrideCm ?? null,
    learnedCm,
  );
  const distanceM = (steps * stride) / 100.0;
  const distanceKm = distanceM / 1000.0;
  const activeKcal = WALK_KCAL_PER_KG_KM * profile.weightKg * distanceKm;
  const bmr = bmrKcal(profile.weightKg, profile.heightCm, profile.age, profile.sex);
  const rmr = bmr * RMR_FACTOR;
  return {
    steps,
    distanceM,
    activeKcal,
    bmrKcal: bmr,
    rmrKcal: rmr,
    totalKcal: rmr + activeKcal,
  };
}
