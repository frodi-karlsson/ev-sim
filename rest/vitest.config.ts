import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    isolate: false,
    fileParallelism: true,
    include: ["src/**/*.test.ts"],
    watch: false,
  },
});
