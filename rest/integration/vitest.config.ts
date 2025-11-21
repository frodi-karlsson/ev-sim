import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.integration.ts"],
    env: {
      BASE_URL: process.env.BASE_URL,
    },
    watch: false,
  },
});
