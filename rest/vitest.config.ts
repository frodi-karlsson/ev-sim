import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    isolate: false,
    fileParallelism: true,
    include: ["src/**/*.test.ts"],
    watch: false,
    hookTimeout: 30_000, // we set up a testcontainer :( takes a bit longer
  },
});
