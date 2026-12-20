/**
 * Profiles: the pure rules (port of ProfileCodec.kt's helpers and ProfileStore.kt) and the store.
 * The app has not shipped, so there is no older format to read: profiles are stored as one JSON
 * document, and anything unreadable loads as "no profiles" rather than throwing.
 */
import type { KeyValueStorage } from "./storage.ts";
import { validateProfile } from "./validation.ts";

/** Id of the first profile. */
export const DEFAULT_PROFILE_ID = "default";
export const MAX_PROFILE_NAME_LENGTH = 30;

export interface ProfileState {
  readonly id: string;
  readonly name: string;
  readonly heightCm: number;
  readonly weightKg: number;
  readonly age: number;
  /** "MALE", "FEMALE" or "OTHER"; empty until the profile has measurements. */
  readonly sex: string;
  readonly strideOverrideCm: number | null;
}

/** Error message for a profile name, or null when the trimmed name is 1 to 30 characters. */
export function profileNameError(raw: string): string | null {
  const name = raw.trim();
  if (name.length === 0) return "Name is required.";
  if ([...name].length > MAX_PROFILE_NAME_LENGTH) {
    return `Name must be ${MAX_PROFILE_NAME_LENGTH} characters or fewer.`;
  }
  return null;
}

/** "Me" for the first profile, then the lowest "Profile N" (N >= 2) not already used. */
export function defaultProfileName(existing: readonly ProfileState[]): string {
  if (existing.length === 0) return "Me";
  const names = new Set(existing.map((p) => p.name));
  let n = existing.length + 1;
  while (names.has(`Profile ${n}`)) n++;
  return `Profile ${n}`;
}

/** Which profile is active after `removedId` is deleted from `list` (the list before deletion). */
export function nextActiveId(
  list: readonly ProfileState[],
  removedId: string,
  currentActive: string | null,
): string | null {
  const remaining = list.filter((p) => p.id !== removedId);
  if (currentActive !== null && currentActive !== removedId && remaining.some((p) => p.id === currentActive)) {
    return currentActive;
  }
  return remaining[0]?.id ?? null;
}

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function asProfile(value: unknown): ProfileState | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const stride = v["strideOverrideCm"];
  if (typeof v["id"] !== "string" || v["id"].trim() === "") return null;
  if (typeof v["name"] !== "string" || typeof v["sex"] !== "string") return null;
  if (!isNumber(v["heightCm"]) || !isNumber(v["weightKg"]) || !isNumber(v["age"])) return null;
  if (stride !== null && !isNumber(stride)) return null;
  return {
    id: v["id"],
    name: v["name"],
    heightCm: v["heightCm"],
    weightKg: v["weightKg"],
    age: v["age"],
    sex: v["sex"],
    strideOverrideCm: stride,
  };
}

/** Decodes the stored document. Never throws; corrupt or inconsistent input gives an empty list. */
export function decodeProfiles(raw: string | null): ProfileState[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const profiles = parsed.map(asProfile);
    if (profiles.some((p) => p === null)) return [];
    const list = profiles as ProfileState[];
    return new Set(list.map((p) => p.id)).size === list.length ? list : [];
  } catch {
    return [];
  }
}

const KEY_PROFILES = "cadence.profiles";
const KEY_ACTIVE = "cadence.activeProfileId";

export class ProfileStore {
  private readonly storage: KeyValueStorage;
  private readonly newId: () => string;
  constructor(storage: KeyValueStorage, newId: () => string = () => crypto.randomUUID()) {
    this.storage = storage;
    this.newId = newId;
  }

  listProfiles(): ProfileState[] {
    return decodeProfiles(this.storage.get(KEY_PROFILES));
  }

  /** The active profile, or null when there are no profiles. */
  load(): ProfileState | null {
    return this.activeIn(this.listProfiles());
  }

  activeProfileId(): string | null {
    return this.load()?.id ?? null;
  }

  /**
   * Validates and saves `state` over the active profile, keeping its id and name. With no profile
   * yet, creates the first one. Throws Error with every message when invalid.
   */
  save(state: Omit<ProfileState, "id" | "name"> & { id?: string; name?: string }): void {
    const errors = validateProfile({
      heightCm: state.heightCm,
      weightKg: state.weightKg,
      age: state.age,
      sex: state.sex,
      strideOverrideCm: state.strideOverrideCm,
    });
    if (errors.length > 0) throw new Error(errors.join(" "));

    const all = this.listProfiles();
    const active = this.activeIn(all);
    if (active === null) {
      const proposed = (state.name ?? "").trim();
      const name = profileNameError(proposed) === null ? proposed : "Me";
      this.write([{ ...state, id: DEFAULT_PROFILE_ID, name }], DEFAULT_PROFILE_ID);
    } else {
      this.write(
        all.map((p) => (p.id === active.id ? { ...state, id: active.id, name: active.name } : p)),
        active.id,
      );
    }
  }

  /** Adds a profile with no measurements and selects it. */
  addProfile(name: string): ProfileState {
    const error = profileNameError(name);
    if (error !== null) throw new Error(error);
    const all = this.listProfiles();
    const profile: ProfileState = {
      id: all.length === 0 ? DEFAULT_PROFILE_ID : this.newId(),
      name: name.trim(),
      heightCm: 0,
      weightKg: 0,
      age: 0,
      sex: "",
      strideOverrideCm: null,
    };
    this.write([...all, profile], profile.id);
    return profile;
  }

  rename(id: string, name: string): void {
    const error = profileNameError(name);
    if (error !== null) throw new Error(error);
    const all = this.listProfiles();
    if (!all.some((p) => p.id === id)) throw new Error("Unknown profile");
    this.write(
      all.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)),
      this.activeProfileId(),
    );
  }

  select(id: string): void {
    const all = this.listProfiles();
    if (!all.some((p) => p.id === id)) throw new Error("Unknown profile");
    this.write(all, id);
  }

  /** Deletes one profile. If it was active, the first remaining profile becomes active. */
  deleteProfile(id: string): void {
    const all = this.listProfiles();
    const next = nextActiveId(all, id, this.activeProfileId());
    this.write(
      all.filter((p) => p.id !== id),
      next,
    );
  }

  /** Deletes all profile data. */
  clear(): void {
    this.storage.remove(KEY_PROFILES);
    this.storage.remove(KEY_ACTIVE);
  }

  private activeIn(all: readonly ProfileState[]): ProfileState | null {
    const stored = this.storage.get(KEY_ACTIVE);
    return all.find((p) => p.id === stored) ?? all[0] ?? null;
  }

  private write(profiles: readonly ProfileState[], activeId: string | null): void {
    this.storage.set(KEY_PROFILES, JSON.stringify(profiles));
    if (activeId === null) this.storage.remove(KEY_ACTIVE);
    else this.storage.set(KEY_ACTIVE, activeId);
  }
}
