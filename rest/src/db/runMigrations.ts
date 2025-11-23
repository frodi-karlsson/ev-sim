import pg from "pg";
import { getMigrationFiles } from "./db.js";
import { baseLogger } from "../log.js";
import assert from "node:assert";
import { migrationsDir } from "../paths.js";

const { Pool } = pg;

async function run() {
  const DATABASE_URL = process.env.DATABASE_URL;
  assert(DATABASE_URL, "DATABASE_URL env var is required");

  const pool = new Pool({ connectionString: DATABASE_URL });
  const client = await pool.connect();

  try {
    baseLogger.info({ migrationsDir }, "Starting migration job...");
    const migrations = getMigrationFiles();

    assert(migrations.length, "No migration files found");

    for (const migration of migrations) {
      baseLogger.info(
        { migration: migration.substring(0, 50) + "..." },
        "Applying migration",
      );
      await client.query(migration);
    }

    baseLogger.info("Migration job finished successfully.");
  } catch (err) {
    baseLogger.error({ err }, "Migration failed");
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
