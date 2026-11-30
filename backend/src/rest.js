// Data API for the tables the frontend uses. Accepts the query style the
// client already sends (col=eq.value, in.(…), is.null, or=(and(…)), select,
// order, limit, on_conflict, Prefer) and runs it as the caller, so the
// database row-level security policies decide access.
import { callerFromRequest } from "./auth.js";
import { config } from "./config.js";
import { asUser, query } from "./db.js";
import { HttpError, readJson, sendJson } from "./http-util.js";
import { parseFilterParam, parseOrGroup } from "./rest-filters.js";

const TABLES = new Set([
  "workspaces", "profiles", "app_state", "app_state_history", "app_settings",
  "notifications", "audit_logs", "project_messages"
]);
const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "or", "and"]);
const MAX_LIMIT = 1000;

let schemaCache = null;

async function loadSchema() {
  if (schemaCache) return schemaCache;
  const { rows } = await query(
    `select c.table_name, c.column_name, c.udt_name, c.data_type
       from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = any($1)`, [[...TABLES]]);
  const { rows: keys } = await query(
    `select tc.table_name, kcu.column_name
       from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu
         on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
      where tc.table_schema = 'public' and tc.constraint_type = 'PRIMARY KEY' and tc.table_name = any($1)`, [[...TABLES]]);
  const tables = {};
  for (const row of rows) {
    tables[row.table_name] ||= { columns: {}, primaryKey: [] };
    tables[row.table_name].columns[row.column_name] = row.data_type === "USER-DEFINED" ? row.udt_name : row.udt_name;
  }
  for (const key of keys) tables[key.table_name].primaryKey.push(key.column_name);
  schemaCache = tables;
  return tables;
}

const ident = (name) => `"${name.replace(/"/g, "")}"`;

function columnOf(meta, name) {
  if (!Object.hasOwn(meta.columns, name)) throw new HttpError(400, `Naməlum sütun: ${name}`);
  return name;
}

function buildSelect(meta, selectParam) {
  if (!selectParam || selectParam === "*") return "*";
  return selectParam.split(",").map((c) => ident(columnOf(meta, c.trim()))).join(", ");
}

function buildOrder(meta, orderParam) {
  if (!orderParam) return "";
  const parts = orderParam.split(",").map((part) => {
    const [col, ...mods] = part.trim().split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullsfirst") ? " nulls first" : mods.includes("nullslast") ? " nulls last" : "";
    return `${ident(columnOf(meta, col))} ${dir}${nulls}`;
  });
  return ` order by ${parts.join(", ")}`;
}

function buildWhere(meta, searchParams, params) {
  const clauses = [];
  for (const [key, value] of searchParams) {
    if (key === "or") clauses.push(parseOrGroup(value, meta, params, "or"));
    else if (key === "and") clauses.push(parseOrGroup(value, meta, params, "and"));
    else if (!RESERVED.has(key)) clauses.push(parseFilterParam(columnOf(meta, key), value, meta, params));
  }
  return clauses.length ? ` where ${clauses.join(" and ")}` : "";
}

function preferences(req) {
  const prefer = String(req.headers.prefer || "");
  return {
    representation: prefer.includes("return=representation"),
    merge: prefer.includes("resolution=merge-duplicates"),
    ignore: prefer.includes("resolution=ignore-duplicates")
  };
}

function jsonRecordColumns(meta, rows) {
  const keys = new Set();
  for (const row of rows) for (const key of Object.keys(row)) keys.add(columnOf(meta, key));
  if (!keys.size) throw new HttpError(400, "Boş sətir");
  return [...keys];
}

async function runGet(table, meta, url, callerId) {
  const params = [];
  const limit = Math.min(Number(url.searchParams.get("limit")) || MAX_LIMIT, MAX_LIMIT);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
  const sql = `select ${buildSelect(meta, url.searchParams.get("select"))} from ${ident(table)}`
    + buildWhere(meta, url.searchParams, params)
    + buildOrder(meta, url.searchParams.get("order"))
    + ` limit ${limit} offset ${offset}`;
  return asUser(callerId, async (client) => (await client.query(sql, params)).rows);
}

async function runInsert(table, meta, url, body, prefs, callerId) {
  const rows = Array.isArray(body) ? body : [body];
  if (!rows.length) return [];
  const cols = jsonRecordColumns(meta, rows);
  const colList = cols.map(ident).join(", ");
  let conflict = "";
  if (prefs.merge || prefs.ignore) {
    const target = url.searchParams.get("on_conflict")
      ? url.searchParams.get("on_conflict").split(",").map((c) => columnOf(meta, c.trim()))
      : meta.primaryKey;
    const updates = cols.filter((c) => !target.includes(c)).map((c) => `${ident(c)} = excluded.${ident(c)}`);
    conflict = prefs.ignore || !updates.length
      ? ` on conflict (${target.map(ident).join(", ")}) do nothing`
      : ` on conflict (${target.map(ident).join(", ")}) do update set ${updates.join(", ")}`;
  }
  const returning = prefs.representation ? ` returning ${buildSelect(meta, url.searchParams.get("select"))}` : "";
  const sql = `insert into ${ident(table)} (${colList})
    select ${colList} from json_populate_recordset(null::${ident(table)}, $1::json)${conflict}${returning}`;
  return asUser(callerId, async (client) => (await client.query(sql, [JSON.stringify(rows)])).rows);
}

async function runUpdate(table, meta, url, body, prefs, callerId) {
  if (!body || Array.isArray(body) || typeof body !== "object") throw new HttpError(400, "Yeniləmə obyekti gözlənilir");
  const cols = jsonRecordColumns(meta, [body]);
  const params = [JSON.stringify(body)];
  const where = buildWhere(meta, url.searchParams, params);
  if (!where) throw new HttpError(400, "Filtrsiz yeniləmə qadağandır");
  // Per-column sub-selects keep filter columns unambiguous (no FROM clause).
  const sets = cols.map((c) => `${ident(c)} = (select r.${ident(c)} from json_populate_record(null::${ident(table)}, $1::json) r)`).join(", ");
  const returning = prefs.representation ? " returning *" : "";
  const sql = `update ${ident(table)} set ${sets}${where}${returning}`;
  return asUser(callerId, async (client) => (await client.query(sql, params)).rows);
}

async function runDelete(table, meta, url, prefs, callerId) {
  const params = [];
  const where = buildWhere(meta, url.searchParams, params);
  if (!where) throw new HttpError(400, "Filtrsiz silmə qadağandır");
  const returning = prefs.representation ? " returning *" : "";
  return asUser(callerId, async (client) => (await client.query(`delete from ${ident(table)}${where}${returning}`, params)).rows);
}

function translateDbError(error) {
  if (error instanceof HttpError) return error;
  const map = { "42501": 403, "23505": 409, "23503": 409, "23514": 400, "23502": 400, "22P02": 400, "P0001": 400, "42703": 400 };
  const status = map[error.code];
  if (!status) return error;
  const message = error.code === "42501" ? "İcazə yoxdur (row-level security)" : error.message;
  return new HttpError(status, message, error.code);
}

export async function handleRest(req, res, url) {
  const table = url.pathname.replace(/^\/rest\/v1\//, "").split("/")[0];
  if (!TABLES.has(table)) throw new HttpError(404, "Cədvəl tapılmadı");
  const caller = callerFromRequest(req);
  const meta = (await loadSchema())[table];
  const prefs = preferences(req);
  try {
    if (req.method === "GET") return sendJson(res, 200, await runGet(table, meta, url, caller?.id));
    if (req.method === "POST") {
      const rows = await runInsert(table, meta, url, await readJson(req, config.maxJsonBytes), prefs, caller?.id);
      return sendJson(res, 201, prefs.representation ? rows : null);
    }
    if (req.method === "PATCH") {
      const rows = await runUpdate(table, meta, url, await readJson(req, config.maxJsonBytes), prefs, caller?.id);
      return prefs.representation ? sendJson(res, 200, rows) : sendJson(res, 204, null);
    }
    if (req.method === "DELETE") {
      const rows = await runDelete(table, meta, url, prefs, caller?.id);
      return prefs.representation ? sendJson(res, 200, rows) : sendJson(res, 204, null);
    }
  } catch (error) {
    throw translateDbError(error);
  }
  throw new HttpError(405, "Metod dəstəklənmir");
}
