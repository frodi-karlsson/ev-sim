import path from "node:path";
import fs from "node:fs";

export const srcDir = import.meta.dirname;
export const projectDir = path.join(srcDir, "..");
export const dbDir = path.join(srcDir, "db");

const distMigrations = path.join(projectDir, "migrations");
const sourceMigrations = path.resolve(projectDir, "..", "migrations");
export const migrationsDir = fs.existsSync(distMigrations)
  ? distMigrations
  : sourceMigrations;
