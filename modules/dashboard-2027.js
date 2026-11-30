// Project Manager — "Komanda mərkəzi" dashboard.
// Lovable "Layihə Vizual" src/routes/index.tsx-in birə-bir vanilla köçürməsi
// (struktur, sinif ölçüləri, ikonlar, rənglər). Mock data əvəzinə real task
// datası: dövr müqayisəsi start/end/completedAt-dan, həftəlik yüklənmə task-ın
// bu həftəyə düşən iş saatlarından hesablanır.
// Classic script (no ES module). Saf hesablama + markup; DOM wrapper script.js-dədir.
// Deps (runtime): appState, appSettings, statuses, currentUser, isoDate, parseDate,
// daysUntil, escapeHtml, getProject, isTaskBlocked, incompleteDependencies,
// plannedHoursForTask, actualHoursForTask, workingDaysBetween, dailyWorkHours,
// portfolioMetrics, visibleProjects, visibleRegisters, projectGovernanceAudit,
// resourceLabel, userDisplayLabel.

const dash27State = { trend: "week", period: "7g", sortKey: "variance", sortDir: "asc", showAllAttention: false };
const DASH27_ATTENTION_LIMIT = 8;

const DASH27_MS_DAY = 86400000;
const DASH27_PERIOD_DAYS = { "7g": 7, "30g": 30, rub: 91 };
const DASH27_PERIOD_LABEL = { "7g": "7 gün", "30g": "30 gün", rub: "Rüb" };
const DASH27_PERIOD_PREV = { "7g": "ötən həftəyə nisbətən", "30g": "ötən 30 günə nisbətən", rub: "ötən rübə nisbətən" };
const DASH27_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const DASH27_MONTHS_SHORT = ["Yan", "Fev", "Mar", "Apr", "May", "İyn", "İyl", "Avq", "Sen", "Okt", "Noy", "Dek"];
const DASH27_WEEKDAYS = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];
const DASH27_WEEKDAYS_SHORT = ["Baz", "B.e.", "Ç.a.", "Çər", "C.a.", "Cüm", "Şən"];
const DASH27_LOAD_SCALE = 140;
const DASH27_SPARK_POINTS = 8;

// lucide ikonları (Lovable ilə eyni)
const DASH27_ICONS = {
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  calendarClock: '<path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h5"/><path d="M17.5 17.5 16 16.3V14"/><circle cx="16" cy="16" r="6"/>',
  check: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  circle: '<circle cx="12" cy="12" r="10"/>',
  command: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/>',
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sparkles: '<path d="M9.94 14.06A2 2 0 0 0 8.5 12.62L2.37 11.04a.5.5 0 0 1 0-.96L8.5 8.5A2 2 0 0 0 9.94 7.06l1.58-6.13a.5.5 0 0 1 .96 0L14.06 7.06A2 2 0 0 0 15.5 8.5l6.13 1.58a.5.5 0 0 1 0 .96L15.5 12.62a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0z"/>',
  trendingUp: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  arrowDown: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  arrowUpDown: '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>'
};

function dash27Icon(name, cls = "") {
  return `<svg class="d27-ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DASH27_ICONS[name] || ""}</svg>`;
}

// ── Tarix köməkçiləri ────────────────────────────────────────────────────────
const dash27Day = (value) => String(value || "").slice(0, 10);
const dash27Shift = (iso, days) => isoDate(new Date(Date.parse(iso + "T00:00:00Z") + days * DASH27_MS_DAY));
const dash27Between = (from, to) => Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DASH27_MS_DAY);

function dash27DoneAt(task) {
  return task.status === "Bitib" ? dash27Day(task.completedAt || task.end) : "";
}

function dash27OpenAt(task, day) {
  const start = dash27Day(task.start);
  const doneAt = dash27DoneAt(task);
  return (!start || start <= day) && (!doneAt || doneAt > day);
}

function dash27OverdueAt(task, day) {
  const end = dash27Day(task.end);
  const doneAt = dash27DoneAt(task);
  return Boolean(end) && end < day && (!doneAt || doneAt > day);
}

function dash27ShortDate(iso) {
  const d = new Date(dash27Day(iso) + "T00:00:00Z");
  return Number.isNaN(d.getTime()) ? "-" : `${d.getUTCDate()} ${DASH27_MONTHS_SHORT[d.getUTCMonth()]}`;
}

function dash27LongDate() {
  const d = new Date();
  return `${d.getDate()} ${DASH27_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${DASH27_WEEKDAYS[d.getDay()]}`;
}

function dash27Greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Sabahınız xeyir" : h < 18 ? "Günortanız xeyir" : "Axşamınız xeyir";
}

function dash27Relative(iso) {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return "indicə";
  if (mins < 60) return `${mins} dəq əvvəl`;
  if (mins < 1440) return `${Math.floor(mins / 60)} saat əvvəl`;
  const days = Math.floor(mins / 1440);
  return days === 1 ? "dünən" : `${days} gün əvvəl`;
}

const dash27FmtNum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const dash27PctDelta = (prev, cur) => (prev === 0 ? (cur === 0 ? 0 : 100) : Math.round(((cur - prev) / prev) * 100));

function dash27Initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function dash27PersonName(value) {
  // İstifadəçi adı (farid) → tam ad (Farid Asadov); resurs dəyəri → etiket.
  const v = String(value || "");
  if (v && !v.includes(":")) return userDisplayLabel(v) || v;
  return resourceLabel(v) || userDisplayLabel(v) || v;
}

// ── Hesablama ────────────────────────────────────────────────────────────────
function dash27Counts(tasks, day) {
  return {
    total: tasks.filter((t) => !dash27Day(t.start) || dash27Day(t.start) <= day).length,
    active: tasks.filter((t) => dash27OpenAt(t, day)).length,
    done: tasks.filter((t) => dash27DoneAt(t) && dash27DoneAt(t) <= day).length,
    overdue: tasks.filter((t) => dash27OverdueAt(t, day)).length
  };
}

function dash27Stats(tasks) {
  const today = isoDate(new Date());
  const days = DASH27_PERIOD_DAYS[dash27State.period];
  const samples = Array.from({ length: DASH27_SPARK_POINTS }, (_, i) =>
    dash27Shift(today, -Math.round(days * (1 - i / (DASH27_SPARK_POINTS - 1)))));
  const series = samples.map((day) => dash27Counts(tasks, day));
  const pick = (key) => series.map((s) => s[key]);
  const open = tasks.filter((t) => t.status !== "Bitib");
  const blocked = open.filter(isTaskBlocked);
  const metrics = portfolioMetrics(tasks);
  return {
    today, days,
    now: series[series.length - 1],
    prev: series[0],
    spark: { total: pick("total"), active: pick("active"), done: pick("done"), overdue: pick("overdue") },
    blocked,
    overdue: open.filter((t) => daysUntil(t.end) < 0),
    planHours: tasks.reduce((s, t) => s + plannedHoursForTask(t), 0),
    factHours: tasks.reduce((s, t) => s + actualHoursForTask(t), 0),
    ipma: metrics.governanceScore,
    doneInPeriod: tasks.filter((t) => dash27DoneAt(t) > dash27Shift(today, -days)).length,
    doneInPrev: tasks.filter((t) => {
      const d = dash27DoneAt(t);
      return d > dash27Shift(today, -2 * days) && d <= dash27Shift(today, -days);
    }).length
  };
}

// Trend öz seçicisi ilə: Həftəlik (son 7 gün, günlük), Aylıq (son 30 gün,
// 3 günlük hissələr), İllik (son 12 ay, aylıq). Plan = son tarixi o hissəyə
// düşən, tamamlanan = o hissədə bitən task sayı.
const DASH27_TREND_LABEL = { week: "Həftəlik", month: "Aylıq", year: "İllik" };
function dash27Trend(tasks) {
  const today = isoDate(new Date());
  const mode = dash27State.trend;
  let buckets;
  if (mode === "year") {
    const now = new Date();
    buckets = Array.from({ length: 12 }, (_, i) => {
      const m = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`;
      return { name: DASH27_MONTHS_SHORT[m.getMonth()], title: `${DASH27_MONTHS[m.getMonth()]} ${m.getFullYear()}`, test: (d) => d && d.startsWith(key) };
    });
  } else {
    const bucketDays = mode === "week" ? 1 : 3;
    const count = mode === "week" ? 7 : 10;
    buckets = Array.from({ length: count }, (_, i) => {
      const end = dash27Shift(today, -(count - 1 - i) * bucketDays);
      const start = dash27Shift(end, -bucketDays + 1);
      const date = new Date(end + "T00:00:00Z");
      return {
        name: mode === "week" ? DASH27_WEEKDAYS_SHORT[date.getUTCDay()] : dash27ShortDate(end),
        title: bucketDays === 1 ? dash27ShortDate(end) : `${dash27ShortDate(start)} – ${dash27ShortDate(end)}`,
        test: (d) => d && d >= start && d <= end
      };
    });
  }
  return buckets.map((b) => ({
    name: b.name,
    title: b.title,
    planned: tasks.filter((t) => b.test(dash27Day(t.end))).length,
    done: tasks.filter((t) => b.test(dash27DoneAt(t))).length
  }));
}

function dash27Attention(tasks) {
  const open = tasks.filter((t) => t.status !== "Bitib");
  const blocked = open.filter(isTaskBlocked);
  const blockedIds = new Set(blocked.map((t) => t.id));
  const overdue = open
    .filter((t) => daysUntil(t.end) < 0 && !blockedIds.has(t.id))
    .map((t) => ({ task: t, kind: "overdue", late: -daysUntil(t.end) }))
    .sort((a, b) => b.late - a.late);
  return [...overdue, ...blocked.map((t) => ({ task: t, kind: "blocked", late: Math.max(0, -daysUntil(t.end)) }))];
}

function dash27BlockedBy(task) {
  return incompleteDependencies(task).map((item) => item.name).filter(Boolean).join(", ");
}

// Bu həftə (B.e.–Cümə) hər icraçıya düşən plan saatı vs. həftəlik tutum.
function dash27WeeklyLoad(tasks) {
  const today = new Date();
  const monday = isoDate(new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7)));
  const friday = dash27Shift(monday, 4);
  const capacity = Number(appSettings.capacityHours) || 40;
  const rows = new Map();
  tasks.filter((t) => t.status !== "Bitib").forEach((t) => {
    const who = t.projectResource || t.owner;
    const start = dash27Day(t.start);
    const end = dash27Day(t.end);
    if (!who || !start || !end) return;
    // Gecikmiş açıq task da bu həftə işlənir: qalan işi (1 − icra%) bu həftənin
    // iş günlərinə yayılır. Əvvəl son tarixi keçmiş tasklar sayılmırdı → boş kart.
    const overdue = end < monday;
    const from = overdue ? monday : (start > monday ? start : monday);
    const to = overdue ? friday : (end < friday ? end : friday);
    if (from > to) return;
    const weekDays = workingDaysBetween(from, to);
    const totalDays = workingDaysBetween(start, end) || 1;
    const remaining = Math.max(0, 1 - (Number(t.progress) || 0) / 100);
    const hours = overdue
      ? weekDays * dailyWorkHours() * remaining
      : Number(t.plannedHours)
        ? (Number(t.plannedHours) * weekDays) / totalDays
        : weekDays * dailyWorkHours();
    rows.set(who, (rows.get(who) || 0) + hours);
  });
  return [...rows.entries()]
    .map(([who, planned]) => ({ who, planned: Math.round(planned), capacity }))
    .filter((r) => r.planned > 0)
    .sort((a, b) => b.planned - a.planned)
    .slice(0, 10);
}

const dash27LoadPct = (l) => Math.round((l.planned / l.capacity) * 100);
const dash27Overloaded = (l) => l.planned > l.capacity;

function dash27Health(tasks) {
  const today = isoDate(new Date());
  return visibleProjects().map((project) => {
    const own = tasks.filter((t) => t.project === project.name);
    const weight = own.reduce((s, t) => s + (plannedHoursForTask(t) || 1), 0) || 1;
    const progress = Math.round(own.reduce((s, t) =>
      s + (t.status === "Bitib" ? 100 : Number(t.progress) || 0) * (plannedHoursForTask(t) || 1), 0) / weight);
    const starts = own.map((t) => dash27Day(t.start)).filter(Boolean).sort();
    const ends = own.map((t) => dash27Day(t.end)).filter(Boolean).sort();
    const start = starts[0];
    const end = ends[ends.length - 1];
    const span = start && end ? Math.max(1, dash27Between(start, end)) : 0;
    const elapsed = span ? Math.min(span, Math.max(0, dash27Between(start, today))) : 0;
    const expected = span ? (elapsed / span) * 100 : 0;
    const variance = span ? Math.round(((progress - expected) / 100) * span) : 0;
    const risks = visibleRegisters(project.name).filter((r) => r.type === "risk" && r.status !== "Resolved").length;
    return { name: project.name, progress, variance, risks, ipma: projectGovernanceAudit(project).score, count: own.length };
  }).filter((row) => row.count > 0);
}

const dash27AtRisk = (p) => p.variance <= -7 || p.risks >= 4 || p.ipma < 65;

function dash27SortedHealth(rows) {
  const { sortKey, sortDir } = dash27State;
  const m = sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sortKey === "name" ? a.name.localeCompare(b.name, "az") * m : (a[sortKey] - b[sortKey]) * m);
}

function dash27Activity(tasks, limit = 8) {
  const events = [];
  tasks.forEach((t) => {
    (t.comments || []).forEach((c) => events.push({ at: c.createdAt, who: c.author, kind: "update", text: `“${t.name}” üzrə şərh yazdı` }));
    if (t.status === "Bitib" && t.completedAt) events.push({ at: t.completedAt, who: t.completedBy, kind: "done", text: `“${t.name}” taskını tamamladı` });
    (t.stageHistory || []).forEach((h) => events.push({ at: h.at, who: h.by, kind: "update", text: `“${t.name}” → ${h.stage} mərhələsinə keçirdi` }));
  });
  return events
    .filter((e) => e.at && !Number.isNaN(Date.parse(e.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}

function dash27NextSteps(tasks, attention, load, health, stats) {
  const out = [];
  const late = attention.find((i) => i.kind === "overdue");
  if (late) out.push({ tone: "overdue", text: `“${late.task.name}” üçün yeni tarix razılaşdır`,
    detail: `${late.late} gün gecikir · icra ${Number(late.task.progress) || 0}%`, taskId: late.task.id });
  const blocked = attention.find((i) => i.kind === "blocked");
  if (blocked) out.push({ tone: "blocked", text: `“${dash27BlockedBy(blocked.task)}” asılılığını həll et`,
    detail: `“${blocked.task.name}” bunu gözləyir`, taskId: blocked.task.id });
  const sorted = [...load].sort((a, b) => dash27LoadPct(b) - dash27LoadPct(a));
  const top = sorted[0];
  const free = sorted[sorted.length - 1];
  const first = (v) => dash27PersonName(v).split(" ")[0];
  if (top && free && dash27Overloaded(top) && top.who !== free.who) out.push({ tone: "risk",
    text: `${first(top.who)} üzərindən ${top.planned - top.capacity} saat işi ${first(free.who)}-ə ötür`,
    detail: `Yüklənmə ${dash27LoadPct(top)}% · ${first(free.who)} ${dash27LoadPct(free)}%`, view: "teams" });
  const worst = [...health].sort((a, b) => a.variance - b.variance)[0];
  if (worst && dash27AtRisk(worst)) out.push({ tone: "risk", text: `${worst.name} üçün risk icmalı təyin et`,
    detail: `${Math.abs(worst.variance)} gün geridə · ${worst.risks} açıq risk`, view: "projects" });
  const over = dash27PctDelta(stats.planHours, stats.factHours);
  if (stats.planHours && over > 5) out.push({ tone: "neutral", text: "Fakt saatlar planı keçir — qiymətləndirmələri yenilə",
    detail: `Fakt plandan ${over}% çox`, view: "reports" });
  return out.slice(0, 5);
}

function dash27Summary(stats) {
  const overdue = stats.overdue.length;
  const blocked = stats.blocked.length;
  const d = dash27PctDelta(stats.doneInPrev, stats.doneInPeriod);
  const parts = [
    overdue > 0 ? `${overdue} task gecikir` : "gecikən task yoxdur",
    blocked > 0 ? `${blocked} bloklanıb` : "bloklanmış task yoxdur",
    d > 0 ? `tamamlanma ${d}% artıb` : d < 0 ? `tamamlanma ${Math.abs(d)}% azalıb` : "tamamlanma dəyişməyib"
  ];
  const s = parts.join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── SVG ──────────────────────────────────────────────────────────────────────
function dash27Sparkline(data, tone) {
  const w = 76, h = 26;
  const min = Math.min(...data), max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / span) * (h - 6)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const [lx, ly] = pts[pts.length - 1];
  return `<svg class="d27-spark tone-${tone}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <path d="${d} L${w},${h} L0,${h} Z" class="area"/><path d="${d}" class="line"/><circle cx="${lx}" cy="${ly}" r="2.25" class="dot"/></svg>`;
}

// Monoton-ə yaxın hamar əyri (Catmull-Rom → Bezier), recharts "monotone" görünüşü.
function dash27Smooth(pts) {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    c1[1] = Math.min(Math.max(c1[1], Math.min(p1[1], p2[1])), Math.max(p1[1], p2[1]));
    c2[1] = Math.min(Math.max(c2[1], Math.min(p1[1], p2[1])), Math.max(p1[1], p2[1]));
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function dash27TrendSvg(data) {
  const w = 800, h = 224, left = 34, right = 6, top = 8, bottom = 24;
  const max = Math.max(1, ...data.map((p) => Math.max(p.planned, p.done)));
  const niceMax = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  const x = (i) => left + (i / Math.max(1, data.length - 1)) * (w - left - right);
  const y = (v) => top + (1 - v / niceMax) * (h - top - bottom);
  const done = dash27Smooth(data.map((p, i) => [x(i), y(p.done)]));
  const plan = dash27Smooth(data.map((p, i) => [x(i), y(p.planned)]));
  const ticks = [0, 1, 2, 3, 4].map((k) => Math.round((niceMax / 4) * k));
  const labelEvery = Math.max(1, Math.ceil(data.length / 7));
  return `<svg class="d27-trend" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="d27DoneGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="var(--d-primary)" stop-opacity="0.22"/><stop offset="100%" stop-color="var(--d-primary)" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${done} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z" fill="url(#d27DoneGrad)"/>
    <path d="${done}" class="done"/><path d="${plan}" class="plan"/>
  </svg>
  <div class="d27-trend-y" aria-hidden="true">${ticks.slice().reverse().map((t) => `<span>${t}</span>`).join("")}</div>
  <div class="d27-trend-x" aria-hidden="true">${data.map((p, i) => `<span style="left:${(x(i) / w) * 100}%">${(i % labelEvery === 0 || i === data.length - 1) ? escapeHtml(p.name) : ""}</span>`).join("")}</div>
  <div class="d27-trend-hits">${data.map((p, i) => {
    const cx = (x(i) / w) * 100;
    const stepPct = ((w - left - right) / Math.max(1, data.length - 1) / w) * 100;
    return `<div class="lv-line-hit" style="left:${cx - stepPct / 2}%;width:${stepPct}%">
      <i class="lv-line-cursor"></i>
      <i class="lv-line-active" style="top:${(y(p.done) / h) * 100}%"></i>
      <div class="lv-tip ${i >= data.length / 2 ? "flip" : ""}" role="tooltip"><p>${escapeHtml(p.title || p.name)}</p>
        <span style="color:var(--d-primary)">Tamamlanan : ${p.done}</span><span style="color:var(--d-muted-fg)">Plan : ${p.planned}</span></div>
    </div>`;
  }).join("")}</div>`;
}

// ── Markup ───────────────────────────────────────────────────────────────────
function dash27Panel({ cls = "", title, subtitle, icon, action = "", summary = "", body }) {
  return `<section class="d27-panel ${cls}">
    <header class="d27-panel-head">
      <div class="d27-panel-title">
        ${icon ? `<span class="d27-panel-icon">${dash27Icon(icon)}</span>` : ""}
        <div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ""}</div>
      </div>${action}
    </header>
    ${summary ? `<p class="d27-sr">${escapeHtml(summary)}</p>` : ""}${body}
  </section>`;
}

function dash27Avatar(value, size = 28) {
  const name = dash27PersonName(value);
  return `<span class="d27-avatar" style="width:${size}px;height:${size}px" title="${escapeHtml(name)}" aria-hidden="true">${escapeHtml(dash27Initials(name))}</span>`;
}

function dash27HeaderMarkup(stats) {
  const fullName = currentUser?.profile?.fullName || currentUser?.fullName || currentUser?.username || "";
  const first = String(fullName).split(" ")[0];
  const p = dash27State.period;
  return `<header class="d27-header d27-glass d27-anim">
    <div class="d27-header-main">
      <p class="d27-date"><time>${escapeHtml(dash27LongDate())}</time></p>
      <h1>${dash27Greeting()}${first ? `, ${escapeHtml(first)}` : ""}</h1>
      <p class="d27-summary">
        <span class="d27-pill-primary">${dash27Icon("sparkles")}${p === "7g" ? "Bu həftə" : DASH27_PERIOD_LABEL[p]}</span>
        <span class="d27-summary-text">${escapeHtml(dash27Summary(stats))}.</span>
      </p>
    </div>
    <div class="d27-header-tools">
      <button type="button" class="d27-search" data-d27-cmd aria-label="Axtarış və əmrlər (Ctrl+K)">
        ${dash27Icon("search")}<span>Axtar və ya əmr…</span><kbd>${dash27Icon("command")}K</kbd>
      </button>
      <div class="d27-toggle" role="group" aria-label="Dövr seçimi">
        ${Object.keys(DASH27_PERIOD_LABEL).map((key) => `<button type="button" data-d27-period="${key}" aria-pressed="${p === key}">${DASH27_PERIOD_LABEL[key]}</button>`).join("")}
      </div>
    </div>
  </header>`;
}

function dash27KpiCard(k, i) {
  const delta = dash27PctDelta(k.prev, k.value);
  const up = delta > 0;
  const good = delta === 0 ? null : up === k.upIsGood;
  const tinted = k.tint && k.value > 0;
  const noHistory = Boolean(k.noHistory);
  const tone = tinted ? k.tint : "primary";
  const note = DASH27_PERIOD_PREV[dash27State.period];
  const label = delta === 0 ? "Dəyişməyib" : up ? `${Math.abs(delta)}% artıb` : `${Math.abs(delta)}% azalıb`;
  return `<li class="d27-anim ${i === 6 ? "d27-kpi-last" : ""}"><div class="d27-kpi ${tinted ? `tint-${k.tint}` : ""}">
    <div class="d27-kpi-top"><span>${k.label}</span>${tinted ? `<i class="d27-kpi-dot ${k.tint}"></i>` : ""}</div>
    <div class="d27-kpi-value"><strong class="${k.value < 1000 ? "kpi-num" : ""}">${dash27FmtNum(k.value)}</strong>
      ${k.suffix ? `<span class="suffix">${k.suffix}</span>` : ""}${k.extra ? `<span class="extra">${k.extra}</span>` : ""}</div>
    <div class="d27-kpi-foot">
      ${noHistory
        ? `<span class="d27-delta flat" title="Bu göstəricinin tarixçəsi saxlanmır">—</span>`
        : `<span class="d27-delta ${good === null ? "flat" : good ? "good" : "bad"}" aria-label="${label}, ${note}">
        ${delta === 0 ? "" : dash27Icon(up ? "arrowUp" : "arrowDown")}${Math.abs(delta)}%</span>`}
      ${dash27Sparkline(k.spark, tone)}
    </div>
  </div></li>`;
}

function dash27KpiMarkup(stats) {
  const s = stats;
  const donePct = s.now.total ? Math.round((s.now.done / s.now.total) * 100) : 0;
  const flat = (v) => Array(DASH27_SPARK_POINTS).fill(v);
  const kpis = [
    { label: "Cəmi task", value: s.now.total, prev: s.prev.total, spark: s.spark.total, upIsGood: true },
    { label: "Aktiv", value: s.now.active, prev: s.prev.active, spark: s.spark.active, upIsGood: true },
    { label: "Tamamlandı", value: s.now.done, prev: s.prev.done, spark: s.spark.done, extra: `${donePct}%`, upIsGood: true },
    { label: "Gecikmiş", value: s.overdue.length, prev: s.prev.overdue, spark: s.spark.overdue, upIsGood: false, tint: "destructive" },
    { label: "Bloklanmış", value: s.blocked.length, prev: s.blocked.length, spark: flat(s.blocked.length), upIsGood: false, tint: "warning", noHistory: true },
    { label: "Plan / Fakt saat", value: Math.round(s.planHours), prev: Math.round(s.planHours), spark: flat(s.planHours),
      suffix: `/ ${dash27FmtNum(s.factHours)} s`, upIsGood: true, noHistory: true },
    { label: "IPMA balı", value: s.ipma, prev: s.ipma, spark: flat(s.ipma), suffix: "/ 100", upIsGood: true, noHistory: true }
  ];
  return `<ul class="d27-kpis" aria-label="Əsas göstəricilər">${kpis.map(dash27KpiCard).join("")}</ul>`;
}

function dash27AttentionMarkup(items, stats) {
  const action = `<div class="d27-chips">
    <span class="d27-chip destructive">${stats.overdue.length} gecikmiş</span>
    <span class="d27-chip warning">${stats.blocked.length} bloklanmış</span></div>`;
  // Telefonda (Lovable) ilk 5 göstərilir, düymə sayğacsız: "Hamısını göstər".
  const phone = window.matchMedia?.("(max-width: 767px)").matches;
  const limit = phone ? 5 : DASH27_ATTENTION_LIMIT;
  const shown = dash27State.showAllAttention ? items : items.slice(0, limit);
  const more = items.length - shown.length;
  const toggle = items.length > limit
    ? `<button type="button" class="d27-more" data-d27-more>${more ? (phone ? "Hamısını göstər" : `Hamısını göstər (+${more})`) : "Daha az göstər"}</button>` : "";
  const body = items.length ? `<ul class="d27-att">${shown.map(({ task, kind, late }) => {
    const isLate = kind === "overdue";
    const who = task.projectResource || task.owner;
    return `<li>
      <div class="d27-att-main">
        <span class="d27-att-icon ${isLate ? "destructive" : "warning"}">${dash27Icon(isLate ? "alert" : "ban")}</span>
        <div class="d27-att-text">
          <div class="d27-att-title">${escapeHtml(task.name)}</div>
          <div class="d27-att-meta">
            <span class="${isLate ? "destructive" : "warning"}">${isLate ? `${late} gün gecikir` : `Bloklayır: ${escapeHtml(dash27BlockedBy(task))}`}</span>
            <span aria-hidden="true">·</span><span class="trunc">${escapeHtml(getProject(task))}</span>
            <span aria-hidden="true">·</span><span>Son tarix ${escapeHtml(dash27ShortDate(task.end))}</span>
          </div>
        </div>
      </div>
      <div class="d27-att-actions">
        <span class="d27-att-owner">${dash27Avatar(who, 24)}<span>${escapeHtml(dash27PersonName(who) || "—")}</span></span>
        <button type="button" class="d27-btn-outline" data-d27-open="${escapeHtml(task.id)}" aria-label="${escapeHtml(task.name)} — aç" title="Aç"><span class="d27-eye" hidden>${lvIcon("eye")}</span><span class="action-label">Aç</span></button>
        <button type="button" class="d27-btn-ghost" data-d27-date="${escapeHtml(task.id)}" aria-label="${escapeHtml(task.name)} — tarixi dəyiş" title="Tarix dəyiş">${dash27Icon("calendarClock")}<span class="action-label">Tarix dəyiş</span></button>
      </div></li>`;
  }).join("")}</ul>${toggle}` : `<div class="d27-empty">${dash27Icon("check")}Hər şey qaydasındadır — gecikən və ya bloklanmış task yoxdur.</div>`;
  return dash27Panel({ cls: "d27-col-8 d27-fill", title: "Diqqət tələb edir", subtitle: "Gecikən və bloklanmış tasklar — ən kritik yuxarıda", icon: "alert", action, body });
}

function dash27NextMarkup(steps) {
  const dot = (tone) => tone === "overdue" ? "destructive" : tone === "neutral" ? "primary" : "warning";
  const body = steps.length ? `<ol class="d27-steps">${steps.map((st, i) => `<li>
    <button type="button" class="d27-step" ${st.taskId ? `data-d27-open="${escapeHtml(st.taskId)}"` : `data-d27-view="${st.view}"`}>
      <span class="d27-step-num">${i + 1}</span>
      <span class="d27-step-body"><span class="t">${escapeHtml(st.text)}</span>
        <span class="d"><i class="${dot(st.tone)}"></i>${escapeHtml(st.detail)}</span></span>
      ${dash27Icon("chevron", "d27-step-chev")}
    </button></li>`).join("")}</ol>` : `<div class="d27-empty">${dash27Icon("check")}Hazırda təcili addım yoxdur.</div>`;
  return dash27Panel({ cls: "d27-col-4 d27-fill", title: "Növbəti addımlar", subtitle: "Dataya əsasən tövsiyələr", icon: "lightbulb", body });
}

function dash27TrendMarkup(trend) {
  const planned = trend.reduce((a, b) => a + b.planned, 0);
  const done = trend.reduce((a, b) => a + b.done, 0);
  const action = `<div class="d27-trend-tools">
    <div class="d27-legend" aria-hidden="true"><span><i class="line"></i>Tamamlanan</span><span><i class="dash"></i>Plan</span></div>
    <div class="d27-toggle sm" role="group" aria-label="Trend dövrü">${Object.keys(DASH27_TREND_LABEL).map((k) =>
      `<button type="button" data-d27-trend="${k}" aria-pressed="${dash27State.trend === k}">${DASH27_TREND_LABEL[k]}</button>`).join("")}</div>
  </div>`;
  const body = `<div class="d27-big"><strong>${done}</strong><span>/ ${planned} plan · ${planned ? Math.round((done / planned) * 100) : 0}% icra</span></div>
    <div class="d27-chart">${dash27TrendSvg(trend)}</div>`;
  return dash27Panel({ cls: "d27-col-8", title: "Tamamlanma trendi", subtitle: `Planlaşdırılan vs. tamamlanan · ${DASH27_TREND_LABEL[dash27State.trend]}`,
    icon: "trendingUp", action, summary: `Bu dövrdə ${planned} task planlaşdırılıb, ${done} tamamlanıb.`, body });
}

function dash27UpcomingMarkup(tasks) {
  const today = isoDate(new Date());
  const items = tasks.filter((t) => t.status !== "Bitib" && dash27Day(t.end) >= today)
    .sort((a, b) => dash27Day(a.end).localeCompare(dash27Day(b.end))).slice(0, 6);
  const body = items.length ? `<ol class="d27-timeline"><span class="rail" aria-hidden="true"></span>${items.map((t) => {
    const left = dash27Between(today, dash27Day(t.end));
    const blocked = isTaskBlocked(t);
    return `<li><button type="button" data-d27-open="${escapeHtml(t.id)}">
      <span class="node"><i class="${blocked ? "warning" : "primary"}"></i></span>
      <span class="txt"><span class="t">${escapeHtml(t.name)}</span>
        <span class="m">${escapeHtml(dash27ShortDate(t.end))} · ${escapeHtml(getProject(t))}${blocked ? " · bloklanıb" : ""}</span></span>
      <span class="d27-days ${left <= 2 ? "soon" : ""}">${left === 0 ? "bu gün" : `${left} gün`}</span>
    </button></li>`;
  }).join("")}</ol>` : `<div class="d27-empty">${dash27Icon("check")}Yaxın günlərdə son tarixi olan açıq task yoxdur.</div>`;
  return dash27Panel({ cls: "d27-col-4 d27-row-2 d27-fill", title: "Yaxın deadline-lar", subtitle: "Növbəti 6 açıq task", icon: "calendarClock", body });
}

function dash27StatusMarkup(tasks, stats) {
  const blockedIds = new Set(stats.blocked.map((t) => t.id));
  const working = statuses.filter((s) => s !== "Plan" && s !== "Bitib");
  const shades = ["primary", "primary-45", "primary-25"];
  const segments = [
    { key: "Bitib", value: tasks.filter((t) => t.status === "Bitib").length, cls: "success" },
    ...working.map((s, i) => ({ key: s, value: tasks.filter((t) => t.status === s && !blockedIds.has(t.id)).length, cls: shades[Math.min(i, 2)] })),
    { key: "Bloklanıb", value: blockedIds.size, cls: "warning" },
    { key: "Planlaşdırılıb", value: tasks.filter((t) => t.status === "Plan" && !blockedIds.has(t.id)).length, cls: "muted" }
  ];
  const total = segments.reduce((a, g) => a + g.value, 0) || 1;
  const pct = (v) => Math.round((v / total) * 100);
  const body = `<div class="d27-stack" aria-hidden="true">${segments.filter((g) => g.value).map((g) =>
      `<div class="${g.cls}" style="width:${(g.value / total) * 100}%" title="${escapeHtml(g.key)}: ${g.value}"></div>`).join("")}</div>
    <ul class="d27-stack-legend">${segments.map((g) => `<li>
      <div class="k"><i class="${g.cls}"></i><span>${escapeHtml(g.key)}</span></div>
      <div class="v">${g.value} <span>· ${pct(g.value)}%</span></div></li>`).join("")}</ul>`;
  return dash27Panel({ cls: "d27-col-8", title: "Status bölgüsü", subtitle: `${tasks.length} task · ${DASH27_PERIOD_LABEL[dash27State.period]}`,
    summary: segments.map((g) => `${g.key}: ${g.value} (${pct(g.value)}%)`).join(", "), body });
}

function dash27HealthMarkup(rows) {
  const cols = [["name", "Layihə", "w34"], ["progress", "İcra", "w22"], ["variance", "Cədvəl fərqi", ""], ["risks", "Risk", ""], ["ipma", "IPMA balı", ""]];
  const head = cols.map(([key, label, w]) => {
    const active = dash27State.sortKey === key;
    const dir = dash27State.sortDir;
    return `<th scope="col" class="${w}" aria-sort="${active ? (dir === "asc" ? "ascending" : "descending") : "none"}">
      <button type="button" data-d27-sort="${key}" class="${active ? "active" : ""}">${label}${active ? dash27Icon(dir === "asc" ? "arrowUp" : "arrowDown", "sort-on") : dash27Icon("arrowUpDown", "sort-off")}</button></th>`;
  }).join("");
  const chips = `<div class="d27-sort-chips" role="group" aria-label="Portfeli sırala">${[["name", "Layihə"], ["progress", "İcra"], ["variance", "Cədvəl fərqi"], ["risks", "Risk"], ["ipma", "IPMA"]]
    .map(([key, label]) => `<button type="button" data-d27-sort="${key}" aria-pressed="${dash27State.sortKey === key}">${label}</button>`).join("")}</div>`;
  const body = rows.length ? `${chips}<div class="d27-table-wrap"><table class="d27-table"><thead><tr>${head}</tr></thead><tbody>
    ${dash27SortedHealth(rows).map((p) => {
      const risk = dash27AtRisk(p);
      const v = p.variance;
      return `<tr>
        <td><div class="name"><i class="${risk ? "warning" : "primary"}"></i><span>${escapeHtml(p.name)}</span>${risk ? `<span class="d27-badge-risk">Risk altında</span>` : ""}</div></td>
        <td><div class="prog"><div class="bar"><div style="width:${Math.min(100, p.progress)}%"></div></div><span>${p.progress}%</span></div></td>
        <td data-label="Cədvəl fərqi"><span class="num ${v <= -7 ? "warning" : v > 0 ? "primary" : ""}">${v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0"} gün</span></td>
        <td data-label="Risk"><span class="num ${p.risks >= 4 ? "warning" : ""}">${p.risks}</span></td>
        <td data-label="IPMA balı"><strong>${p.ipma}</strong><span class="of"> / 100</span></td></tr>`;
    }).join("")}</tbody></table></div>` : `<div class="d27-empty">${dash27Icon("check")}Task-ı olan layihə yoxdur.</div>`;
  return dash27Panel({ cls: "d27-col-8", title: "Portfel sağlamlığı", subtitle: "Başlığa klikləyərək sırala", icon: "flag", body });
}

function dash27ActivityMarkup(events) {
  const icons = { done: ["check", "success"], update: ["trendingUp", "primary"] };
  const body = events.length ? `<ul class="d27-feed">${events.map((a) => {
    const [ic, cls] = icons[a.kind];
    return `<li><span class="d27-feed-icon ${cls}">${dash27Icon(ic)}</span><div>
      <p><strong>${escapeHtml(dash27PersonName(a.who) || "Sistem")}</strong> <span>${escapeHtml(a.text)}</span></p>
      <time>${escapeHtml(dash27Relative(a.at))}</time></div></li>`;
  }).join("")}</ul>` : `<div class="d27-empty">${dash27Icon("check")}Hələ fəaliyyət yoxdur.</div>`;
  return dash27Panel({ cls: "d27-col-4 d27-row-2 d27-fill", title: "Son fəaliyyət", subtitle: "Komandada nə dəyişdi", body });
}

function dash27LoadMarkup(load, overdueCount) {
  const over = load.filter(dash27Overloaded).length;
  const capPos = (100 / DASH27_LOAD_SCALE) * 100;
  const action = over ? `<span class="d27-chip warning">${over} nəfər həddən artıq</span>` : "";
  const body = load.length ? `<ul class="d27-load">${load.map((l) => {
    const pct = dash27LoadPct(l);
    const isOver = dash27Overloaded(l);
    const fill = (Math.min(pct, 100) / DASH27_LOAD_SCALE) * 100;
    const fillOver = isOver ? ((Math.min(pct, DASH27_LOAD_SCALE) - 100) / DASH27_LOAD_SCALE) * 100 : 0;
    return `<li>${dash27Avatar(l.who, 30)}<div class="body">
      <div class="top"><span class="n">${escapeHtml(dash27PersonName(l.who))}</span>
        <span class="v ${isOver ? "over" : ""}">${l.planned} / ${l.capacity} s · ${pct}%</span></div>
      <div class="track" aria-hidden="true"><div class="fill" style="width:${fill}%"></div>
        ${isOver ? `<div class="fill-over" style="left:${capPos}%;width:${fillOver}%"></div>` : ""}
        <span class="cap" style="left:${capPos}%"></span></div>
    </div></li>`;
  }).join("")}</ul>` : `<div class="d27-empty">${dash27Icon("check")}Bu həftəyə planlaşdırılmış açıq task yoxdur${overdueCount ? ` — ${overdueCount} task-ın son tarixi artıq keçib (yuxarıda „Diqqət tələb edir“)` : ""}.</div>`;
  return dash27Panel({ cls: "d27-col-8", title: "Komanda yüklənməsi", subtitle: "Bu həftə plan saatı vs. tutum", action,
    summary: load.map((l) => `${dash27PersonName(l.who)}: ${l.planned} / ${l.capacity} saat (${dash27LoadPct(l)}%)`).join(", "), body });
}

function dash27CommandItems(tasks, attention, query) {
  const q = String(query || "").trim().toLocaleLowerCase("az");
  const match = (t) => !q || [t.name, t.project, dash27PersonName(t.projectResource || t.owner)]
    .some((v) => String(v || "").toLocaleLowerCase("az").includes(q));
  const attIds = new Set(attention.map((a) => a.task.id));
  const att = attention.map((a) => a.task).filter(match);
  const rest = tasks.filter((t) => !attIds.has(t.id) && match(t)).slice(0, 40);
  const item = (t, icon) => `<button type="button" class="d27-cmd-item" data-d27-open="${escapeHtml(t.id)}" role="option">${dash27Icon(icon)}<span>${escapeHtml(t.name)}</span></button>`;
  if (!att.length && !rest.length) return `<p class="d27-cmd-empty">Heç nə tapılmadı.</p>`;
  return `${att.length ? `<div class="d27-cmd-group"><p>Diqqət tələb edir</p>${att.map((t) => item(t, "alert")).join("")}</div>` : ""}
    ${rest.length ? `<div class="d27-cmd-group"><p>Bütün tasklar</p>${rest.map((t) => item(t, "circle")).join("")}</div>` : ""}`;
}

function dash27Markup(tasks) {
  const stats = dash27Stats(tasks);
  const attention = dash27Attention(tasks);
  const load = dash27WeeklyLoad(tasks);
  const health = dash27Health(tasks);
  const steps = dash27NextSteps(tasks, attention, load, health, stats);
  return {
    head: dash27HeaderMarkup(stats),
    body: `${dash27KpiMarkup(stats)}
      <div class="d27-bento">
        ${dash27AttentionMarkup(attention, stats)}
        ${dash27NextMarkup(steps)}
        ${dash27TrendMarkup(dash27Trend(tasks))}
        ${dash27UpcomingMarkup(tasks)}
        ${dash27StatusMarkup(tasks, stats)}
        ${dash27HealthMarkup(health)}
        ${dash27ActivityMarkup(dash27Activity(tasks))}
        ${dash27LoadMarkup(load, stats.overdue.length)}
      </div>`
  };
}
