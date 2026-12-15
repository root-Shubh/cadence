import { Capacitor, registerPlugin } from "@capacitor/core";
import { createUnsupportedStepCounter, type StepCounterPlugin } from "./stepCounter.ts";

export type { StepCounterPlugin, StepPermission, StepReading } from "./stepCounter.ts";

/**
 * The native plugin is registered under one name. Android and iOS each ship an
 * implementation (STEPW-73); until then, and on the web, the fallback answers.
 */
const native = registerPlugin<StepCounterPlugin>("StepCounter");

export const stepCounter: StepCounterPlugin = Capacitor.isNativePlatform()
  ? native
  : createUnsupportedStepCounter();
