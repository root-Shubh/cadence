/** Port of ProfileValidation.kt. Messages are identical to the Kotlin app. */

export const SEXES = ["MALE", "FEMALE", "OTHER"] as const;
export type SexCode = (typeof SEXES)[number];

const inRange = (value: number, low: number, high: number) => value >= low && value <= high;

/** Human-readable problems with the inputs. An empty list means valid. */
export function validateProfile(input: {
  heightCm: number | null;
  weightKg: number | null;
  age: number | null;
  sex: string | null;
  strideOverrideCm: number | null;
}): string[] {
  const errors: string[] = [];
  const { heightCm, weightKg, age, sex, strideOverrideCm } = input;

  if (heightCm === null) errors.push("Height is required.");
  else if (!inRange(heightCm, 100, 250)) errors.push("Height must be between 100 and 250 cm.");

  if (weightKg === null) errors.push("Weight is required.");
  else if (!inRange(weightKg, 30, 300)) errors.push("Weight must be between 30 and 300 kg.");

  if (age === null) errors.push("Age is required.");
  else if (!Number.isInteger(age) || !inRange(age, 10, 100)) {
    errors.push("Age must be between 10 and 100 years.");
  }

  if (sex === null) errors.push("Sex is required.");
  else if (!(SEXES as readonly string[]).includes(sex)) errors.push("Sex must be MALE, FEMALE or OTHER.");

  if (strideOverrideCm !== null && !inRange(strideOverrideCm, 30, 120)) {
    errors.push("Stride override must be between 30 and 120 cm.");
  }
  return errors;
}
