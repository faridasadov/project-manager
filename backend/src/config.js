// Runtime configuration — every secret comes from the environment
// (/etc/pm/backend.env on the server), never from source.

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT || 8787),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  fileSigningKey: required("FILE_SIGNING_KEY"),
  filesDir: process.env.FILES_DIR || "/var/lib/pm/files",
  publicUrl: (process.env.PUBLIC_URL || "").replace(/\/+$/, ""),
  // Extra origins allowed as auth redirect targets (e.g. an SSH-tunnel test URL).
  extraRedirectOrigins: (process.env.EXTRA_REDIRECT_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean),
  mailEnabled: process.env.MAIL_ENABLED === "true",
  accessTokenTtlSeconds: 3600,
  refreshTokenTtlDays: 30,
  maxUploadBytes: 12 * 1024 * 1024,
  maxJsonBytes: 15 * 1024 * 1024,
  smtp: {
    host: process.env.SMTP_HOST || "smtp.zoho.com",
    port: Number(process.env.SMTP_PORT || 465),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.MAIL_FROM || (process.env.SMTP_USER ? `Project Manager <${process.env.SMTP_USER}>` : "")
  }
};
