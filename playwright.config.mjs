import process from "node:process";
import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT || 8471);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    locale: "es-ES",
    baseURL: `http://localhost:${port}`,
    launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] }
  },
  webServer: {
    command: "node scripts/serve.mjs",
    env: { PORT: String(port), ROOT: process.env.ROOT || "" },
    url: `http://localhost:${port}/`,
    reuseExistingServer: false
  }
});
