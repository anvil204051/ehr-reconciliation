import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.{test,spec}.{ts,tsx,js,jsx}"],
    exclude: ["dist/**", "**/node_modules/**", "**/.git/**"],
  },
});
