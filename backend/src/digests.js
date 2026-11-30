// Scheduled mail: hourly morning/evening digests and the daily deadline
// warning to project managers; plus direct sends requested by the client.
import { config } from "./config.js";
import { query } from "./db.js";
import {
  buildNameOf, daysUntil, eveningDigest, hourInTz, isLeadership, isOpen, isWholePortfolio,
  langOf, morningDigest, todayInTz, userProjects, userTasks
} from "./digest-text.js";
import { HttpError } from "./http-util.js";
import { platformMailReady, transportFor } from "./mailer.js";

const DEADLINE_WARN_DAYS = 3;
const DEADLINE_WARN_HOUR = 9;
const BAKU = "Asia/Baku";

async function loadWorkspaces() {
  const { rows } = await query(
    `select s.workspace_id, s.state_json, coalesce(st.settings_json->>'emailProvider', '') as provider
       from app_state s left join app_settings st on st.workspace_id = s.workspace_id
       join workspaces w on w.id = s.workspace_id
      where w.deleted_at is null`);
  return rows.map((r) => ({ workspaceId: r.workspace_id, state: r.state_json || {}, emailProvider: r.provider }));
}

async function recordNotification(workspaceId, type, recipient, subject, body) {
  await query(
    "insert into notifications (workspace_id, type, recipient, subject, body, status) values ($1, $2, $3, $4, $5, 'sent')",
    [workspaceId, type, recipient, subject, String(body || "").slice(0, 2000)]).catch((e) => console.warn("[mail] notification log", e.message));
}

async function runDeadlineWarnings(ws) {
  const result = { sent: [], errors: [] };
  if (hourInTz(BAKU) !== DEADLINE_WARN_HOUR) return result;
  const today = todayInTz(BAKU);
  const users = ws.state.users || [];
  const tasks = ws.state.tasks || [];
  const { transporter, from } = transportFor(ws.emailProvider);
  for (const project of (ws.state.projects || []).filter((p) => !p.archived)) {
    const due = tasks
      .filter((t) => (t.project === project.name || t.project === project.id) && t.status !== "Bitib" && isOpen(t))
      .map((t) => ({ t, d: daysUntil(t.end, today) }))
      .filter((x) => x.d !== null && x.d >= 0 && x.d <= DEADLINE_WARN_DAYS)
      .sort((a, b) => a.d - b.d);
    if (!due.length) continue;
    const emails = [...new Set((project.managerIds || [])
      .map((id) => users.find((u) => u.id === id)?.profile?.email?.trim())
      .filter(Boolean))];
    if (!emails.length) continue;
    const lines = due.map(({ t, d }) =>
      `• ${t.name} — son tarix ${t.end}${d === 0 ? " (BU GÜN)" : ` (${d} gün qalıb)`}${typeof t.progress === "number" ? `, icra ${t.progress}%` : ""}`);
    const subject = `⏰ ${project.name}: ${due.length} taskın son tarixinə ${DEADLINE_WARN_DAYS} gündən az qalıb`;
    const text = `Salam,\n\n"${project.name}" layihəsində son tarixinə ${DEADLINE_WARN_DAYS} gün və ya daha az qalan açıq tasklar:\n\n${lines.join("\n")}\n\nProject Manager`;
    for (const email of emails) {
      try {
        await transporter.sendMail({ from, to: email, subject, text });
        result.sent.push(email);
        await recordNotification(ws.workspaceId, "deadline-warning", email, subject, text);
      } catch (error) {
        result.errors.push(`${email}: ${error.message}`);
      }
    }
  }
  return result;
}

async function runUserDigests(ws, sent, errors) {
  const { transporter, from } = transportFor(ws.emailProvider);
  const users = ws.state.users || [];
  const tasks = ws.state.tasks || [];
  const projects = ws.state.projects || [];
  const nameOf = buildNameOf(users, ws.state.teams || []);
  for (const user of users) {
    const email = user.profile?.email?.trim();
    const forced = isLeadership(user);
    const wide = isWholePortfolio(user);
    const prefs = user.profile?.reportPrefs;
    if (!email || (!prefs && !forced)) continue;
    const tz = prefs?.timezone || BAKU;
    const hour = hourInTz(tz);
    const today = todayInTz(tz);
    const wantMorning = (forced || prefs?.morning?.enabled) && hour === (prefs?.morning?.hour ?? 9);
    const wantEvening = (forced || prefs?.evening?.enabled) && hour === (prefs?.evening?.hour ?? 18);
    if (!wantMorning && !wantEvening) continue;
    const myProjects = wide ? projects.filter((p) => !p.archived) : userProjects(projects, user.id);
    const mine = userTasks(tasks, myProjects, user.id);
    const daysBefore = prefs?.deadlineAlerts?.daysBefore || [3, 1];
    const L = langOf(prefs);
    const jobs = [];
    if (wantMorning) jobs.push({ kind: "morning", ...morningDigest(user, mine, myProjects, today, daysBefore, nameOf, wide, L) });
    if (wantEvening) jobs.push({ kind: "evening", ...eveningDigest(user, mine, myProjects, today, daysBefore, nameOf, wide, L) });
    for (const job of jobs) {
      if (job.empty && !forced) continue;
      try {
        await transporter.sendMail({ from, to: email, subject: job.subject, text: job.text });
        sent.push(`${email}:${job.kind}`);
        await recordNotification(ws.workspaceId, `digest-${job.kind}`, email, job.subject, job.text);
      } catch (error) {
        errors.push(`${email}: ${error.message}`);
      }
    }
  }
}

export async function runDigests() {
  const sent = [];
  const errors = [];
  for (const ws of await loadWorkspaces()) {
    try {
      const dw = await runDeadlineWarnings(ws);
      dw.sent.forEach((email) => sent.push(`${email}:deadline-warning`));
      errors.push(...dw.errors);
      await runUserDigests(ws, sent, errors);
    } catch (error) {
      errors.push(`${ws.workspaceId}: ${error.message}`);
    }
  }
  console.log(`[digests] sent=${sent.length} errors=${errors.length}${sent.length ? ` → ${sent.join(", ")}` : ""}${errors.length ? ` ⛔ ${errors.join(" | ")}` : ""}`);
  return { sent, errors };
}

// Change alerts and tests sent from the app (needs a signed-in caller).
export async function sendDirectMail(caller, payload) {
  const to = String(payload.recipients || "").split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  if (!to.length) return { skipped: true, reason: "No recipients configured" };
  if (!config.mailEnabled) return { skipped: true, reason: "Mail is disabled on this server" };
  const { rows } = await query("select workspace_id from profiles where id = $1 and status = 'active'", [caller.id]);
  if (!rows[0]) throw new HttpError(403, "Aktiv profil yoxdur");
  const settings = await query("select settings_json->>'emailProvider' as provider from app_settings where workspace_id = $1", [rows[0].workspace_id]);
  const { transporter, from, custom } = transportFor(settings.rows[0]?.provider || "");
  if (!custom && !platformMailReady()) return { skipped: true, reason: "SMTP is not configured" };
  const lines = (payload.alerts || []).map((a) => `${a.label}: ${a.taskName} (${a.project}, ${a.end})`);
  const text = payload.text || String(payload.template || "{{alerts}}").replaceAll("{{alerts}}", lines.join("\n"));
  const info = await transporter.sendMail({ from, to: to.join(", "), subject: payload.subject || "Project Manager", text });
  return { ok: true, provider: custom ? "workspace-smtp" : "platform-smtp", messageId: info.messageId, recipients: to };
}

// Hourly at minute 0 (Baku); also prunes old notifications at 03:00.
export function startScheduler() {
  const tick = async () => {
    try {
      if (config.mailEnabled) await runDigests();
      if (hourInTz(BAKU) === 3) {
        await query(`delete from notifications where created_at < now() - interval '14 days'
                     and (type = 'activity' or status in ('sent', 'read'))`);
      }
    } catch (error) {
      console.error("[scheduler]", error.message);
    }
    schedule();
  };
  const schedule = () => {
    const now = new Date();
    const next = new Date(now);
    next.setMinutes(0, 5, 0);
    if (next <= now) next.setHours(next.getHours() + 1);
    setTimeout(tick, next - now);
  };
  schedule();
}
