// Live updates over WebSocket. The database emits pg_notify('pm_changes') on
// app_state updates and new chat messages; each connected client only gets
// rows its own account is allowed to see.
import pg from "pg";
import { WebSocketServer } from "ws";

import { config } from "./config.js";
import { query } from "./db.js";
import { verifyAccessToken } from "./tokens.js";

const PING_INTERVAL_MS = 30_000;
const clients = new Set();

async function profileFor(accountId) {
  const { rows } = await query("select id, workspace_id, role, status from profiles where id = $1", [accountId]);
  const profile = rows[0];
  return profile?.status === "active" ? profile : null;
}

function send(socket, message) {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

async function authenticate(socket, token) {
  const payload = verifyAccessToken(token);
  if (!payload || payload.expired) return send(socket, { type: "error", message: "auth" });
  const profile = await profileFor(payload.sub);
  if (!profile) return send(socket, { type: "error", message: "profile" });
  socket.pm = { accountId: profile.id, workspaceId: profile.workspace_id, superAdmin: profile.role === "super_admin", topics: socket.pm?.topics || new Set() };
  send(socket, { type: "ready" });
}

function canSee(socket, workspaceId) {
  return socket.pm && (socket.pm.superAdmin || socket.pm.workspaceId === workspaceId);
}

async function deliver(change) {
  const targets = [...clients].filter((s) => s.pm?.topics.has(change.table) && canSee(s, change.workspace_id));
  if (!targets.length) return;
  if (change.table === "app_state") {
    const { rows } = await query("select workspace_id, state_json, state_version from app_state where workspace_id = $1", [change.workspace_id]);
    if (rows[0]) targets.forEach((s) => send(s, { type: "change", table: "app_state", new: rows[0] }));
    return;
  }
  if (change.table === "project_messages") {
    const { rows } = await query(
      "select id, workspace_id, project_id, sender_id, sender_name, body, created_at, recipient_id from project_messages where id = $1", [change.id]);
    const message = rows[0];
    if (!message) return;
    targets
      .filter((s) => !message.recipient_id || [message.sender_id, message.recipient_id].includes(s.pm.accountId) || s.pm.superAdmin)
      .forEach((s) => send(s, { type: "change", table: "project_messages", new: message }));
  }
}

async function listen() {
  const listener = new pg.Client({ connectionString: config.databaseUrl });
  listener.on("error", (error) => {
    console.error("[realtime] listener error", error.message);
    setTimeout(listen, 5000);
  });
  await listener.connect();
  await listener.query("listen pm_changes");
  listener.on("notification", (msg) => {
    try {
      deliver(JSON.parse(msg.payload)).catch((e) => console.warn("[realtime] deliver", e.message));
    } catch { /* ignore malformed payloads */ }
  });
}

export function closeRealtime() {
  for (const socket of clients) socket.terminate();
}

export function attachRealtime(server) {
  const wss = new WebSocketServer({ server, path: "/realtime/v1/ws", maxPayload: 64 * 1024 });
  wss.on("connection", (socket) => {
    clients.add(socket);
    socket.isAlive = true;
    socket.on("pong", () => { socket.isAlive = true; });
    socket.on("close", () => clients.delete(socket));
    socket.on("message", async (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.type === "auth") await authenticate(socket, msg.token).catch(() => send(socket, { type: "error", message: "auth" }));
      if (msg.type === "subscribe" && socket.pm && ["app_state", "project_messages"].includes(msg.table)) socket.pm.topics.add(msg.table);
      if (msg.type === "unsubscribe" && socket.pm) socket.pm.topics.delete(msg.table);
    });
  });
  setInterval(() => {
    for (const socket of clients) {
      if (!socket.isAlive) { socket.terminate(); continue; }
      socket.isAlive = false;
      socket.ping();
    }
  }, PING_INTERVAL_MS).unref();
  listen().catch((error) => console.error("[realtime] listen failed", error.message));
}
