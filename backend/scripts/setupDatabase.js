import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { closeDatabase, query } from "../db.js";

const schemaUrl = new URL("../schema.sql", import.meta.url);

try {
  const schema = await readFile(fileURLToPath(schemaUrl), "utf8");
  await query(schema);
  console.log("PostgreSQL schema applied successfully.");
} catch (error) {
  console.error("Unable to apply PostgreSQL schema:", error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
