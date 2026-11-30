// Attachment storage on local disk. Upload/delete need a session and the
// path must sit in the caller's workspace folder; downloads use short-lived
// signed links (same flow the frontend already uses).
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";

import { requireCaller } from "./auth.js";
import { config } from "./config.js";
import { query } from "./db.js";
import { HttpError, readBody, readJson, sendJson } from "./http-util.js";
import { signFilePath, verifyFileToken } from "./tokens.js";

const BUCKET = "project-attachments";
const SAFE_SEGMENT = /^[A-Za-z0-9._-]{1,200}$/;
const RISKY_TYPES = new Set(["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "application/xml"]);

function parseObjectPath(rest) {
  const [bucket, ...segments] = rest.split("/").map((s) => decodeURIComponent(s));
  if (bucket !== BUCKET) throw new HttpError(404, "Bucket tapılmadı");
  if (segments.length < 2 || !segments.every((s) => SAFE_SEGMENT.test(s) && s !== "." && s !== "..")) {
    throw new HttpError(400, "Fayl yolu düzgün deyil");
  }
  const objectPath = segments.join("/");
  return { objectPath, workspaceId: segments[0], diskPath: path.join(config.filesDir, BUCKET, ...segments) };
}

async function callerWorkspace(callerId) {
  const { rows } = await query("select workspace_id, role, status from profiles where id = $1", [callerId]);
  const profile = rows[0];
  if (!profile || profile.status !== "active") throw new HttpError(403, "Aktiv profil yoxdur");
  return profile;
}

async function assertWorkspaceAccess(callerId, workspaceId) {
  const profile = await callerWorkspace(callerId);
  if (profile.role !== "super_admin" && profile.workspace_id !== workspaceId) throw new HttpError(403, "Bu fayla icazə yoxdur");
}

function safeContentType(value) {
  const type = String(value || "").split(";")[0].trim().toLowerCase();
  return !type || RISKY_TYPES.has(type) ? "application/octet-stream" : type;
}

async function upload(req, res, target) {
  const caller = requireCaller(req);
  await assertWorkspaceAccess(caller.id, target.workspaceId);
  const body = await readBody(req, config.maxUploadBytes);
  await fsp.mkdir(path.dirname(target.diskPath), { recursive: true });
  await fsp.writeFile(target.diskPath, body, { mode: 0o640 });
  await query(
    `insert into stored_files (path, workspace_id, content_type, size_bytes, created_by) values ($1, $2, $3, $4, $5)
     on conflict (path) do update set content_type = excluded.content_type, size_bytes = excluded.size_bytes`,
    [target.objectPath, target.workspaceId, safeContentType(req.headers["content-type"]), body.length, caller.id]);
  sendJson(res, 200, { Key: `${BUCKET}/${target.objectPath}` });
}

async function remove(req, res, target) {
  const caller = requireCaller(req);
  await assertWorkspaceAccess(caller.id, target.workspaceId);
  await fsp.rm(target.diskPath, { force: true });
  await query("delete from stored_files where path = $1", [target.objectPath]);
  sendJson(res, 200, [{ name: target.objectPath }]);
}

async function sign(req, res, target) {
  const caller = requireCaller(req);
  await assertWorkspaceAccess(caller.id, target.workspaceId);
  const { expiresIn } = await readJson(req, 4096);
  if (!fs.existsSync(target.diskPath)) throw new HttpError(404, "Fayl tapılmadı");
  const token = signFilePath(target.objectPath, expiresIn);
  const encoded = target.objectPath.split("/").map(encodeURIComponent).join("/");
  sendJson(res, 200, { signedURL: `/object/sign/${BUCKET}/${encoded}?token=${token}` });
}

async function download(req, res, url, target) {
  if (!verifyFileToken(target.objectPath, url.searchParams.get("token"))) throw new HttpError(403, "Link etibarsızdır və ya vaxtı keçib");
  const { rows } = await query("select content_type from stored_files where path = $1", [target.objectPath]);
  let stat;
  try {
    stat = await fsp.stat(target.diskPath);
  } catch {
    throw new HttpError(404, "Fayl tapılmadı");
  }
  const name = url.searchParams.get("download");
  const headers = {
    "content-type": safeContentType(rows[0]?.content_type),
    "content-length": stat.size,
    "x-content-type-options": "nosniff",
    "content-security-policy": "sandbox; default-src 'none'",
    "cache-control": "private, max-age=300"
  };
  if (name !== null) {
    const filename = name || path.basename(target.objectPath).replace(/^[0-9a-f-]{36}-/, "");
    headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`;
  }
  res.writeHead(200, headers);
  await pipeline(fs.createReadStream(target.diskPath), res);
}

export async function handleStorage(req, res, url) {
  const rest = url.pathname.replace(/^\/storage\/v1\/object\//, "");
  if (rest.startsWith("sign/")) {
    const target = parseObjectPath(rest.slice(5));
    if (req.method === "POST") return sign(req, res, target);
    if (req.method === "GET") return download(req, res, url, target);
  } else {
    const target = parseObjectPath(rest);
    if (req.method === "POST" || req.method === "PUT") return upload(req, res, target);
    if (req.method === "DELETE") return remove(req, res, target);
  }
  throw new HttpError(405, "Metod dəstəklənmir");
}
