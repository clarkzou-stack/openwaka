import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/pg-core/async/session";
import { readMigrationFiles } from "drizzle-orm/migrator";
import pg from "pg";

const migrationsFolder = fileURLToPath(new URL("../drizzle", import.meta.url));
const history = [
  ["20261201120000_init", "dcbbe5b88ad2176dd62449b43ff28a739601f95b7e71d387b9d96b49e4617c1e"],
  ["20261202120000_whatsapp_login", "494e1e26f33f47272bc6b27a3a450566b19582360287151679dee45387686406"],
  ["20261202130000_slack_connection", "5e1eb0d6438524a01ea53f833fa3630cecbd3279bba931954fccbcbeb7a3c22e"],
  ["20261202150000_team_time_zone", "baac5ae8f675d3758d6c4ede75223f6cd86ceca44e29c2e8f0728f6eed091053"],
];

export async function migrateDatabase(connectionString) {
  if (!connectionString) throw new Error("A database URL is required for migrations");
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    // Use the previous deploy lock so overlapping releases serialize across the transition.
    await client.query("SELECT pg_advisory_lock(72707369)");
    const { rows: [state] } = await client.query(
      "SELECT to_regclass('drizzle.__drizzle_migrations') AS current, to_regclass('public._prisma_migrations') AS legacy"
    );
    const database = drizzle({ client });
    const migrations = readMigrationFiles({ migrationsFolder });
    if (state.legacy) {
      const { rows } = await client.query(
        "SELECT migration_name, checksum, finished_at, rolled_back_at FROM public._prisma_migrations ORDER BY migration_name"
      );
      if (rows.length !== history.length || rows.some((row, index) =>
        row.migration_name !== history[index][0] || row.checksum !== history[index][1] || !row.finished_at || row.rolled_back_at)) {
        throw new Error("Unexpected _prisma_migrations history. Expected four completed OpenWaka migrations.");
      }
      if (!state.current) {
        const [baseline] = migrations;
        if (baseline?.name !== "20261203094909_baseline") throw new Error("Missing baseline migration");
        // Initialize only the baseline, even when later migrations have been added.
        await database.transaction(async (tx) => {
          const result = await migrate([baseline], tx, { migrationsFolder, init: true });
          if (result) throw new Error(`Failed to register the baseline: ${result.exitCode}`);
        });
        if (migrations.length === 1) return;
      } else {
        // The RC migrator otherwise issues CREATE SCHEMA IF NOT EXISTS even on a no-op deploy.
        const { rows: applied } = await client.query("SELECT name, hash FROM drizzle.__drizzle_migrations ORDER BY name");
        if (applied.length === migrations.length && applied.every((row, i) =>
          row.name === migrations[i].name && row.hash === migrations[i].hash)) return;
      }
    }
    await migrate(migrations, database, { migrationsFolder });
  } finally {
    // Ending this session also releases its advisory lock.
    await client.end();
  }
}

if (import.meta.main) await migrateDatabase(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
