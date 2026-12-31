import { defineConfig, devices } from "@playwright/test";

// Project sites live under /<repository>/, not at the host root.
const baseURL = "http://127.0.0.1:43831/atlas-test/";

export default defineConfig({
  testDir: "tests",
  testMatch: "pages.mobile.ts",
  outputDir: "test-results/pages",
  use: { baseURL },
  webServer: {
    command: "npm run preview:pages -- --host 127.0.0.1",
    url: baseURL,
  },
  projects: [
    { name: "iphone-webkit", use: { ...devices["iPhone 13"], browserName: "webkit" } },
    { name: "android-chromium", use: { ...devices["Pixel 7"], browserName: "chromium" } },
  ],
});
