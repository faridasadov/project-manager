// End-to-end smoke test against a running backend (run on the server):
//   node test/smoke.mjs http://127.0.0.1:8787
// Creates two throwaway workspaces, exercises every route, then deletes them.
import assert from "node:assert/strict";

import bcrypt from "bcryptjs";
import pg from "pg";
import WebSocket from "ws";

const BASE = process.argv[2] || "http://127.0.0.1:8787";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
const PASSWORD = "smoke-pass-123";
const results = [];

async function step(name, fn) {
  try {
    await fn();
    results.push(`✅ ${name}`);
  } catch (error) {
    results.push(`❌ ${name}: ${error.message}`);
  }
}

async function api(path, { token, method = "GET", body, headers = {}, raw } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(raw ? {} : { "content-type": "application/json" }), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, json };
}

async function seedWorkspace(label) {
  const hash = await bcrypt.hash(PASSWORD, 4);
  const acc = await db.query(
    "insert into accounts (email, password_hash, email_confirmed_at) values ($1, $2, now()) returning id",
    [`smoke-${label}@example.test`, hash]);
  const ws = await db.query(
    "insert into workspaces (company_key, name, owner_id, approval_status) values ($1, $2, $3, 'active') returning id",
    [`company-smoke-${label}`, `Smoke ${label}`, acc.rows[0].id]);
  await db.query(
    "insert into profiles (id, workspace_id, role, username, full_name, email) values ($1, $2, 'admin', $3, $4, $5)",
    [acc.rows[0].id, ws.rows[0].id, `smoke_${label}`, `Smoke ${label}`, `smoke-${label}@example.test`]);
  return { accountId: acc.rows[0].id, workspaceId: ws.rows[0].id, email: `smoke-${label}@example.test` };
}

async function main() {
  await db.connect();
  const a = await seedWorkspace("a");
  const b = await seedWorkspace("b");
  let tokenA;
  let refreshA;

  await step("password login", async () => {
    const r = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: a.email, password: PASSWORD } });
    assert.equal(r.status, 200);
    assert.ok(r.json.access_token && r.json.refresh_token);
    tokenA = r.json.access_token;
    refreshA = r.json.refresh_token;
  });
  await step("wrong password rejected", async () => {
    const r = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email: a.email, password: "nope" } });
    assert.equal(r.status, 400);
  });
  await step("login by username", async () => {
    const r = await api("/functions/v1/login-by-username", { method: "POST", body: { login: "smoke_a", password: PASSWORD } });
    assert.equal(r.status, 200);
    assert.ok(r.json.access_token);
  });
  await step("refresh token rotation", async () => {
    const r = await api("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: refreshA } });
    assert.equal(r.status, 200);
    tokenA = r.json.access_token;
  });
  await step("read own profile", async () => {
    const r = await api(`/rest/v1/profiles?id=eq.${a.accountId}&select=id,workspace_id,username,role`, { token: tokenA });
    assert.equal(r.status, 200);
    assert.equal(r.json[0].username, "smoke_a");
  });
  await step("RLS hides other workspace", async () => {
    const r = await api(`/rest/v1/profiles?workspace_id=eq.${b.workspaceId}&select=id`, { token: tokenA });
    assert.equal(r.status, 200);
    assert.equal(r.json.length, 0);
  });
  await step("RLS blocks writing other workspace state", async () => {
    const r = await api("/rest/v1/app_state?on_conflict=workspace_id", {
      token: tokenA, method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
      body: { workspace_id: b.workspaceId, state_json: { tasks: [] } }
    });
    assert.equal(r.status, 403);
  });
  await step("app_state upsert + read", async () => {
    const w = await api("/rest/v1/app_state?on_conflict=workspace_id", {
      token: tokenA, method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: { workspace_id: a.workspaceId, state_json: { tasks: [{ id: "t1" }], projects: [{ id: "p1" }], meta: { savedAt: 1 } } }
    });
    assert.equal(w.status, 201);
    const r = await api(`/rest/v1/app_state?workspace_id=eq.${a.workspaceId}&select=state_json,state_version&limit=1`, { token: tokenA });
    assert.equal(r.json[0].state_json.tasks[0].id, "t1");
    assert.equal(typeof r.json[0].state_version, "number");
  });
  await step("optimistic lock (version match / mismatch)", async () => {
    const cur = await api(`/rest/v1/app_state?workspace_id=eq.${a.workspaceId}&select=state_version`, { token: tokenA });
    const v = cur.json[0].state_version;
    const ok = await api(`/rest/v1/app_state?workspace_id=eq.${a.workspaceId}&state_version=eq.${v}`, {
      token: tokenA, method: "PATCH", headers: { Prefer: "return=representation" },
      body: { state_json: { tasks: [{ id: "t2" }], projects: [{ id: "p1" }], meta: { savedAt: 2 } } }
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.length, 1);
    assert.equal(ok.json[0].state_version, v + 1);
    const stale = await api(`/rest/v1/app_state?workspace_id=eq.${a.workspaceId}&state_version=eq.${v}`, {
      token: tokenA, method: "PATCH", headers: { Prefer: "return=representation" }, body: { state_json: { tasks: [] } }
    });
    assert.equal(stale.json.length, 0);
  });
  await step("history archived", async () => {
    const r = await api(`/rest/v1/app_state_history?workspace_id=eq.${a.workspaceId}&select=id,task_count&order=id.desc&limit=5`, { token: tokenA });
    assert.ok(r.json.length >= 1);
  });
  await step("audit upsert ignore-duplicates", async () => {
    const body = [{ workspace_id: a.workspaceId, legacy_id: "x1", action: "smoke", actor_label: "s" }];
    const opts = { token: tokenA, method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body };
    assert.equal((await api("/rest/v1/audit_logs?on_conflict=workspace_id,legacy_id", opts)).status, 201);
    assert.equal((await api("/rest/v1/audit_logs?on_conflict=workspace_id,legacy_id", opts)).status, 201);
  });
  await step("chat OR filter + realtime delivery", async () => {
    const socket = new WebSocket(`${BASE.replace("http", "ws")}/realtime/v1/ws`);
    const got = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("no realtime message")), 5000);
      socket.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "ready") socket.send(JSON.stringify({ type: "subscribe", table: "project_messages" }));
        if (msg.type === "change" && msg.table === "project_messages") { clearTimeout(timer); resolve(msg.new); }
      });
    });
    await new Promise((resolve) => socket.on("open", resolve));
    socket.send(JSON.stringify({ type: "auth", token: tokenA }));
    await new Promise((resolve) => setTimeout(resolve, 300));
    const post = await api("/rest/v1/project_messages", {
      token: tokenA, method: "POST", headers: { Prefer: "return=representation" },
      body: { workspace_id: a.workspaceId, project_id: "p1", sender_id: a.accountId, sender_name: "s", body: "salam" }
    });
    assert.equal(post.status, 201);
    const delivered = await got;
    assert.equal(delivered.body, "salam");
    socket.close();
    const q = await api(`/rest/v1/project_messages?workspace_id=eq.${a.workspaceId}&or=(and(sender_id.eq.${a.accountId},recipient_id.is.null),and(sender_id.eq.${b.accountId},recipient_id.eq.${a.accountId}))&select=id,body&order=created_at.asc&limit=200`, { token: tokenA });
    assert.equal(q.json.length, 1);
  });
  await step("file upload → signed download → delete", async () => {
    const path = `${a.workspaceId}/11111111-1111-1111-1111-111111111111-test.eml`;
    const up = await api(`/storage/v1/object/project-attachments/${path}`, { token: tokenA, method: "POST", raw: "From: x\n\nhello", headers: { "content-type": "message/rfc822" } });
    assert.equal(up.status, 200);
    const signed = await api(`/storage/v1/object/sign/project-attachments/${path}`, { token: tokenA, method: "POST", body: { expiresIn: 60 } });
    const dl = await fetch(`${BASE}/storage/v1${signed.json.signedURL}&download=test.eml`);
    assert.equal(dl.status, 200);
    assert.equal(await dl.text(), "From: x\n\nhello");
    const forged = await fetch(`${BASE}/storage/v1/object/sign/project-attachments/${path}?token=1.abc`);
    assert.equal(forged.status, 403);
    const otherWs = await api(`/storage/v1/object/project-attachments/${b.workspaceId}/x-y.txt`, { token: tokenA, method: "POST", raw: "x" });
    assert.equal(otherWs.status, 403);
    assert.equal((await api(`/storage/v1/object/project-attachments/${path}`, { token: tokenA, method: "DELETE" })).status, 200);
  });
  await step("anonymous sees nothing", async () => {
    const r = await api("/rest/v1/app_state?select=workspace_id");
    assert.equal(r.json.length, 0);
  });

  await db.query("delete from workspaces where id = any($1)", [[a.workspaceId, b.workspaceId]]);
  await db.query("delete from accounts where id = any($1)", [[a.accountId, b.accountId]]);
  await db.end();
  console.log(results.join("\n"));
  if (results.some((r) => r.startsWith("❌"))) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
