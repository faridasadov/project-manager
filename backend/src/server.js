// Entry point. nginx serves the static app and proxies /auth, /rest,
// /storage, /functions and /realtime to this process on localhost.
import http from "node:http";

import { handleAuth } from "./auth.js";
import { config } from "./config.js";
import { query } from "./db.js";
import { startScheduler } from "./digests.js";
import { handleFunctions } from "./functions.js";
import { HttpError, sendError, sendJson } from "./http-util.js";
import { attachRealtime, closeRealtime } from "./realtime.js";
import { handleRest } from "./rest.js";
import { handleStorage } from "./storage.js";

const routes = [
  ["/auth/v1/", handleAuth],
  ["/rest/v1/", handleRest],
  ["/storage/v1/object/", handleStorage],
  ["/functions/v1/", handleFunctions]
];

async function health(res) {
  const started = Date.now();
  await query("select 1");
  sendJson(res, 200, { status: "healthy", checks: { db: "ok" }, dbMs: Date.now() - started });
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/health") return await health(res);
    const route = routes.find(([prefix]) => url.pathname.startsWith(prefix));
    if (!route) throw new HttpError(404, "Tapılmadı");
    await route[1](req, res, url);
  } catch (error) {
    if (!res.headersSent) sendError(res, error);
    else res.destroy();
  } finally {
    const ms = Date.now() - started;
    if (ms > 1000 || res.statusCode >= 500) console.warn(`[http] ${req.method} ${url.pathname} ${res.statusCode} ${ms}ms`);
  }
});

server.requestTimeout = 60_000;
attachRealtime(server);
startScheduler();
server.listen(config.port, "127.0.0.1", () => {
  console.log(`[pm-backend] listening on 127.0.0.1:${config.port} (mail ${config.mailEnabled ? "on" : "off"})`);
});

const SHUTDOWN_GRACE_MS = 3000;
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    // Open WebSockets / keep-alive sockets would otherwise block shutdown.
    server.close(() => process.exit(0));
    closeRealtime();
    server.closeAllConnections();
    setTimeout(() => process.exit(0), SHUTDOWN_GRACE_MS).unref();
  });
}
