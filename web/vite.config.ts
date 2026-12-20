import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Relative asset paths: the same build is loaded from a file by the Android, iOS and desktop shells.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022" },
  test: { include: ["src/**/*.test.tsx"], environment: "node" },
});
