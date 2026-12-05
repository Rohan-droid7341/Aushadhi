// Owner: Rohan (P2 / customer journey tests); Shared maintainer: Anjali
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./apps/customer/tests/e2e",
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "npm run dev -w @sasta/customer",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    env: { NEXT_PUBLIC_USE_MOCKS: "1" },
  },
});
