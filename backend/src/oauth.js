// "Sign in with Google" (OAuth 2.0 authorization code flow).
// Enabled only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set; the
// Google console must list ${PUBLIC_URL}/auth/v1/callback as redirect URI.
import crypto from "node:crypto";

import { config } from "./config.js";
import { HttpError } from "./http-util.js";

const STATE_TTL_SECONDS = 600;
const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";

export function googleEnabled() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && config.publicUrl);
}

const callbackUrl = () => `${config.publicUrl}/auth/v1/callback`;

function signState(redirectTo) {
  const body = Buffer.from(JSON.stringify({ r: redirectTo, n: crypto.randomBytes(12).toString("base64url"), e: Math.floor(Date.now() / 1000) + STATE_TTL_SECONDS })).toString("base64url");
  const mac = crypto.createHmac("sha256", config.jwtSecret).update(`oauth|${body}`).digest("base64url");
  return `${body}.${mac}`;
}

function readState(state) {
  const [body, mac] = String(state || "").split(".");
  const expected = crypto.createHmac("sha256", config.jwtSecret).update(`oauth|${body}`).digest("base64url");
  if (!body || !mac || mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) {
    throw new HttpError(400, "OAuth state etibarsızdır");
  }
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (data.e * 1000 < Date.now()) throw new HttpError(400, "OAuth sorğusunun vaxtı keçib");
  return data;
}

export function googleAuthorizeUrl(redirectTo) {
  if (!googleEnabled()) throw new HttpError(404, "Google ilə giriş aktiv deyil");
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl(),
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    state: signState(redirectTo)
  });
  return `${GOOGLE_AUTH}?${params}`;
}

// Exchanges the code and returns { email, name, redirectTo } for a verified Google email.
export async function googleCallback(searchParams) {
  if (!googleEnabled()) throw new HttpError(404, "Google ilə giriş aktiv deyil");
  const { r: redirectTo } = readState(searchParams.get("state"));
  if (searchParams.get("error")) return { redirectTo, error: searchParams.get("error") };
  const tokenRes = await fetch(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: searchParams.get("code") || "",
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: callbackUrl(),
      grant_type: "authorization_code"
    })
  });
  const tokens = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokens.access_token) throw new HttpError(400, "Google tokeni alınmadı");
  const infoRes = await fetch(GOOGLE_USERINFO, { headers: { authorization: `Bearer ${tokens.access_token}` } });
  const info = await infoRes.json().catch(() => ({}));
  if (!info.email || info.email_verified !== true) throw new HttpError(400, "Google email-i təsdiqlənməyib");
  return { redirectTo, email: String(info.email).toLowerCase(), name: info.name || "" };
}
