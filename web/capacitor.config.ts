import type { CapacitorConfig } from "@capacitor/cli";

// Offline app: no server.url, no remote content. All data stays on the device.
const config: CapacitorConfig = {
  appId: "com.rootshubh.cadence",
  appName: "Cadence",
  webDir: "dist",
  loggingBehavior: "none",
};

export default config;
