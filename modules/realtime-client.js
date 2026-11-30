// Live updates from the own backend (WebSocket /realtime/v1/ws).
// Classic script: exposes window.pmRealtime. One socket per tab; handlers
// subscribe per table ("app_state", "project_messages"). Reconnects with
// backoff and re-authenticates with a fresh access token each time.
(function () {
  const RECONNECT_MAX_MS = 30000;
  const handlers = new Map(); // table → Set<fn>
  let socket = null;
  let attempts = 0;
  let reconnectTimer = null;
  let ready = false;

  function socketUrl() {
    const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${scheme}//${window.location.host}/realtime/v1/ws`;
  }

  async function currentToken() {
    if (typeof ensureFreshSupabaseToken === "function" && typeof isSupabaseTokenExpired === "function"
      && supabaseSession && isSupabaseTokenExpired(supabaseSession)) {
      await ensureFreshSupabaseToken();
    }
    return supabaseSession?.access_token || "";
  }

  function sendSubscriptions() {
    for (const table of handlers.keys()) socket.send(JSON.stringify({ type: "subscribe", table }));
  }

  function scheduleReconnect() {
    if (reconnectTimer || !handlers.size) return;
    const delay = Math.min(1000 * 2 ** attempts, RECONNECT_MAX_MS);
    attempts += 1;
    reconnectTimer = setTimeout(() => { reconnectTimer = null; connect(); }, delay);
  }

  async function connect() {
    if (socket && socket.readyState <= 1) return;
    const token = await currentToken();
    if (!token) return;
    ready = false;
    socket = new WebSocket(socketUrl());
    socket.addEventListener("open", () => socket.send(JSON.stringify({ type: "auth", token })));
    socket.addEventListener("message", (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === "ready") {
        ready = true;
        attempts = 0;
        sendSubscriptions();
      } else if (msg.type === "change") {
        (handlers.get(msg.table) || []).forEach((fn) => {
          try { fn(msg.new); } catch (error) { console.warn("realtime handler", error); }
        });
      } else if (msg.type === "error") {
        socket.close();
      }
    });
    socket.addEventListener("close", () => { ready = false; scheduleReconnect(); });
  }

  function subscribe(table, fn) {
    if (!handlers.has(table)) handlers.set(table, new Set());
    handlers.get(table).add(fn);
    if (socket && ready) socket.send(JSON.stringify({ type: "subscribe", table }));
    else connect();
    return () => {
      const set = handlers.get(table);
      set?.delete(fn);
      if (set && !set.size) {
        handlers.delete(table);
        if (socket && ready) socket.send(JSON.stringify({ type: "unsubscribe", table }));
      }
    };
  }

  function disconnect() {
    handlers.clear();
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    socket?.close();
    socket = null;
  }

  window.pmRealtime = { subscribe, disconnect };
})();
