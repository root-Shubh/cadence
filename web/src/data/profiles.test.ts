import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_PROFILE_ID,
  ProfileStore,
  decodeProfiles,
  defaultProfileName,
  nextActiveId,
  profileNameError,
  type ProfileState,
} from "./profiles.ts";
import { MemoryStorage, WebStorage } from "./storage.ts";

const body = { heightCm: 170, weightKg: 70, age: 30, sex: "MALE", strideOverrideCm: null };
const p = (id: string, name = id): ProfileState => ({ ...body, id, name });
const makeStore = () => {
  let n = 0;
  const storage = new MemoryStorage();
  return { storage, store: new ProfileStore(storage, () => `id-${++n}`) };
};

describe("profile rules (from ProfileCodecTest.kt)", () => {
  it("next active keeps the current one when it survives", () => {
    assert.equal(nextActiveId([p("a"), p("b"), p("c")], "b", "c"), "c");
  });
  it("falls back to the first remaining when the active one is deleted", () => {
    assert.equal(nextActiveId([p("a"), p("b"), p("c")], "a", "a"), "b");
  });
  it("is null when the last profile is deleted", () => {
    assert.equal(nextActiveId([p("a")], "a", "a"), null);
  });
  it("falls back when the current active id is unknown", () => {
    assert.equal(nextActiveId([p("a"), p("b")], "a", "zzz"), "b");
  });
  it("name rules", () => {
    assert.equal(profileNameError("  "), "Name is required.");
    assert.equal(profileNameError("Ann"), null);
    assert.equal(profileNameError("x".repeat(30)), null);
    assert.equal(profileNameError("x".repeat(31)), "Name must be 30 characters or fewer.");
    assert.equal(profileNameError("  " + "x".repeat(30) + "  "), null, "trimmed before counting");
  });
  it("default names count up and skip used names", () => {
    assert.equal(defaultProfileName([]), "Me");
    assert.equal(defaultProfileName([p("a", "Me")]), "Profile 2");
    assert.equal(defaultProfileName([p("a", "Me"), p("b", "Profile 3")]), "Profile 4");
    assert.equal(defaultProfileName([p("a", "Me"), p("b", "Sam")]), "Profile 3");
  });
});

describe("decodeProfiles", () => {
  it("any corrupt input gives an empty list and never throws", () => {
    const bad = [
      null, "", "not json", "{}", "[1]", "[null]", "[{}]",
      JSON.stringify([{ ...p("a"), heightCm: "tall" }]),
      JSON.stringify([{ ...p("a"), id: " " }]),
      JSON.stringify([{ ...p("a"), strideOverrideCm: "x" }]),
      JSON.stringify([p("a"), p("a")]), // duplicate ids
      JSON.stringify([{ ...p("a"), age: null }]),
    ];
    for (const raw of bad) assert.deepEqual(decodeProfiles(raw), [], String(raw));
  });
  it("names with commas, pipes, quotes and newlines survive", () => {
    const list = [p("a", 'A|B,"C"\nD\\E')];
    assert.deepEqual(decodeProfiles(JSON.stringify(list)), list);
  });
});

describe("ProfileStore", () => {
  it("starts empty", () => {
    const { store } = makeStore();
    assert.equal(store.load(), null);
    assert.equal(store.activeProfileId(), null);
    assert.deepEqual(store.listProfiles(), []);
  });
  it("first save creates the default profile named Me", () => {
    const { store } = makeStore();
    store.save(body);
    assert.deepEqual(store.load(), { ...body, id: DEFAULT_PROFILE_ID, name: "Me" });
  });
  it("first save keeps a valid supplied name and replaces an invalid one", () => {
    const a = makeStore();
    a.store.save({ ...body, name: " Ann " });
    assert.equal(a.store.load()?.name, "Ann");
    const b = makeStore();
    b.store.save({ ...body, name: "" });
    assert.equal(b.store.load()?.name, "Me");
  });
  it("save over an existing profile keeps its id and name, and changes only the active one", () => {
    const { store } = makeStore();
    store.save(body);
    store.addProfile("Sam");
    store.save({ ...body, heightCm: 180 });
    const [me, sam] = store.listProfiles();
    assert.equal(me?.heightCm, 170);
    assert.equal(sam?.heightCm, 180);
    assert.equal(sam?.name, "Sam");
    assert.equal(sam?.id, "id-1");
  });
  it("invalid save throws every message and stores nothing", () => {
    const { store } = makeStore();
    assert.throws(() => store.save({ ...body, heightCm: 5, age: 2 }), /Height must be.*Age must be/);
    assert.equal(store.load(), null);
  });
  it("add selects the new profile; the first gets the default id", () => {
    const { store } = makeStore();
    assert.equal(store.addProfile("  Me ").id, DEFAULT_PROFILE_ID);
    assert.equal(store.addProfile("Sam").id, "id-1");
    assert.equal(store.activeProfileId(), "id-1");
    assert.throws(() => store.addProfile(" "), /Name is required/);
    assert.equal(store.listProfiles().length, 2);
  });
  it("rename, select and unknown ids", () => {
    const { store } = makeStore();
    store.addProfile("Me");
    store.addProfile("Sam");
    store.rename("id-1", "Samir");
    store.select(DEFAULT_PROFILE_ID);
    assert.equal(store.load()?.id, DEFAULT_PROFILE_ID);
    assert.equal(store.listProfiles()[1]?.name, "Samir");
    assert.throws(() => store.rename("nope", "X"), /Unknown profile/);
    assert.throws(() => store.select("nope"), /Unknown profile/);
    assert.throws(() => store.rename(DEFAULT_PROFILE_ID, ""), /Name is required/);
  });
  it("deleting the active profile activates the first remaining; deleting the last empties", () => {
    const { store } = makeStore();
    store.addProfile("Me");
    store.addProfile("Sam"); // active
    store.deleteProfile("id-1");
    assert.equal(store.activeProfileId(), DEFAULT_PROFILE_ID);
    store.deleteProfile(DEFAULT_PROFILE_ID);
    assert.equal(store.load(), null);
  });
  it("deleting a non-active profile keeps the active one", () => {
    const { store } = makeStore();
    store.addProfile("Me");
    store.addProfile("Sam");
    store.select(DEFAULT_PROFILE_ID);
    store.deleteProfile("id-1");
    assert.equal(store.activeProfileId(), DEFAULT_PROFILE_ID);
  });
  it("clear removes everything", () => {
    const { store, storage } = makeStore();
    store.save(body);
    store.clear();
    assert.equal(store.load(), null);
    assert.equal(storage.get("cadence.profiles"), null);
  });
  it("a new store over the same storage sees the saved data", () => {
    const { storage, store } = makeStore();
    store.save(body);
    assert.deepEqual(new ProfileStore(storage).load(), store.load());
  });
  it("corrupt stored data loads as empty and the store recovers on the next save", () => {
    const { storage, store } = makeStore();
    storage.set("cadence.profiles", "{{{");
    assert.equal(store.load(), null);
    store.save(body);
    assert.equal(store.load()?.heightCm, 170);
  });
});

describe("WebStorage", () => {
  it("storage that throws behaves as empty and never throws", () => {
    const boom = () => {
      throw new Error("blocked");
    };
    const s = new WebStorage({ getItem: boom, setItem: boom, removeItem: boom });
    assert.equal(s.get("k"), null);
    s.set("k", "v");
    s.remove("k");
    assert.equal(new ProfileStore(s).load(), null);
  });
});
