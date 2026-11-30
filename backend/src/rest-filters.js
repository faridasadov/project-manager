// Filter parsing for the data API. Every value becomes a bound parameter
// cast to the column's own type; column names are checked against the schema.
import { HttpError } from "./http-util.js";

const COMPARE = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

const ident = (name) => `"${name.replace(/"/g, "")}"`;

function column(meta, name) {
  if (!Object.hasOwn(meta.columns, name)) throw new HttpError(400, `Naməlum sütun: ${name}`);
  return name;
}

function castFor(meta, col) {
  return meta.columns[col].replace(/[^a-z0-9_]/gi, "");
}

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}

// "op.value" for column col → SQL condition.
function condition(col, opValue, meta, params) {
  const dot = opValue.indexOf(".");
  if (dot < 0) throw new HttpError(400, `Filtr düzgün deyil: ${col}`);
  let op = opValue.slice(0, dot);
  let value = opValue.slice(dot + 1);
  let negate = false;
  if (op === "not") {
    negate = true;
    const next = value.indexOf(".");
    op = value.slice(0, next);
    value = value.slice(next + 1);
  }
  const cast = castFor(meta, col);
  let sql;
  if (COMPARE[op]) {
    params.push(value);
    sql = `${ident(col)} ${COMPARE[op]} $${params.length}::${cast}`;
  } else if (op === "in") {
    const list = value.replace(/^\(|\)$/g, "").split(",").map((v) => v.trim().replace(/^"|"$/g, "")).filter((v) => v !== "");
    params.push(list);
    sql = `${ident(col)} = any($${params.length}::${cast}[])`;
  } else if (op === "is") {
    const known = { null: "null", true: "true", false: "false" };
    if (!known[value]) throw new HttpError(400, `is.${value} dəstəklənmir`);
    sql = `${ident(col)} is ${known[value]}`;
  } else if (op === "like" || op === "ilike") {
    params.push(value.replace(/\*/g, "%"));
    sql = `${ident(col)}::text ${op === "ilike" ? "ilike" : "like"} $${params.length}`;
  } else {
    throw new HttpError(400, `Operator dəstəklənmir: ${op}`);
  }
  return negate ? `not (${sql})` : sql;
}

export function parseFilterParam(col, value, meta, params) {
  return condition(col, value, meta, params);
}

// or=(a.eq.1,and(b.eq.2,c.eq.3)) → (a = $1 or (b = $2 and c = $3))
export function parseOrGroup(value, meta, params, joiner) {
  const inner = value.replace(/^\(/, "").replace(/\)$/, "");
  const pieces = splitTopLevel(inner).map((piece) => {
    const nested = piece.match(/^(and|or)\((.*)\)$/s);
    if (nested) return parseOrGroup(`(${nested[2]})`, meta, params, nested[1]);
    const dot = piece.indexOf(".");
    if (dot < 0) throw new HttpError(400, "OR filtri düzgün deyil");
    return condition(column(meta, piece.slice(0, dot)), piece.slice(dot + 1), meta, params);
  });
  if (!pieces.length) throw new HttpError(400, "Boş OR filtri");
  return `(${pieces.join(` ${joiner} `)})`;
}
