import assert from "node:assert";
import { Pool } from "pg";
import { PostgreSqlContainer } from "@testcontainers/postgresql";
import { getMigrationFiles, Saved, uuid } from "../db/db.js";
import { Device } from "../proto/devices/v1/device_pb.js";
import { Raw } from "../util/rpc.js";
import { baseLogger } from "../log.js";

export interface DeviceRow {
  name: string;
  location: {
    coordinates: [number, number];
  };
  charge: number;
  is_charging: boolean;
  description: string | null;
}

export interface DeviceStore extends AsyncDisposable {
  pool: Pool;
  getById(id: string): Promise<Saved<Raw<Device>> | null>;
  getAll(): Promise<Saved<Raw<Device>>[]>;
  insert(device: Raw<Device>): Promise<Saved<Raw<Device>>>;
  update(
    id: string,
    patch: Partial<Raw<Device>>,
  ): Promise<Saved<Raw<Device>> | null>;
  delete(id: string): Promise<boolean>;
}

function rowToDevice(row: Saved<DeviceRow>): Saved<Raw<Device>> {
  const coords = row.location.coordinates;
  return {
    id: row.id,
    name: row.name,
    longitude: coords[0],
    latitude: coords[1],
    charge: row.charge,
    isCharging: row.is_charging,
    description: row.description,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function deviceToRow(device: Raw<Device>): DeviceRow {
  return {
    name: device.name,
    location: {
      coordinates: [device.longitude, device.latitude],
    },
    charge: device.charge,
    is_charging: device.isCharging,
    description: device.description ?? null,
  };
}

function locationToPostGIS(location: {
  longitude: number;
  latitude: number;
}): string {
  return `SRID=4326;POINT(${location.longitude} ${location.latitude})`;
}

export function createDeviceStore(pool: Pool): DeviceStore {
  return {
    pool,
    async [Symbol.asyncDispose]() {
      await pool.end();
    },
    async getById(id: string): Promise<Saved<Raw<Device>> | null> {
      const result = await pool.query(
        `SELECT id, name, ST_AsGeoJSON(location)::json as location, charge, is_charging, description, created_at, updated_at
         FROM devices WHERE id = $1`,
        [id],
      );
      return result.rows.length > 0 ? rowToDevice(result.rows[0]) : null;
    },

    async getAll(): Promise<Saved<Raw<Device>>[]> {
      const result = await pool.query(
        `SELECT id, name, ST_AsGeoJSON(location)::json as location, charge, is_charging, description, created_at, updated_at
         FROM devices ORDER BY created_at DESC`,
      );
      return result.rows.map(rowToDevice);
    },

    async insert(device: Raw<Device>): Promise<Saved<Raw<Device>>> {
      const row = deviceToRow(device);
      const id = uuid();
      const result = await pool.query(
        `INSERT INTO devices (name, location, charge, is_charging, description, id)
         VALUES ($1, ST_GeogFromText($2), $3, $4, $5, $6)
         RETURNING id, name, ST_AsGeoJSON(location)::json as location, charge, is_charging, description, created_at, updated_at`,
        [
          row.name,
          locationToPostGIS({
            longitude: row.location.coordinates[0],
            latitude: row.location.coordinates[1],
          }),
          row.charge,
          row.is_charging,
          row.description,
          id,
        ],
      );
      return rowToDevice(result.rows[0]);
    },

    async update(
      id: string,
      patchDevice: Partial<Raw<Device>>,
    ): Promise<Saved<Raw<Device>> | null> {
      const patch = deviceToRow(patchDevice as Raw<Device>);
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (patch.name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(patch.name);
      }
      if (patch.location !== undefined) {
        updates.push(`location = ST_GeogFromText($${paramIndex++})`);
        values.push(
          locationToPostGIS({
            longitude: patch.location.coordinates[0],
            latitude: patch.location.coordinates[1],
          }),
        );
      }
      if (patch.charge !== undefined) {
        updates.push(`charge = $${paramIndex++}`);
        values.push(patch.charge);
      }
      if (patch.is_charging !== undefined) {
        updates.push(`is_charging = $${paramIndex++}`);
        values.push(patch.is_charging);
      }
      if (patch.description !== undefined) {
        updates.push(`description = $${paramIndex++}`);
        values.push(patch.description);
      }

      if (!updates.length) {
        return this.getById(id);
      }

      values.push(id);
      const result = await pool.query(
        `UPDATE devices SET ${updates.join(", ")}
         WHERE id = $${paramIndex}
         RETURNING id, name, ST_AsGeoJSON(location)::json as location, charge, is_charging, description, created_at, updated_at`,
        values,
      );

      return result.rows.length ? rowToDevice(result.rows[0]) : null;
    },

    async delete(id: string): Promise<boolean> {
      const result = await pool.query("DELETE FROM devices WHERE id = $1", [
        id,
      ]);
      return result.rowCount !== null && !!result.rowCount;
    },
  };
}
const DATABASE_URL = process.env.DATABASE_URL;

export async function createProductionDeviceStore(): Promise<DeviceStore> {
  assert(DATABASE_URL, "DATABASE_URL environment variable is not set");

  const pool = new Pool({
    connectionString: DATABASE_URL,
  });

  return createDeviceStore(pool);
}

export async function createTestDeviceStore(): Promise<DeviceStore> {
  const postgresContainer = await new PostgreSqlContainer(
    "postgis/postgis:16-3.4-alpine",
  )
    .withDatabase("testdb")
    .withUsername("testuser")
    .withPassword("testpass")
    .start();

  baseLogger.info(
    `Started Postgres container at ${postgresContainer.getConnectionUri()}`,
  );

  const pool = new Pool({
    connectionString: postgresContainer.getConnectionUri(),
  });

  const client = await pool.connect();
  baseLogger.info("Applying database migrations...");
  const migrations = getMigrationFiles();
  try {
    for (const migration of migrations) {
      baseLogger.info({ migration }, "Applying migration");
      await client.query(migration);
    }
  } finally {
    client.release();
  }
  baseLogger.info("Database migrations applied.");

  return Object.assign(createDeviceStore(pool), {
    async [Symbol.asyncDispose]() {
      baseLogger.info("Stopping Postgres pool...");
      await pool.end();
      baseLogger.info("Stopping Postgres container...");
      await postgresContainer.stop();
    },
  });
}

export async function createEnvDeviceStore(): Promise<DeviceStore> {
  const NODE_ENV = process.env.NODE_ENV || "development";

  if (NODE_ENV !== "production" && !DATABASE_URL) {
    return createTestDeviceStore();
  } else {
    return createProductionDeviceStore();
  }
}
