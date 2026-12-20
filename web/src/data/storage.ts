/**
 * The only storage the data layer touches: a small string key-value store. The web build backs
 * it with localStorage; native builds can swap in Capacitor Preferences without touching any
 * rule in this folder (STEPW-71). Reads never throw: unreadable storage looks empty.
 */
export interface KeyValueStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

/** In memory. Used by tests and as the fallback when the browser blocks storage. */
export class MemoryStorage implements KeyValueStorage {
  private readonly values = new Map<string, string>();
  get(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  set(key: string, value: string): void {
    this.values.set(key, value);
  }
  remove(key: string): void {
    this.values.delete(key);
  }
}

/** Wraps a Web Storage object (localStorage). Storage that throws behaves as empty. */
export class WebStorage implements KeyValueStorage {
  private readonly backing: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  constructor(backing: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
    this.backing = backing;
  }
  get(key: string): string | null {
    try {
      return this.backing.getItem(key);
    } catch {
      return null;
    }
  }
  set(key: string, value: string): void {
    try {
      this.backing.setItem(key, value);
    } catch {
      // Storage is full or blocked; the value is simply not saved.
    }
  }
  remove(key: string): void {
    try {
      this.backing.removeItem(key);
    } catch {
      // Nothing to remove from unreadable storage.
    }
  }
}
