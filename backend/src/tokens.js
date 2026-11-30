import crypto from "node:crypto";

import { config } from "./config.js";

const b64url = (buffer) => Buffer.from(buffer).toString("base64url");

// HS256 JWT. The frontend only decodes the payload (sub, email, exp).
export function signAccessToken({ accountId, email }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({
    sub: accountId,
    email,
    role: "authenticated",
    aud: "authenticated",
    iat: now,
    exp: now + config.accessTokenTtlSeconds
  }));
  const signature = b64url(crypto.createHmac("sha256", config.jwtSecret).update(`${header}.${payload}`).digest());
  return { token: `${header}.${payload}.${signature}`, expiresAt: now + config.accessTokenTtlSeconds };
}

// Returns the payload, or null when the token is missing/forged; throws an
// "expired" marker so the API can answer 401 and the client refreshes.
export function verifyAccessToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const expected = b64url(crypto.createHmac("sha256", config.jwtSecret).update(`${parts[0]}.${parts[1]}`).digest());
  const given = Buffer.from(parts[2]);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return null;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!payload?.sub) return null;
  if (Number(payload.exp) * 1000 < Date.now()) return { expired: true };
  return payload;
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

// Short-lived signed file links: token = expiry.hmac(path|expiry).
export function signFilePath(path, expiresInSeconds) {
  const expiry = Math.floor(Date.now() / 1000) + Math.max(30, Math.min(Number(expiresInSeconds) || 300, 604800));
  const mac = crypto.createHmac("sha256", config.fileSigningKey).update(`${path}|${expiry}`).digest("base64url");
  return `${expiry}.${mac}`;
}

export function verifyFileToken(path, token) {
  const [expiryText, mac] = String(token || "").split(".");
  const expiry = Number(expiryText);
  if (!expiry || !mac || expiry * 1000 < Date.now()) return false;
  const expected = crypto.createHmac("sha256", config.fileSigningKey).update(`${path}|${expiry}`).digest("base64url");
  return mac.length === expected.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
}
