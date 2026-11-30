import pg from "pg";

import { config } from "./config.js";

const INT8_OID = 20;
const DATE_OID = 1082;

// state_version is bigint; keep it numeric for the client. Plain dates stay
// "YYYY-MM-DD" strings (no timezone shift).
pg.types.setTypeParser(INT8_OID, (value) => Number(value));
pg.types.setTypeParser(DATE_OID, (value) => value);

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  statement_timeout: 15000,
  idleTimeoutMillis: 30000
});

pool.on("error", (error) => console.error("[db] idle client error", error.message));

async function inTransaction(prepare, work) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await prepare(client);
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

// Runs work as the request role: row-level security decides what the caller
// (pm.uid) may read or write.
export function asUser(userId, work) {
  return inTransaction(async (client) => {
    await client.query("select set_config('pm.uid', $1, true)", [userId || ""]);
    await client.query("set local role pm_api");
  }, work);
}

// Server-side work (login, mail, admin actions) that bypasses RLS on purpose.
export function asService(work) {
  return inTransaction(async (client) => {
    await client.query("select set_config('pm.service', 'on', true)");
  }, work);
}

export function query(text, params) {
  return pool.query(text, params);
}
