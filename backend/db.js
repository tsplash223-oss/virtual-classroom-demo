import "dotenv/config";
import pg from "pg";

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
let databaseConnected = false;

const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl:
        process.env.DATABASE_SSL === "true"
          ? { rejectUnauthorized: false }
          : undefined,
    })
  : null;

pool?.on("error", (error) => {
  databaseConnected = false;
  console.error("Unexpected PostgreSQL connection error", error);
});

export async function query(text, values = []) {
  if (!pool) {
    return { rows: [], rowCount: 0 };
  }

  try {
    const result = await pool.query(text, values);
    databaseConnected = true;
    return result;
  } catch (error) {
    databaseConnected = false;
    throw error;
  }
}

export function isDatabaseConfigured() {
  return Boolean(pool);
}

export function isDatabaseConnected() {
  return databaseConnected;
}

export function getDatabaseMode() {
  return databaseConnected ? "database" : "local";
}

export function getDatabaseStatus() {
  return {
    databaseConfigured: isDatabaseConfigured(),
    databaseConnected,
    mode: getDatabaseMode(),
  };
}

export async function checkDatabaseConnection() {
  if (!pool) {
    databaseConnected = false;
    return getDatabaseStatus();
  }

  try {
    await pool.query("SELECT 1");
    databaseConnected = true;
  } catch (error) {
    databaseConnected = false;
    console.error("PostgreSQL health check failed", error);
  }

  return getDatabaseStatus();
}

export async function closeDatabase() {
  await pool?.end();
}
