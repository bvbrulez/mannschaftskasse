// Browser-Tests gegen die gebaute Datei dist/mannschaftskasse.html (vorher: npm run build)
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.js",
  fullyParallel: true,
  reporter: process.env.CI ? "github" : "list",
  use: { channel: "chrome", locale: "de-DE", timezoneId: "Europe/Berlin" },
  projects: [
    { name: "handy", use: { viewport: { width: 400, height: 860 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 900 } } },
  ],
});
