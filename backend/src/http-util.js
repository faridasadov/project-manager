// Small HTTP helpers shared by all route modules.

export class HttpError extends Error {
  constructor(status, message, code = "") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function sendJson(res, status, body, headers = {}) {
  const payload = body === undefined || body === null ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  });
  res.end(payload);
}

export function sendError(res, error) {
  const status = error instanceof HttpError ? error.status : 500;
  const message = status === 500 ? "Server xətası" : error.message;
  if (status === 500) console.error("[http] unhandled", error);
  sendJson(res, status, { message, msg: message, error: message, code: error.code || "" });
}

export function readBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new HttpError(413, "Sorğu çox böyükdür"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export async function readJson(req, limitBytes) {
  const raw = await readBody(req, limitBytes);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    throw new HttpError(400, "JSON oxunmadı");
  }
}

export function bearerToken(req) {
  const header = req.headers.authorization || "";
  return header.replace(/^Bearer\s+/i, "").trim();
}

export function clientIp(req) {
  return String(req.headers["x-real-ip"] || req.socket.remoteAddress || "");
}
