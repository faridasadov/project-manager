// Server actions the frontend calls by name (former edge functions):
// login-by-username, register-workspace, manage-user, project-manager-mail.
import bcrypt from "bcryptjs";

import { createAuthLink, passwordLogin, requireCaller, setAccountPassword } from "./auth.js";
import { asService, query } from "./db.js";
import { sendDirectMail } from "./digests.js";
import { HttpError, clientIp, readJson, sendJson } from "./http-util.js";

const toDbRole = (role) => (role === "admin" ? "admin" : role === "manager" ? "manager" : "user");

function companyIdFromName(name) {
  const slug = String(name || "workspace").trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 42);
  return `company-${slug || crypto.randomUUID()}`;
}

async function loginByUsername(req, body) {
  const login = String(body.login || "").trim();
  if (!login || !body.password) throw new HttpError(400, "Giriş və parol tələb olunur");
  let email = login.includes("@") ? login.toLowerCase() : "";
  if (!email) {
    const { rows } = await query("select email from profiles where lower(username) = lower($1) limit 2", [login]);
    if (rows.length === 1) email = String(rows[0].email).toLowerCase();
  }
  if (!email) throw new HttpError(401, "İstifadəçi adı və ya parol yanlışdır");
  try {
    return await passwordLogin({ email, password: body.password }, clientIp(req));
  } catch (error) {
    if (error.status === 429) throw error;
    throw new HttpError(401, "İstifadəçi adı və ya parol yanlışdır");
  }
}

async function registerWorkspace(caller, body) {
  const companyName = String(body.companyName || "").trim();
  if (!companyName) throw new HttpError(400, "Şirkət adı tələb olunur");
  const email = String(body.email || caller.email || "").trim().toLowerCase();
  const username = String(body.username || "").trim() || email.split("@")[0];
  const fullName = String(body.fullName || "").trim() || username;
  const companyId = companyIdFromName(companyName);
  return asService(async (client) => {
    const existing = await client.query("select id from profiles where id = $1", [caller.id]);
    if (existing.rows.length) throw new HttpError(409, "Bu hesab artıq qeydiyyatdadır.");
    const ws = await client.query("select id, name from workspaces where company_key = $1 limit 1", [companyId]);
    if (ws.rows[0]) {
      await client.query(
        `insert into profiles (id, workspace_id, role, username, full_name, email, profile_json, status)
         values ($1, $2, 'user', $3, $4, $5, $6, 'pending')`,
        [caller.id, ws.rows[0].id, username, fullName, email, { company: ws.rows[0].name, join_request: true }]);
      return { ok: true, mode: "join", workspaceId: ws.rows[0].id, companyName: ws.rows[0].name };
    }
    const created = await client.query(
      `insert into workspaces (company_key, name, owner_id, status, approval_status, email_verified)
       values ($1, $2, $3, 'active', 'pending', true) returning id`, [companyId, companyName, caller.id]);
    const workspaceId = created.rows[0].id;
    await client.query(
      `insert into profiles (id, workspace_id, role, username, full_name, email, profile_json, status)
       values ($1, $2, 'admin', $3, $4, $5, $6, 'active')`,
      [caller.id, workspaceId, username, fullName, email, { company: companyName, subdomain: String(body.subdomain || ""), position: "Company Admin" }]);
    return { ok: true, mode: "create", workspaceId, companyName };
  });
}

async function createAccount(client, { email, password = null, username, fullName, workspaceId }) {
  const hash = password ? await bcrypt.hash(String(password), 12) : null;
  const dup = await client.query("select 1 from accounts where lower(email) = $1", [email]);
  if (dup.rows.length) throw new HttpError(422, "Bu email ilə hesab artıq var");
  const { rows } = await client.query(
    `insert into accounts (email, password_hash, email_confirmed_at, user_meta) values ($1, $2, now(), $3) returning id`,
    [email, hash, { username, full_name: fullName, company_key: workspaceId }]);
  return rows[0].id;
}

async function manageUser(caller, body) {
  const me = (await query("select id, role, status, workspace_id from profiles where id = $1", [caller.id])).rows[0];
  if (!me || !["admin", "super_admin"].includes(me.role) || me.status !== "active") {
    throw new HttpError(403, "Yalnız aktiv admin bu əməliyyatı edə bilər");
  }
  const workspaceId = me.workspace_id;
  const action = body.action;
  const email = String(body.email || "").trim().toLowerCase();
  const username = String(body.username || "").trim();
  const fullName = String(body.fullName || "").trim();
  const appRole = String(body.appRole || body.role || "user");
  const profileId = String(body.profileId || body.userId || "");

  return asService(async (client) => {
    const target = async () => {
      const { rows } = await client.query("select id, role, profile_json from profiles where id = $1 and workspace_id = $2", [profileId, workspaceId]);
      if (!rows[0]) throw new HttpError(404, "Profil bu workspace-də tapılmadı");
      return rows[0];
    };
    if (action === "invite" || action === "create") {
      if (!email || !username) throw new HttpError(400, "Email və istifadəçi adı tələb olunur");
      if (!workspaceId) throw new HttpError(400, "Workspace tapılmadı");
      if (action === "create" && String(body.password || "").length < 6) throw new HttpError(400, "Parol ən azı 6 simvol olmalıdır");
      const newId = await createAccount(client, { email, password: action === "create" ? body.password : null, username, fullName, workspaceId });
      await client.query(
        `insert into profiles (id, workspace_id, role, username, full_name, email, status, profile_json)
         values ($1, $2, $3, $4, $5, $6, 'active', $7)`,
        [newId, workspaceId, toDbRole(String(body.role || appRole)), username, fullName, email,
          action === "create" ? { appRole, position: String(body.position || "") } : { appRole }]);
      if (action === "create") return { ok: true, action, userId: newId, role: appRole };
      const inviteLink = await createAuthLink(client, newId, "invite", body.redirectTo);
      return { ok: true, action, userId: newId, inviteLink };
    }
    if (action === "approve") {
      if (!profileId) throw new HttpError(400, "profileId tələb olunur");
      const role = ["manager", "user", "admin"].includes(body.role) ? body.role : null;
      const { rows } = await client.query(
        "update profiles set status = 'active', role = coalesce($3::pm_role, role), updated_at = now() where id = $1 and workspace_id = $2 returning *",
        [profileId, workspaceId, role]);
      if (!rows[0]) throw new HttpError(404, "Profil bu workspace-də tapılmadı");
      return { ok: true, action, profile: rows[0] };
    }
    if (action === "set-role") {
      if (profileId === caller.id) throw new HttpError(400, "Öz rolunuzu dəyişə bilməzsiniz");
      const row = await target();
      if (row.role === "super_admin") throw new HttpError(403, "Super admin rolu dəyişdirilə bilməz");
      await client.query("update profiles set role = $3, profile_json = $4, updated_at = now() where id = $1 and workspace_id = $2",
        [profileId, workspaceId, toDbRole(appRole), { ...(row.profile_json || {}), appRole }]);
      return { ok: true, action, role: toDbRole(appRole), appRole };
    }
    if (action === "set-password") {
      const row = await target();
      if (row.role === "super_admin") throw new HttpError(403, "Super admin parolu dəyişdirilə bilməz");
      await setAccountPassword(profileId, body.password);
      return { ok: true, action, userId: profileId };
    }
    if (action === "reject") {
      await target();
      await client.query("delete from profiles where id = $1", [profileId]);
      await client.query("delete from accounts where id = $1", [profileId]);
      return { ok: true, action };
    }
    throw new HttpError(400, "Naməlum action");
  });
}

export async function handleFunctions(req, res, url) {
  if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
  const name = url.pathname.replace(/^\/functions\/v1\//, "");
  const body = await readJson(req, 1024 * 1024);
  if (name === "login-by-username") return sendJson(res, 200, await loginByUsername(req, body));
  const caller = requireCaller(req);
  if (name === "register-workspace") return sendJson(res, 200, await registerWorkspace(caller, body));
  if (name === "manage-user") return sendJson(res, 200, await manageUser(caller, body));
  if (name === "project-manager-mail") return sendJson(res, 200, await sendDirectMail(caller, body));
  throw new HttpError(404, "Funksiya tapılmadı");
}
