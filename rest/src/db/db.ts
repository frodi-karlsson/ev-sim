import { randomUUID, UUID } from "node:crypto";
import fs from "node:fs";
import { migrationsDir } from "../paths.js";
import path from "node:path/posix";

export type Saved<T> = T & {
  id: string;
  created_at: Date;
  updated_at: Date;
};

export type Unsaved<T> = Omit<T, "id">;

export function uuid(): UUID {
  return randomUUID();
}

export function isUuid(id: string): boolean {
  const partitions = id.split("-");
  return (
    partitions.length === 5 &&
    [8, 4, 4, 4, 12].every(
      (expected, index) => partitions[index].length === expected,
    )
  );
}

export function getMigrationFiles(): string[] {
  return fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => {
      const aNum = parseInt(a.split("-")[0], 10);
      const bNum = parseInt(b.split("-")[0], 10);
      return aNum - bNum;
    })
    .map((name) => fs.readFileSync(path.join(migrationsDir, name), "utf8"));
}
