import { budgetEnabled } from "./src/config/features.ts"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? "/",
  plugins: [react()],
  build: { rolldownOptions: { input: ["index.html", "v2.html"] } },
  // Inline the switch before Vite discovers lazy route imports.
  define: { "import.meta.env.OLV_BUDGET_ROUTES": budgetEnabled },
  test: {
    environment: "jsdom",
    fileParallelism: false,
    globals: true,
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: "./src/tests/setup.ts",
    testTimeout: 15_000,
  },
})
