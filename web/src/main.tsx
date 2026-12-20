/** Browser entry: builds the device pieces once and mounts the app. All logic lives in app/ and ui/. */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { WebStorage } from "./data/storage.ts";
import { loadCapacitor } from "./platform/capacitor.ts";
import { createServiceLocationSource, type DevicePlugin } from "./platform/device.ts";
import { createWebLocationSource } from "./platform/location.ts";
import { selectStepCounter, type CapacitorLike } from "./platform/nativeSteps.ts";
import { localIsoDate } from "./ui/format.ts";
import { applyTheme, loadTheme } from "./ui/theme.ts";
import "./styles/tokens.css";
import "./styles/app.css";

const storage = new WebStorage(window.localStorage);
// Apply the saved theme before the first paint so a forced light or dark theme never flashes.
applyTheme(document.documentElement, loadTheme(storage));

async function start() {
  const cap = await loadCapacitor((window as unknown as { Capacitor?: CapacitorLike }).Capacitor);
  // Inside the Android or iOS app Capacitor provides the native counter; a browser cannot count steps.
  const stepCounter = selectStepCounter(cap, storage, () => localIsoDate(new Date()));
  // Android records routes in its step service; iOS and browsers use the web view's location.
  const android = cap?.isNativePlatform?.() === true && cap.getPlatform?.() === "android";
  const device = android ? (cap.registerPlugin?.<DevicePlugin>("StepCounter") ?? null) : null;
  const location = device ? createServiceLocationSource(device) : createWebLocationSource(navigator.geolocation);

  createRoot(document.getElementById("app")!).render(
    <StrictMode>
      <App storage={storage} stepCounter={stepCounter} location={location} device={device} />
    </StrictMode>,
  );
}

void start();
