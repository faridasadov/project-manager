import nodemailer from "nodemailer";

import { config } from "./config.js";

let platformTransport = null;

function platformTransporter() {
  if (!platformTransport) {
    platformTransport = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass }
    });
  }
  return platformTransport;
}

function fromForProvider(provider) {
  try {
    const user = decodeURIComponent(new URL(provider).username || "");
    if (user.includes("@")) return `Project Manager <${user}>`;
  } catch { /* fall back to the platform sender */ }
  return config.smtp.from;
}

// A workspace may bring its own SMTP server (smtps://user:pass@host:port);
// otherwise the platform account is used.
export function transportFor(provider = "") {
  const value = String(provider || "").trim();
  if (/^smtps?:\/\//i.test(value)) {
    try {
      return { transporter: nodemailer.createTransport(value), from: fromForProvider(value), custom: true };
    } catch { /* invalid URL → platform transport */ }
  }
  return { transporter: platformTransporter(), from: config.smtp.from, custom: false };
}

export function platformMailReady() {
  return Boolean(config.smtp.user && config.smtp.pass);
}

// Account emails (confirmation, recovery). When mail is off the link is only
// logged so an operator can hand it over manually.
export async function sendAccountMail({ to, subject, text }) {
  if (!config.mailEnabled || !platformMailReady()) {
    console.log(`[mail:disabled] to=${to} subject="${subject}"\n${text}`);
    return false;
  }
  await platformTransporter().sendMail({ from: config.smtp.from, to, subject, text });
  return true;
}
