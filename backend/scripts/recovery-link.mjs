// Operator tool: prints a one-time "set new password" link for an account.
//   node scripts/recovery-link.mjs user@example.com [https://redirect/origin/]
import crypto from "node:crypto";

import pg from "pg";

const [email, redirect] = process.argv.slice(2);
if (!email) throw new Error("usage: recovery-link.mjs <email> [redirect]");
const base = redirect || `${process.env.PUBLIC_URL}/`;
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query("select id from accounts where lower(email) = lower($1)", [email]);
if (!rows[0]) throw new Error("account not found");
const token = crypto.randomBytes(32).toString("base64url");
const hash = crypto.createHash("sha256").update(token).digest("hex");
await client.query(
  "insert into auth_links (token_hash, account_id, kind, expires_at) values ($1, $2, 'recovery', now() + interval '24 hours')",
  [hash, rows[0].id]);
await client.end();
const origin = new URL(base).origin;
console.log(`${origin}/auth/v1/verify?type=recovery&token=${token}&redirect_to=${encodeURIComponent(base)}`);
