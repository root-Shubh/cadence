import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileStore } from "../data/profiles.ts";
import { MemoryStorage } from "../data/storage.ts";
import { createUnsupportedStepCounter, type StepCounterPlugin } from "../platform/stepCounter.ts";
import { loadSampleData, saveGoals, saveProfile } from "./actions.ts";
import { loadModel } from "./model.ts";
import { ProfileScreen, RouteScreen, Shell, TodayScreen, TrendScreen, type ProfileHandlers, type RouteHandlers } from "./screens.tsx";
import { Onboarding } from "./Onboarding.tsx";
import { EMPTY_FORM, IDLE_ROUTE } from "./types.ts";

const today = "2026-12-18";
const good = { height: "170", weight: "70", age: "30", sex: "MALE", stride: "" };
const web = createUnsupportedStepCounter();
const phone = (steps: number): StepCounterPlugin => ({
  ...web,
  isAvailable: async () => ({ available: true }),
  checkPermission: async () => ({ status: "granted" }),
  readToday: async () => ({ stepsToday: steps, readAtMs: 0 }),
});
const noop = () => undefined;
const profileHandlers: ProfileHandlers = {
  onSelect: noop, onAdd: noop, onRename: noop, onDelete: noop, onSaveProfile: noop, onSaveGoals: noop,
  onExport: noop, onImport: noop, onSample: noop, onClearHistory: noop, onTheme: noop, onCalibrateStart: noop, onCalibrateFinish: noop,
};
const routeHandlers: RouteHandlers = { onStart: noop, onStop: noop, onExport: noop, onDelete: noop };
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);

describe("Today", () => {
  it("fresh app: asks for a profile and a goal, and says counting is unavailable", async () => {
    const m = await loadModel(new MemoryStorage(), web, today);
    const out = html(<TodayScreen onCounting={() => undefined} m={m} onAllow={noop} />);
    expect(out).toMatch(/Add your profile to see calories/);
    expect(out).toMatch(/Set a daily goal in Profile/);
    expect(out).toMatch(/no step counter/);
    expect(out).toMatch(/id="distance">-</);
  });

  it("with a phone counter, profile and goal: steps, distance and calories", async () => {
    const s = new MemoryStorage();
    saveProfile(s, good);
    saveGoals(s, { daily: "10000", weekly: "", monthly: "" });
    const m = await loadModel(s, phone(5000), today);
    const out = html(<TodayScreen onCounting={() => undefined} m={m} onAllow={noop} />);
    expect(out).toMatch(/id="steps-today">5,000</);
    expect(out).toMatch(/5,000 of 10,000 steps today \(50%\)/);
    expect(out).toMatch(/id="distance">3\.53 km</); // 5000 steps * 70.55 cm = 3527.5 m
    expect(out).toMatch(/BMR kcal/);
    expect(out).not.toMatch(/no step counter/);
  });

  it("the goal ring arc shows the share of the goal, and a full empty track without a goal", async () => {
    const circumference = 2 * Math.PI * 102;
    const s = new MemoryStorage();
    saveGoals(s, { daily: "10000", weekly: "", monthly: "" });
    const half = html(<TodayScreen onCounting={() => undefined} m={await loadModel(s, phone(5000), today)} onAllow={noop} />);
    const offset = Number(/class="arc"[^>]*stroke-dashoffset="([\d.]+)"/.exec(half)?.[1]);
    expect(offset).toBeCloseTo(circumference / 2, 1);
    const over = html(<TodayScreen onCounting={() => undefined} m={await loadModel(s, phone(25000), today)} onAllow={noop} />);
    expect(Number(/class="arc"[^>]*stroke-dashoffset="([\d.]+|0)"/.exec(over)?.[1])).toBe(0);
    const none = html(<TodayScreen onCounting={() => undefined} m={await loadModel(new MemoryStorage(), phone(5000), today)} onAllow={noop} />);
    expect(Number(/class="arc"[^>]*stroke-dashoffset="([\d.]+)"/.exec(none)?.[1])).toBeCloseTo(circumference, 1);
  });

  it("asks for permission, with different words once it was denied", async () => {
    const ask: StepCounterPlugin = { ...phone(0), checkPermission: async () => ({ status: "prompt" }) };
    expect(html(<TodayScreen onCounting={() => undefined} m={await loadModel(new MemoryStorage(), ask, today)} onAllow={noop} />)).toMatch(/Allow step counting/);
    const denied: StepCounterPlugin = { ...phone(0), checkPermission: async () => ({ status: "denied" }) };
    expect(html(<TodayScreen onCounting={() => undefined} m={await loadModel(new MemoryStorage(), denied, today)} onAllow={noop} />)).toMatch(/blocked/);
  });
});

describe("Trend", () => {
  it("empty state, then sample data with an average", async () => {
    const s = new MemoryStorage();
    expect(html(<TrendScreen m={await loadModel(s, web, today)} windowDays={7} onWindow={noop} />)).toMatch(/No step history/);
    loadSampleData(s, today);
    const seven = html(<TrendScreen m={await loadModel(s, web, today)} windowDays={7} onWindow={noop} />);
    expect(seven).toMatch(/steps a day on average/);
    expect(seven.match(/class="bar/g) ?? []).toHaveLength(7);
    const thirty = html(<TrendScreen m={await loadModel(s, web, today)} windowDays={30} onWindow={noop} />);
    expect(thirty.match(/class="bar/g) ?? []).toHaveLength(30);
  });
});

describe("Route", () => {
  it("cannot start without a location source, and says why", async () => {
    const m = await loadModel(new MemoryStorage(), web, today);
    const out = html(<RouteScreen m={m} live={IDLE_ROUTE} locationSupported={false} message={null} on={routeHandlers} />);
    expect(out).toMatch(/cannot share its location/);
    expect(out).toMatch(/id="route-start"[^>]*disabled/);
  });
});

describe("Profile", () => {
  it("escapes names and errors", async () => {
    const s = new MemoryStorage();
    new ProfileStore(s).addProfile("<script>alert(1)</script>");
    const m = await loadModel(s, web, today);
    const out = html(<ProfileScreen calibration={null} m={m} form={{ ...EMPTY_FORM, errors: ["<b>x</b>"] }} formKey={0} theme="system" on={profileHandlers} />);
    expect(out).not.toMatch(/<script>|<b>x/);
    expect(out).toMatch(/&lt;script&gt;/);
  });

  it("a corrupt profile store shows the empty Profile screen, not a crash", async () => {
    const s = new MemoryStorage();
    s.set("cadence.profiles", "garbage");
    const m = await loadModel(s, web, today);
    expect(html(<ProfileScreen calibration={null} m={m} form={EMPTY_FORM} formKey={0} theme="system" on={profileHandlers} />)).toMatch(/No profile yet/);
  });
});

describe("Shell", () => {
  it("marks the open tab and offers the four sections", () => {
    const out = html(
      <Shell tab="trend" onTab={noop}>
        <p>body</p>
      </Shell>,
    );
    expect(out).toMatch(/data-tab="trend"[^>]*aria-current="true"|aria-current="true"[^>]*data-tab="trend"/);
    for (const t of ["today", "trend", "route", "profile"]) expect(out).toContain(`data-tab="${t}"`);
    expect(out).toMatch(/id="screen-trend"/);
  });
});

describe("Trend chart (STEPW-79)", () => {
  const withGoal = async () => {
    const s = new MemoryStorage();
    loadSampleData(s, today);
    saveGoals(s, { daily: "8000", weekly: "", monthly: "" });
    return loadModel(s, web, today);
  };

  it("draws a labelled goal line, a baseline and one hit column per day", async () => {
    const out = html(<TrendScreen m={await withGoal()} windowDays={7} onWindow={noop} />);
    expect(out).toMatch(/class="goal-line"/);
    expect(out).toMatch(/class="chart-key"/);
    expect(out).toMatch(/>Goal 8,000</);
    expect(out).toMatch(/class="axis"/);
    expect(out.match(/class="hit"/g) ?? []).toHaveLength(7);
    expect(out).toMatch(/>Today</);
  });

  it("without a goal there is no goal line, and a 30 day chart labels only a few days", async () => {
    const s = new MemoryStorage();
    loadSampleData(s, today);
    const out = html(<TrendScreen m={await loadModel(s, web, today)} windowDays={30} onWindow={noop} />);
    expect(out).not.toMatch(/goal-line/);
    expect(out.match(/class="hit"/g) ?? []).toHaveLength(30);
    expect((out.match(/class="tick"[^>]*text-anchor="middle"/g) ?? []).length).toBeLessThanOrEqual(6);
  });

  it("every day has an accessible name and the chart has a table alternative", async () => {
    const out = html(<TrendScreen m={await withGoal()} windowDays={7} onWindow={noop} />);
    expect(out).toMatch(/aria-label="[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}: [\d,]+ steps · \d+% of the goal"/);
    expect(out).toMatch(/<summary>View as table<\/summary>/);
    expect(out).toMatch(/<th scope="col">Of goal<\/th>/);
  });

  it("shows the weekday averages with a value on every day that has data", async () => {
    const out = html(<TrendScreen m={await withGoal()} windowDays={7} onWindow={noop} />);
    expect(out).toMatch(/id="weekday-strip"/);
    expect(out.match(/class="wd"/g) ?? []).toHaveLength(7);
    expect(out).toMatch(/steps on average/);
  });

  it("an empty history still draws an empty chart and says so", async () => {
    const out = html(<TrendScreen m={await loadModel(new MemoryStorage(), web, today)} windowDays={7} onWindow={noop} />);
    expect(out).toMatch(/No step history/);
    expect(out.match(/class="bar missing"/g) ?? []).toHaveLength(7);
  });
});

describe("Appearance", () => {
  it("offers device, dark and light, with the current choice pressed", async () => {
    const m = await loadModel(new MemoryStorage(), web, today);
    const out = html(<ProfileScreen calibration={null} m={m} form={EMPTY_FORM} formKey={0} theme="light" on={profileHandlers} />);
    expect(out).toMatch(/id="appearance"/);
    expect(out).toMatch(/data-theme="light"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-theme="light"/);
    expect(out).toMatch(/data-theme="dark"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*data-theme="dark"/);
  });
});

describe("Onboarding", () => {
  const on = { onSaveProfile: () => [], onSaveGoal: () => [], onAllowSteps: noop, onDone: noop };
  it("starts with the privacy promise and a way to skip", () => {
    const out = html(<Onboarding canCount={false} permissionNeeded={false} on={on} />);
    expect(out).toMatch(/Your data stays on this device/);
    expect(out).toMatch(/id="onboarding-start"/);
    expect(out).toMatch(/id="onboarding-skip"/);
    expect(out).toMatch(/aria-label="Step 1 of 3"/);
  });
});
