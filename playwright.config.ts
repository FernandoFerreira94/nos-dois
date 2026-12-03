import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL: "http://localhost:4173", trace: "off", ...devices["iPhone 13"], browserName: "chromium" },
  webServer: {
    command: "npm run build && node --import tsx e2e/servidor.ts",
    url: "http://localhost:4173/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
