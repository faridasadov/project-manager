// Accounts and sessions: password login, refresh, signup, email links,
// password change. Response shapes match what the frontend already reads.
import bcrypt from "bcryptjs";

import { config } from "./config.js";
import { asService, query } from "./db.js";
import { HttpError, bearerToken, clientIp, readJson, sendJson } from "./http-util.js";
import { sendAccountMail } from "./mailer.js";
import { googleAuthorizeUrl, googleCallback, googleEnabled } from "./oauth.js";
import { randomToken, sha256, signAccessToken, verifyAccessToken } from "./tokens.js";

const BCRYPT_COST = 12;
const MIN_PASSWORD_LENGTH = 6;
const REFRESH_REUSE_GRACE_MS = 30_000;
const LINK_TTL_HOURS = 48;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map();

function userJson(account) {
  return {
    id: account.id,
    aud: "authenticated",
    role: "authenticated",
    email: account.email,
    email_confirmed_at: account.email_confirmed_at,
    user_metadata: account.user_meta || {},
    created_at: account.created_at
  };
}

async function issueSession(client, account) {
  const { token, expiresAt } = signAccessToken({ accountId: account.id, email: account.email });
  const refresh = randomToken(32);
  await client.query(
    "insert into refresh_tokens (token_hash, account_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
    [sha256(refresh), account.id, config.refreshTokenTtlDays]
  );
  return {
    access_token: token,
    token_type: "bearer",
    expires_in: config.accessTokenTtlSeconds,
    expires_at: expiresAt,
    refresh_token: refresh,
    user: userJson(account)
  };
}

function checkRateLimit(key) {
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (recent.length >= LOGIN_MAX_ATTEMPTS) throw new HttpError(429, "Çox cəhd edildi, bir az sonra yenidən yoxlayın");
  recent.push(now);
  loginAttempts.set(key, recent);
}

export async function passwordLogin({ email, password }, ip) {
  const normalized = String(email || "").trim().toLowerCase();
  checkRateLimit(`${ip}|${normalized}`);
  const invalid = new HttpError(400, "Invalid login credentials", "invalid_credentials");
  if (!normalized || !password) throw invalid;
  return asService(async (client) => {
    const { rows } = await client.query("select * from accounts where lower(email) = $1", [normalized]);
    const account = rows[0];
    if (!account?.password_hash || !(await bcrypt.compare(String(password), account.password_hash))) throw invalid;
    if (!account.email_confirmed_at) throw new HttpError(400, "Email not confirmed", "email_not_confirmed");
    await client.query("update accounts set last_sign_in_at = now() where id = $1", [account.id]);
    return issueSession(client, account);
  });
}

async function refreshSession({ refresh_token: refreshToken }) {
  if (!refreshToken) throw new HttpError(400, "Refresh token yoxdur");
  return asService(async (client) => {
    const { rows } = await client.query(
      `select r.*, a.email, a.email_confirmed_at, a.user_meta, a.created_at as account_created_at
         from refresh_tokens r join accounts a on a.id = r.account_id
        where r.token_hash = $1 and r.expires_at > now() for update of r`,
      [sha256(refreshToken)]
    );
    const row = rows[0];
    const reusable = row && (!row.revoked_at || Date.now() - new Date(row.revoked_at).getTime() < REFRESH_REUSE_GRACE_MS);
    if (!reusable) throw new HttpError(400, "Invalid Refresh Token", "refresh_token_not_found");
    if (!row.revoked_at) await client.query("update refresh_tokens set revoked_at = now() where token_hash = $1", [row.token_hash]);
    const account = { id: row.account_id, email: row.email, email_confirmed_at: row.email_confirmed_at, user_meta: row.user_meta, created_at: row.account_created_at };
    return issueSession(client, account);
  });
}

function safeRedirect(target) {
  const base = config.publicUrl;
  const allowed = new Set([new URL(base).origin, ...config.extraRedirectOrigins]);
  try {
    const url = new URL(target || base);
    return allowed.has(url.origin) ? url.toString().split("#")[0] : `${base}/`;
  } catch {
    return `${base}/`;
  }
}

export async function createAuthLink(client, accountId, kind, redirectTo) {
  const token = randomToken(32);
  await client.query(
    "insert into auth_links (token_hash, account_id, kind, expires_at) values ($1, $2, $3, now() + make_interval(hours => $4))",
    [sha256(token), accountId, kind, LINK_TTL_HOURS]
  );
  const redirect = encodeURIComponent(safeRedirect(redirectTo));
  return `${config.publicUrl}/auth/v1/verify?type=${kind}&token=${token}&redirect_to=${redirect}`;
}

async function signup({ email, password, data }, redirectTo) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) throw new HttpError(400, "Email düzgün deyil");
  if (String(password || "").length < MIN_PASSWORD_LENGTH) throw new HttpError(400, "Parol ən azı 6 simvol olmalıdır");
  const hash = await bcrypt.hash(String(password), BCRYPT_COST);
  return asService(async (client) => {
    const existing = await client.query("select id, email_confirmed_at from accounts where lower(email) = $1", [normalized]);
    if (existing.rows[0]?.email_confirmed_at) throw new HttpError(422, "User already registered", "user_already_exists");
    const { rows } = existing.rows[0]
      ? await client.query("update accounts set password_hash = $2, user_meta = $3, updated_at = now() where id = $1 returning *",
        [existing.rows[0].id, hash, data || {}])
      : await client.query("insert into accounts (email, password_hash, user_meta) values ($1, $2, $3) returning *",
        [normalized, hash, data || {}]);
    const link = await createAuthLink(client, rows[0].id, "signup", redirectTo);
    await sendAccountMail({
      to: normalized,
      subject: "Project Manager — email təsdiqi",
      text: `Salam,\n\nQeydiyyatı tamamlamaq üçün linkə keçin:\n${link}\n\nLink 48 saat etibarlıdır.\n\nProject Manager`
    });
    return userJson(rows[0]);
  });
}

async function verifyLink(searchParams) {
  const token = searchParams.get("token") || "";
  const redirect = safeRedirect(searchParams.get("redirect_to"));
  return asService(async (client) => {
    const { rows } = await client.query(
      `update auth_links set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning account_id, kind`, [sha256(token)]);
    const link = rows[0];
    if (!link) return { location: `${redirect}#error=access_denied&error_description=${encodeURIComponent("Link etibarsızdır və ya vaxtı keçib")}` };
    const { rows: accounts } = await client.query(
      "update accounts set email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = $1 returning *",
      [link.account_id]);
    if (link.kind === "signup") {
      await client.query("update workspaces set email_verified = true, updated_at = now() where owner_id = $1", [link.account_id]);
    }
    const session = await issueSession(client, accounts[0]);
    // Invited users have no password yet → open the same "set password" dialog as recovery.
    const type = link.kind === "invite" ? "recovery" : link.kind;
    return { location: `${redirect}#${sessionHash(session, type)}` };
  });
}

function sessionHash(session, type) {
  return new URLSearchParams({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: String(session.expires_at),
    expires_in: String(session.expires_in),
    token_type: "bearer",
    type
  });
}

// Google sign-in: existing account by email, or a new confirmed account
// without a password (the app then asks for a company / join request).
async function finishGoogleLogin(searchParams) {
  const result = await googleCallback(searchParams);
  const redirect = safeRedirect(result.redirectTo);
  if (result.error) return `${redirect}#error=access_denied&error_description=${encodeURIComponent(result.error)}`;
  return asService(async (client) => {
    let { rows } = await client.query("select * from accounts where lower(email) = $1", [result.email]);
    if (!rows[0]) {
      ({ rows } = await client.query(
        "insert into accounts (email, email_confirmed_at, user_meta) values ($1, now(), $2) returning *",
        [result.email, { full_name: result.name, provider: "google" }]));
    } else if (!rows[0].email_confirmed_at) {
      ({ rows } = await client.query("update accounts set email_confirmed_at = now() where id = $1 returning *", [rows[0].id]));
    }
    await client.query("update accounts set last_sign_in_at = now() where id = $1", [rows[0].id]);
    const session = await issueSession(client, rows[0]);
    return `${redirect}#${sessionHash(session, "")}`;
  });
}

async function recover({ email }, redirectTo) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized) return;
  await asService(async (client) => {
    const { rows } = await client.query("select id from accounts where lower(email) = $1", [normalized]);
    if (!rows[0]) return;
    const link = await createAuthLink(client, rows[0].id, "recovery", redirectTo);
    await sendAccountMail({
      to: normalized,
      subject: "Project Manager — parolun bərpası",
      text: `Salam,\n\nYeni parol təyin etmək üçün linkə keçin:\n${link}\n\nSiz istəməmisinizsə, bu məktubu nəzərə almayın.\n\nProject Manager`
    });
  });
}

// Resolves the caller from the Authorization header. Returns null for
// anonymous calls; throws 401 for expired tokens so the client refreshes.
export function callerFromRequest(req) {
  const token = bearerToken(req);
  if (!token) return null;
  const payload = verifyAccessToken(token);
  if (payload?.expired) throw new HttpError(401, "JWT expired", "jwt_expired");
  return payload ? { id: payload.sub, email: payload.email } : null;
}

export function requireCaller(req) {
  const caller = callerFromRequest(req);
  if (!caller) throw new HttpError(401, "Auth tələb olunur");
  return caller;
}

export async function setAccountPassword(accountId, password) {
  if (String(password || "").length < MIN_PASSWORD_LENGTH) throw new HttpError(400, "Parol ən azı 6 simvol olmalıdır");
  const hash = await bcrypt.hash(String(password), BCRYPT_COST);
  await query("update accounts set password_hash = $2, updated_at = now() where id = $1", [accountId, hash]);
}

export async function handleAuth(req, res, url) {
  const route = url.pathname.replace(/^\/auth\/v1\/?/, "");
  if (route === "token" && req.method === "POST") {
    const body = await readJson(req, 64 * 1024);
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") return sendJson(res, 200, await passwordLogin(body, clientIp(req)));
    if (grant === "refresh_token") return sendJson(res, 200, await refreshSession(body));
    throw new HttpError(400, "Naməlum grant_type");
  }
  if (route === "signup" && req.method === "POST") {
    const body = await readJson(req, 64 * 1024);
    checkRateLimit(`signup|${clientIp(req)}`);
    return sendJson(res, 200, await signup(body, url.searchParams.get("redirect_to")));
  }
  if (route === "verify" && req.method === "GET") {
    const { location } = await verifyLink(url.searchParams);
    res.writeHead(303, { location, "cache-control": "no-store" });
    return res.end();
  }
  if (route === "recover" && req.method === "POST") {
    const body = await readJson(req, 64 * 1024);
    checkRateLimit(`recover|${clientIp(req)}`);
    await recover(body, url.searchParams.get("redirect_to"));
    return sendJson(res, 200, {});
  }
  if (route === "user") {
    const caller = requireCaller(req);
    if (req.method === "PUT") {
      const body = await readJson(req, 64 * 1024);
      if (body.password) await setAccountPassword(caller.id, body.password);
    }
    const { rows } = await query("select * from accounts where id = $1", [caller.id]);
    if (!rows[0]) throw new HttpError(404, "İstifadəçi tapılmadı");
    return sendJson(res, 200, userJson(rows[0]));
  }
  if (route === "settings" && req.method === "GET") {
    return sendJson(res, 200, { external: { google: googleEnabled() } });
  }
  if (route === "authorize" && req.method === "GET") {
    if (url.searchParams.get("provider") !== "google") throw new HttpError(400, "Provider dəstəklənmir");
    res.writeHead(302, { location: googleAuthorizeUrl(url.searchParams.get("redirect_to")), "cache-control": "no-store" });
    return res.end();
  }
  if (route === "callback" && req.method === "GET") {
    const location = await finishGoogleLogin(url.searchParams);
    res.writeHead(303, { location, "cache-control": "no-store" });
    return res.end();
  }
  if (route === "logout" && req.method === "POST") {
    const caller = callerFromRequest(req);
    if (caller) await query("update refresh_tokens set revoked_at = now() where account_id = $1 and revoked_at is null", [caller.id]);
    return sendJson(res, 204, null);
  }
  throw new HttpError(404, "Tapılmadı");
}
