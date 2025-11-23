import path from "path/posix";

export const srcDir = import.meta.dirname;
export const dbDir = path.join(srcDir, "db");
export const migrationsDir = path.join(dbDir, "migrations");
