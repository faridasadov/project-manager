// Digest text builders (morning/evening reports, az/ru/en), ported unchanged
// from the former mail function so emails look exactly the same.

// ── Date / timezone helpers ───────────────────────────────────────────────
function hourInTz(tz        )         {
  try {
    const s = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hour12: false }).format(new Date());
    return parseInt(s, 10) % 24;
  } catch { return new Date().getUTCHours(); }
}
function todayInTz(tz        )         {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  } catch { return new Date().toISOString().slice(0, 10); }
}
function daysUntil(dateStr                    , today        )                {
  if (!dateStr) return null;
  const d = new Date(dateStr.slice(0, 10) + "T00:00:00Z").getTime();
  const t = new Date(today + "T00:00:00Z").getTime();
  if (isNaN(d) || isNaN(t)) return null;
  return Math.round((d - t) / 86400000);
}
function isOpen(task           )          {
  if (task.completedAt) return false;
  if (typeof task.progress === "number" && task.progress >= 100) return false;
  const s = (task.status || "").toLowerCase();
  return !["completed", "done", "closed", "tamamlandı", "tamamlandi", "bağlı", "bagli"].includes(s);
}
function fmtDate(s         ) { return s ? s.slice(0, 10) : "-"; }

// Task-ın ən son kommentini qaytarır (mətn boşdursa null). Çoxsətirli komment
// tək sətrə yığılır, uzunsa qısaldılır ki gündəlik mail dağınıq olmasın.
function latestComment(t           )                                          {
  const list = Array.isArray(t.comments) ? t.comments : [];
  if (!list.length) return null;
  const c = list.reduce((a, b) =>
    new Date(b.createdAt || 0).getTime() >= new Date(a.createdAt || 0).getTime() ? b : a);
  const text = String(c.text || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const clipped = text.length > 160 ? text.slice(0, 157) + "…" : text;
  return { author: String(c.author || "").trim(), text: clipped };
}

// User-dependent scope: projects the user manages / is a member of,
// plus every task belonging to those projects. task.project may reference the
// project id OR its name; task.owner is a free-text resource label (not a user).
function userProjects(projects                , uid        )                 {
  return projects.filter((p) => !p.archived &&
    ((p.managerIds || []).includes(uid) || (p.teamMemberIds || []).includes(uid)));
}
// Rəhbərlik bütün şirkət layihələrini görür — gündəlik hesabatı da bütün
// portfel üzrə olmalıdır, yalnız üzvü olduğu layihələr üzrə deyil.
// isLeadership → hesabat MƏCBURİDİR (söndürülə bilməz, boş gündə də gedir).
function isLeadership(user           )          {
  return user.role === "rehberlik";
}
// isWholePortfolio → hesabatın ƏHATƏSİ bütün şirkətdir. Admin bütün iş sahəsini
// idarə etdiyi üçün (heç bir layihədə üzv olmasa da) hesabatı bütün portfeli
// əhatə etməlidir; rəhbərlik də eyni. Fərq: admin öz açarını (enabled) saxlayır,
// rəhbərlik məcburidir.
function isWholePortfolio(user           )          {
  return user.role === "rehberlik" || user.role === "admin";
}
function userTasks(tasks             , myProjects                , uid        )              {
  const keys = new Set        ();
  for (const p of myProjects) { if (p.id) keys.add(p.id); if (p.name) keys.add(p.name); }
  return tasks.filter((t) => (t.project && keys.has(t.project)) || t.owner === uid);
}
// Məsul resursunu (owner) oxunaqlı ada çevirir: "user:<id>" → tam ad / username,
// "team:<id>" → komanda adı (dil şəkilçisi ownerTag-də əlavə olunur).

function buildNameOf(users             , teams             )         {
  const byUser = new Map                ();
  for (const u of users) if (u.id) byUser.set(u.id, u.profile?.fullName || u.username || u.id);
  const byTeam = new Map                ();
  for (const t of teams) if (t.id) byTeam.set(t.id, t.name || t.id);
  return (owner         ) => {
    if (!owner) return "";
    if (owner.startsWith("user:")) return byUser.get(owner.slice(5)) || owner;
    if (owner.startsWith("team:")) return byTeam.get(owner.slice(5)) || owner;
    return byUser.get(owner) || owner;
  };
}
// Layihə tamamlanma faizi — UI-dəki projectCompletion ilə eyni məntiq:
// status "Bitib" → 100; əks halda layihənin task-larının progress ortalaması;
// task yoxdursa manual project.progress sahəsi (köhnə davranış). task.project
// layihənin id-nə VƏ YA adına istinad edə bilər.
function projectPercent(p              , tasks             )         {
  if (p.status === "Bitib") return 100;
  const pt = tasks.filter((t) => t.project && (t.project === p.id || t.project === p.name));
  if (pt.length) {
    const sum = pt.reduce((acc, t) => {
      const v = Number(t.progress);
      const val = Number.isFinite(v) ? v : (t.status === "Bitib" ? 100 : 0);
      return acc + Math.max(0, Math.min(100, val));
    }, 0);
    return Math.round(sum / pt.length);
  }
  const manual = Number((p                         ).progress);
  return Number.isFinite(manual) ? Math.min(100, Math.max(0, manual)) : 0;
}

function ownerTag(t           , nameOf        , L      ) {
  const n = nameOf(t.owner);
  if (!n) return "";
  const suffix = t.owner?.startsWith("team:") ? ` (${L.teamWord})` : "";
  return ` (${n}${suffix})`;
}

// ── Hesabat dilləri (az/ru/en) — istifadəçinin reportPrefs.language seçimi ──

const L10N = {
  az: {
    greeting: (name        ) => `Salam, ${name}!`,
    openTasks: (n        ) => `📋 Üzərində qalan tapşırıqlar: ${n}`,
    overdueBy: (d        ) => ` — ⛔ ${d} gün gecikib`,
    dueTodayTail: " — ⚠️ bu gün deadline",
    daysLeft: (d        ) => ` — ${d} gün qalıb`,
    overdue: (n        ) => `⛔ Gecikmiş: ${n}`,
    upcoming: "⏰ Yaxın deadline-lar:",
    companyProjects: (n        ) => `📁 Şirkət layihələri: ${n}`,
    myProjects: (n        ) => `📁 Aid olduğun layihələr: ${n}`,
    lastCommentLabel: "💬 Son komment",
    signature: "— Project Manager",
    morningSubject: (d        ) => `🌅 Səhər hesabatı — ${d}`,
    eveningSubject: (d        ) => `🌙 Gün sonu hesabatı — ${d}`,
    daySummary: (d        ) => `🌙 Günün yekunu — ${d}:`,
    completedToday: (n        ) => `✅ Bu gün tamamlanan: ${n}`,
    dueTodayOpen: (n        ) => `📌 Bu gün deadline olan (açıq): ${n}`,
    remaining: (n        ) => `Sabaha qalan açıq tapşırıq: ${n}`,
    teamWord: "komanda",
    status: { "Plan": "Plan", "Davam edir": "Davam edir", "Bitib": "Bitib" }
  },
  ru: {
    greeting: (name        ) => `Здравствуйте, ${name}!`,
    openTasks: (n        ) => `📋 Открытые задачи: ${n}`,
    overdueBy: (d        ) => ` — ⛔ просрочено на ${d} дн.`,
    dueTodayTail: " — ⚠️ дедлайн сегодня",
    daysLeft: (d        ) => ` — осталось ${d} дн.`,
    overdue: (n        ) => `⛔ Просроченные: ${n}`,
    upcoming: "⏰ Ближайшие дедлайны:",
    companyProjects: (n        ) => `📁 Проекты компании: ${n}`,
    myProjects: (n        ) => `📁 Ваши проекты: ${n}`,
    lastCommentLabel: "💬 Последний комментарий",
    signature: "— Project Manager",
    morningSubject: (d        ) => `🌅 Утренний отчёт — ${d}`,
    eveningSubject: (d        ) => `🌙 Отчёт за день — ${d}`,
    daySummary: (d        ) => `🌙 Итоги дня — ${d}:`,
    completedToday: (n        ) => `✅ Выполнено сегодня: ${n}`,
    dueTodayOpen: (n        ) => `📌 Дедлайн сегодня (открытые): ${n}`,
    remaining: (n        ) => `Открытых задач на завтра: ${n}`,
    teamWord: "команда",
    status: { "Plan": "План", "Davam edir": "В работе", "Bitib": "Завершено" }
  },
  en: {
    greeting: (name        ) => `Hello, ${name}!`,
    openTasks: (n        ) => `📋 Open tasks: ${n}`,
    overdueBy: (d        ) => ` — ⛔ ${d} day(s) overdue`,
    dueTodayTail: " — ⚠️ due today",
    daysLeft: (d        ) => ` — ${d} day(s) left`,
    overdue: (n        ) => `⛔ Overdue: ${n}`,
    upcoming: "⏰ Upcoming deadlines:",
    companyProjects: (n        ) => `📁 Company projects: ${n}`,
    myProjects: (n        ) => `📁 Your projects: ${n}`,
    lastCommentLabel: "💬 Latest comment",
    signature: "— Project Manager",
    morningSubject: (d        ) => `🌅 Morning report — ${d}`,
    eveningSubject: (d        ) => `🌙 End-of-day report — ${d}`,
    daySummary: (d        ) => `🌙 Day summary — ${d}:`,
    completedToday: (n        ) => `✅ Completed today: ${n}`,
    dueTodayOpen: (n        ) => `📌 Due today (open): ${n}`,
    remaining: (n        ) => `Open tasks remaining: ${n}`,
    teamWord: "team",
    status: { "Plan": "Planned", "Davam edir": "In progress", "Bitib": "Completed" }
  }
};
// Status kanonik AZ-dır ("Plan"/"Davam edir"/"Bitib"). Hesabat dilinə çevir;
// workspace-in xüsusi (custom) statusu tərcümədə yoxdursa xam qalır.
function localizeStatus(raw                    , L      )         {
  if (!raw) return "-";
  return L.status[raw] || raw;
}
function langOf(prefs              )       {
  const l = prefs?.language;
  return (l === "ru" || l === "en") ? L10N[l] : L10N.az;
}

// ── Digest builders (Azerbaijani) ─────────────────────────────────────────
// Portfel gövdəsi — həm səhər, həm axşam hesabatı üçün ortaq: açıq tapşırıqlar,
// gecikmişlər, yaxın deadline-lar və layihələr.
function portfolioLines(mine             , myProjects                , today        , daysBefore          , nameOf        , leadership         , L      ) {
  const open = mine.filter(isOpen);
  const soon = (daysBefore && daysBefore.length ? daysBefore : [3, 1]);
  const maxSoon = Math.max(...soon);
  const dueSoon = open.filter((t) => { const d = daysUntil(t.end, today); return d !== null && d <= maxSoon && d >= 0; });
  const overdue = open.filter((t) => { const d = daysUntil(t.end, today); return d !== null && d < 0; });

  const lines           = [];
  lines.push(L.openTasks(open.length));
  for (const t of open.slice(0, 30)) {
    const d = daysUntil(t.end, today);
    const tail = d === null ? "" : d < 0 ? L.overdueBy(Math.abs(d)) : d === 0 ? L.dueTodayTail : L.daysLeft(d);
    lines.push(`  • ${t.name}${ownerTag(t, nameOf, L)} [${localizeStatus(t.status, L)}, ${t.progress ?? 0}%]${tail}`);
    // Son komment — varsa göstər, yoxdusa kommentsiz keç (Farid tələbi).
    const lc = latestComment(t);
    if (lc) lines.push(`      ${L.lastCommentLabel}: ${lc.author ? lc.author + " — " : ""}${lc.text}`);
  }
  if (overdue.length) { lines.push(""); lines.push(L.overdue(overdue.length)); }
  if (dueSoon.length) {
    lines.push(""); lines.push(L.upcoming);
    for (const t of dueSoon) lines.push(`  • ${t.name} — ${fmtDate(t.end)}`);
  }
  if (myProjects.length) {
    lines.push(""); lines.push(leadership ? L.companyProjects(myProjects.length) : L.myProjects(myProjects.length));
    for (const p of myProjects.slice(0, 20)) lines.push(`  • ${p.name} [${localizeStatus(p.status, L)}, ${projectPercent(p, mine)}%]`);
  }
  return { lines, open };
}

function morningDigest(user           , mine             , myProjects                , today        , daysBefore          , nameOf        , leadership         , L      ) {
  const { lines: body, open } = portfolioLines(mine, myProjects, today, daysBefore, nameOf, leadership, L);
  const lines = [L.greeting(user.profile?.fullName || user.username || ""), "", ...body, "", L.signature];
  return { subject: L.morningSubject(today), text: lines.join("\n"), empty: open.length === 0 && myProjects.length === 0 };
}

// Axşam hesabatı da səhər kimi tam informativdir; günün yekunu (tamamlanan,
// bu gün deadline, sabaha qalan) sonda ayrıca blokda gəlir.
function eveningDigest(user           , mine             , myProjects                , today        , daysBefore          , nameOf        , leadership         , L      ) {
  const { lines: body, open } = portfolioLines(mine, myProjects, today, daysBefore, nameOf, leadership, L);
  const completedToday = mine.filter((t) => t.completedAt && t.completedAt.slice(0, 10) === today);
  const dueToday = open.filter((t) => t.end && t.end.slice(0, 10) === today);

  const lines = [L.greeting(user.profile?.fullName || user.username || ""), "", ...body, ""];
  lines.push("──────────────────────────");
  lines.push(L.daySummary(today));
  lines.push("");
  lines.push(L.completedToday(completedToday.length));
  for (const t of completedToday.slice(0, 30)) lines.push(`  • ${t.name}${ownerTag(t, nameOf, L)}`);
  lines.push("");
  lines.push(L.dueTodayOpen(dueToday.length));
  for (const t of dueToday.slice(0, 30)) lines.push(`  • ${t.name}${ownerTag(t, nameOf, L)} [${t.progress ?? 0}%]`);
  lines.push("");
  lines.push(L.remaining(open.length));
  lines.push(""); lines.push(L.signature);
  return { subject: L.eveningSubject(today), text: lines.join("\n"), empty: open.length === 0 && myProjects.length === 0 && completedToday.length === 0 };
}

export {
  hourInTz,
  todayInTz,
  daysUntil,
  isOpen,
  fmtDate,
  userProjects,
  isLeadership,
  isWholePortfolio,
  userTasks,
  buildNameOf,
  langOf,
  morningDigest,
  eveningDigest
};
