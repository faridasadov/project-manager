// Unit tests for backend logic that needs no database or network.
import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL ||= "postgres://unit:test@127.0.0.1:1/none";
process.env.JWT_SECRET ||= "unit-test-jwt-secret";
process.env.FILE_SIGNING_KEY ||= "unit-test-file-key";

const { parseFilterParam, parseOrGroup } = await import("../../src/rest-filters.js");
const tokens = await import("../../src/tokens.js");
const digest = await import("../../src/digest-text.js");

const meta = { columns: { id: "uuid", workspace_id: "uuid", state_version: "int8", status: "text", recipient_id: "uuid", sender_id: "uuid" } };

test("filters become bound parameters cast to the column type", () => {
  const params = [];
  const sql = parseFilterParam("state_version", "eq.12", meta, params);
  assert.equal(sql, `"state_version" = $1::int8`);
  assert.deepEqual(params, ["12"]);
});

test("in-lists and is-null are supported", () => {
  const params = [];
  assert.equal(parseFilterParam("status", "in.(pending,invited)", meta, params), `"status" = any($1::text[])`);
  assert.deepEqual(params[0], ["pending", "invited"]);
  assert.equal(parseFilterParam("recipient_id", "is.null", meta, []), `"recipient_id" is null`);
});

test("injection attempts stay inside parameters", () => {
  const params = [];
  const sql = parseFilterParam("status", "eq.x'; drop table app_state;--", meta, params);
  assert.equal(sql, `"status" = $1::text`);
  assert.equal(params[0], "x'; drop table app_state;--");
});

test("unknown columns and operators are rejected", () => {
  assert.throws(() => parseOrGroup("(nope.eq.1)", meta, [], "or"), /Naməlum sütun/);
  assert.throws(() => parseFilterParam("status", "regex.x", meta, []), /dəstəklənmir/);
  assert.throws(() => parseFilterParam("status", "is.maybe", meta, []), /dəstəklənmir/);
});

test("nested or/and groups (direct-message query) build correctly", () => {
  const params = [];
  const sql = parseOrGroup("(and(sender_id.eq.a,recipient_id.eq.b),and(sender_id.eq.b,recipient_id.eq.a))", meta, params, "or");
  assert.equal(sql, `(("sender_id" = $1::uuid and "recipient_id" = $2::uuid) or ("sender_id" = $3::uuid and "recipient_id" = $4::uuid))`);
  assert.deepEqual(params, ["a", "b", "b", "a"]);
});

test("access tokens round-trip; tampering and expiry are detected", async () => {
  const { token } = tokens.signAccessToken({ accountId: "u1", email: "a@b.c" });
  assert.equal(tokens.verifyAccessToken(token).sub, "u1");
  const [h, p, s] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ sub: "admin", exp: 9999999999 })).toString("base64url");
  assert.equal(tokens.verifyAccessToken(`${h}.${forged}.${s}`), null);
  assert.equal(tokens.verifyAccessToken("garbage"), null);
  const expiredPayload = Buffer.from(JSON.stringify({ sub: "u1", exp: 1 })).toString("base64url");
  const crypto = await import("node:crypto");
  const sig = crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${h}.${expiredPayload}`).digest("base64url");
  assert.deepEqual(tokens.verifyAccessToken(`${h}.${expiredPayload}.${sig}`), { expired: true });
  assert.ok(p);
});

test("signed file links are bound to the path", () => {
  const token = tokens.signFilePath("ws/file.eml", 60);
  assert.equal(tokens.verifyFileToken("ws/file.eml", token), true);
  assert.equal(tokens.verifyFileToken("ws/other.eml", token), false);
  assert.equal(tokens.verifyFileToken("ws/file.eml", "1.abc"), false);
});

test("deadline maths used by the daily warning mail", () => {
  assert.equal(digest.daysUntil("2026-12-04", "2026-12-01"), 3);
  assert.equal(digest.daysUntil("2026-11-30", "2026-12-01"), -1);
  assert.equal(digest.daysUntil(undefined, "2026-12-01"), null);
  assert.equal(digest.isOpen({ status: "Davam edir", progress: 80 }), true);
  assert.equal(digest.isOpen({ status: "Davam edir", progress: 100 }), false);
  assert.equal(digest.isOpen({ status: "Plan", completedAt: "2026-11-01" }), false);
});
