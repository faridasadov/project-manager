// Project Manager — "Komanda mərkəzi" dashboard (Lovable 2027 dizaynından köçürülüb)
// Classic script (no ES module). Loaded before script.js, shares global scope.
// Saf hesablama + markup: real task datasından (start/end/completedAt/status)
// dövr müqayisəsi, sparkline və trend qurur. DOM-a yazan wrapper script.js-dədir
// (renderDashboard). Deps (runtime): appState, statuses, currentUser, isoDate,
// parseDate, daysUntil, shortDate, escapeHtml, getProject, isTaskBlocked,
// dependencyBlockedMessage, plannedHoursForTask, actualHoursForTask, workloadRows,
// portfolioMetrics, visibleProjects, visibleRegisters, projectGovernanceAudit,
// resourceLabel, userDisplayLabel, dashIcon.

const dash27State = { period: 7, sortKey: "variance", sortDir: "asc" };

const DASH27_MS_DAY = 86400000;
const DASH27_SPARK_POINTS = 8;
const DASH27_LIST_LIMIT = 6;
const DASH27_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avqust", "sentyabr", "oktyabr", "noyabr", "dekabr"];
const DASH27_WEEKDAYS = ["bazar", "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə"];

// ── Tarix köməkçiləri ────────────────────────────────────────────────────────
function dash27Day(value) {
  return String(value || "").slice(0, 10);
}

function dash27ShiftDay(iso, days) {
  return isoDate(new Date(Date.parse(iso + "T00:00:00Z") + days * DASH27_MS_DAY));
}

function dash27DoneAt(task) {
  if (task.status !== "Bitib") return "";
  return dash27Day(task.completedAt || task.end);
}

// Verilən gündə task açıq idimi (başlayıb, bitməyib)?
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

function dash27SampleDays(today, period, points = DASH27_SPARK_POINTS) {
  return Array.from({ length: points }, (_, i) =>
    dash27ShiftDay(today, -Math.round(period * (1 - i / (points - 1)))));
}

// ── Hesablama ────────────────────────────────────────────────────────────────
function dash27Metrics(tasks, period) {
  const today = isoDate(new Date());
  const from = dash27ShiftDay(today, -period);
  const samples = dash27SampleDays(today, period);
  const countAt = (fn) => samples.map((day) => tasks.filter((t) => fn(t, day)).length);
  const doneBy = (t, day) => Boolean(dash27DoneAt(t)) && dash27DoneAt(t) <= day;
  const existsBy = (t, day) => !dash27Day(t.start) || dash27Day(t.start) <= day;

  const done = tasks.filter((t) => t.status === "Bitib");
  const open = tasks.filter((t) => t.status !== "Bitib");
  const overdue = open.filter((t) => daysUntil(t.end) < 0);
  const blocked = open.filter(isTaskBlocked);
  const doneInPeriod = done.filter((t) => dash27DoneAt(t) > from).length;
  const doneInPrev = done.filter((t) => {
    const d = dash27DoneAt(t);
    return d > dash27ShiftDay(from, -period) && d <= from;
  }).length;

  return {
    today, from, period,
    total: tasks.length,
    open: open.length,
    done: done.length,
    doneRatio: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
    overdue, blocked, doneInPeriod, doneInPrev,
    planned: Math.round(tasks.reduce((s, t) => s + plannedHoursForTask(t), 0)),
    actual: Math.round(tasks.reduce((s, t) => s + actualHoursForTask(t), 0)),
    ipma: portfolioMetrics(tasks).governanceScore,
    spark: {
      total: countAt(existsBy),
      open: countAt(dash27OpenAt),
      done: countAt(doneBy),
      overdue: countAt(dash27OverdueAt)
    }
  };
}

function dash27Trend(tasks, period) {
  const today = isoDate(new Date());
  const step = period > 31 ? 7 : 1;
  const days = [];
  for (let offset = period; offset >= 0; offset -= step) days.push(dash27ShiftDay(today, -offset));
  if (days[days.length - 1] !== today) days.push(today);
  return days.map((day) => ({
    day,
    done: tasks.filter((t) => dash27DoneAt(t) && dash27DoneAt(t) <= day).length,
    plan: tasks.filter((t) => dash27Day(t.end) && dash27Day(t.end) <= day).length
  }));
}

function dash27Attention(tasks) {
  const open = tasks.filter((t) => t.status !== "Bitib");
  const blockedIds = new Set(open.filter(isTaskBlocked).map((t) => t.id));
  const overdue = open
    .filter((t) => daysUntil(t.end) < 0 && !blockedIds.has(t.id))
    .map((t) => ({ task: t, kind: "overdue", late: -daysUntil(t.end) }))
    .sort((a, b) => b.late - a.late);
  const blocked = open
    .filter((t) => blockedIds.has(t.id))
    .map((t) => ({ task: t, kind: "blocked", late: Math.max(0, -daysUntil(t.end)) }));
  return [...overdue, ...blocked];
}

// Plan saatına görə çəkili icra vs. zamana görə gözlənilən icra → gün fərqi.
function dash27ProjectHealth(tasks) {
  const today = isoDate(new Date());
  return visibleProjects().map((project) => {
    const own = tasks.filter((t) => t.project === project.name);
    const weight = own.reduce((s, t) => s + (plannedHoursForTask(t) || 1), 0) || 1;
    const progress = Math.round(own.reduce((s, t) =>
      s + (t.status === "Bitib" ? 100 : Number(t.progress) || 0) * (plannedHoursForTask(t) || 1), 0) / weight);
    const starts = own.map((t) => dash27Day(t.start)).filter(Boolean).sort();
    const ends = own.map((t) => dash27Day(t.end)).filter(Boolean).sort();
    const start = starts[0] || dash27Day(project.start);
    const end = ends[ends.length - 1] || dash27Day(project.end);
    const span = start && end ? Math.max(1, (Date.parse(end) - Date.parse(start)) / DASH27_MS_DAY) : 0;
    const elapsed = span ? Math.min(span, Math.max(0, (Date.parse(today) - Date.parse(start)) / DASH27_MS_DAY)) : 0;
    const expected = span ? Math.round((elapsed / span) * 100) : 0;
    const variance = span ? Math.round(((progress - expected) / 100) * span) : 0;
    const risks = visibleRegisters(project.name).filter((r) => r.type === "risk" && r.status !== "Resolved").length;
    const ipma = projectGovernanceAudit(project).score;
    return { name: project.name, progress, variance, risks, ipma, tasks: own.length };
  }).filter((row) => row.tasks > 0);
}

function dash27SortHealth(rows) {
  const { sortKey, sortDir } = dash27State;
  const m = sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sortKey === "name"
    ? a.name.localeCompare(b.name, "az") * m
    : (a[sortKey] - b[sortKey]) * m);
}

const dash27AtRisk = (row) => row.variance <= -7 || row.risks >= 4 || row.ipma < 65;

function dash27Activity(tasks, limit = 6) {
  const events = [];
  tasks.forEach((t) => {
    (t.comments || []).forEach((c) => events.push({
      at: c.createdAt, who: c.author, icon: "comment",
      text: `“${t.name}” üzrə şərh yazdı`, taskId: t.id
    }));
    if (t.status === "Bitib" && t.completedAt) events.push({
      at: t.completedAt, who: t.completedBy, icon: "check", text: `“${t.name}” taskını tamamladı`, taskId: t.id
    });
    (t.stageHistory || []).forEach((h) => events.push({
      at: h.at, who: h.by, icon: "stage", text: `“${t.name}” → ${h.stage} mərhələsi`, taskId: t.id
    }));
  });
  return events
    .filter((e) => e.at && !Number.isNaN(Date.parse(e.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, limit);
}

function dash27NextSteps(tasks, attention, health) {
  const out = [];
  const late = attention.find((i) => i.kind === "overdue");
  if (late) out.push({ tone: "danger", text: `“${late.task.name}” üçün yeni tarix razılaşdır`,
    detail: `${late.late} gün gecikir · icra ${Number(late.task.progress) || 0}%`, taskId: late.task.id });
  const blocked = attention.find((i) => i.kind === "blocked");
  if (blocked) out.push({ tone: "warn", text: "Asılılığı həll et", detail: dependencyBlockedMessage(blocked.task), taskId: blocked.task.id });
  const behind = workloadRows().find((r) => r.status === "behind");
  if (behind) out.push({ tone: "warn", text: `${resourceLabel(behind.owner)} qrafikdən geri qalır`,
    detail: `Sərf ${behind.spend}% · icra ${behind.done}%`, view: "teams" });
  const worst = [...health].sort((a, b) => a.variance - b.variance)[0];
  if (worst && dash27AtRisk(worst)) out.push({ tone: "warn", text: `${worst.name} üçün risk icmalı keçir`,
    detail: `${Math.abs(worst.variance)} gün geridə · ${worst.risks} açıq risk`, view: "projects" });
  const planned = tasks.reduce((s, t) => s + plannedHoursForTask(t), 0);
  const actual = tasks.reduce((s, t) => s + actualHoursForTask(t), 0);
  if (planned && actual > planned * 1.05) out.push({ tone: "neutral", text: "Fakt saatlar planı keçir — qiymətləndirməni yenilə",
    detail: `Fakt plandan ${Math.round((actual / planned - 1) * 100)}% çox`, view: "reports" });
  return out.slice(0, 5);
}

// ── Format ───────────────────────────────────────────────────────────────────
function dash27Greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Sabahınız xeyir" : h < 18 ? "Günortanız xeyir" : "Axşamınız xeyir";
}

function dash27LongDate() {
  const d = new Date();
  return `${d.getDate()} ${DASH27_MONTHS[d.getMonth()]} ${d.getFullYear()}, ${DASH27_WEEKDAYS[d.getDay()]}`;
}

function dash27Relative(iso) {
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return "indicə";
  if (mins < 60) return `${mins} dəq əvvəl`;
  if (mins < 1440) return `${Math.floor(mins / 60)} saat əvvəl`;
  const days = Math.floor(mins / 1440);
  return days === 1 ? "dünən" : `${days} gün əvvəl`;
}

function dash27Initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

function dash27Summary(m) {
  const parts = [
    m.overdue.length ? `${m.overdue.length} task gecikir` : "gecikən task yoxdur",
    m.blocked.length ? `${m.blocked.length} bloklanıb` : "bloklanmış task yoxdur",
    `bu dövrdə ${m.doneInPeriod} task bitib` + (m.doneInPrev !== m.doneInPeriod
      ? ` (əvvəlki dövr: ${m.doneInPrev})` : "")
  ];
  const s = parts.join(", ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ── SVG ──────────────────────────────────────────────────────────────────────
function dash27Spark(values, tone = "teal") {
  if (!values?.length) return "";
  const w = 84, h = 28, pad = 2;
  const max = Math.max(...values), min = Math.min(...values);
  const range = max - min || 1;
  const pts = values.map((v, i) => [
    pad + (i / (values.length - 1)) * (w - pad * 2),
    h - pad - ((v - min) / range) * (h - pad * 2)
  ]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${(w - pad).toFixed(1)},${h} L${pad},${h} Z`;
  return `<svg class="d27-spark tone-${tone}" viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="none">
    <path class="d27-spark-area" d="${area}"/><path class="d27-spark-line" d="${line}"/></svg>`;
}

function dash27TrendSvg(points) {
  const w = 1000, h = 230, padX = 30, padY = 18;
  const max = Math.max(1, ...points.map((p) => Math.max(p.done, p.plan)));
  const x = (i) => padX + (i / Math.max(1, points.length - 1)) * (w - padX * 2);
  const y = (v) => h - padY - (v / max) * (h - padY * 2);
  const path = (key) => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const doneLine = path("done");
  const area = `${doneLine} L${x(points.length - 1).toFixed(1)},${h - padY} L${padX},${h - padY} Z`;
  const grid = [0, 0.5, 1].map((f) => {
    const v = Math.round(max * f);
    return `<line class="d27-grid" x1="${padX}" x2="${w - padX}" y1="${y(v)}" y2="${y(v)}"/>
      <text class="d27-axis" x="${padX - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }).join("");
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));
  const labels = points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1)
    ? `<text class="d27-axis" x="${x(i)}" y="${h - 2}" text-anchor="middle">${escapeHtml(shortDate(p.day))}</text>` : "").join("");
  return `<svg class="d27-trend" viewBox="0 0 ${w} ${h}" role="img"
      aria-label="Tamamlanma trendi: ${points[points.length - 1].done} task bitib, plana görə ${points[points.length - 1].plan} bitməli idi">
    ${grid}<path class="d27-trend-area" d="${area}"/><path class="d27-trend-plan" d="${path("plan")}"/>
    <path class="d27-trend-done" d="${doneLine}"/>${labels}</svg>`;
}

// ── Markup ───────────────────────────────────────────────────────────────────
function dash27HeaderMarkup(m) {
  const name = currentUser?.profile?.fullName || currentUser?.fullName || currentUser?.username || "";
  const periods = [[7, "7 gün"], [30, "30 gün"], [90, "Rüb"]];
  return `
    <div class="d27-head">
      <div>
        <p class="d27-date">${escapeHtml(dash27LongDate())}</p>
        <h1 class="d27-hello">${dash27Greeting()}${name ? `, ${escapeHtml(name.split(" ")[0])}` : ""}</h1>
        <p class="d27-summary"><span class="d27-chip">${m.period === 90 ? "Bu rüb" : `Son ${m.period} gün`}</span> ${escapeHtml(dash27Summary(m))}</p>
      </div>
      <div class="d27-head-tools">
        <div class="d27-seg" role="group" aria-label="Dövr">
          ${periods.map(([p, label]) => `<button type="button" data-dash-period="${p}" aria-pressed="${m.period === p}">${label}</button>`).join("")}
        </div>
      </div>
    </div>`;
}

function dash27KpiMarkup(m) {
  const delta = (cur, prev, goodWhenUp) => {
    const d = cur - prev;
    if (!d) return `<span class="d27-delta flat">dəyişməyib</span>`;
    const good = goodWhenUp ? d > 0 : d < 0;
    return `<span class="d27-delta ${good ? "good" : "bad"}">${d > 0 ? "↑" : "↓"} ${Math.abs(d)}</span>`;
  };
  const s = m.spark;
  const first = (arr) => arr[0];
  const cards = [
    { label: "Cəmi task", value: m.total, extra: delta(m.total, first(s.total), true), spark: dash27Spark(s.total) },
    { label: "Aktiv", value: m.open, extra: delta(m.open, first(s.open), false), spark: dash27Spark(s.open) },
    { label: "Tamamlandı", value: m.done, unit: `${m.doneRatio}%`, extra: delta(m.done, first(s.done), true), spark: dash27Spark(s.done, "green") },
    { label: "Gecikmiş", value: m.overdue.length, tone: m.overdue.length ? "danger" : "", extra: delta(m.overdue.length, first(s.overdue), false), spark: dash27Spark(s.overdue, m.overdue.length ? "red" : "teal") },
    { label: "Bloklanmış", value: m.blocked.length, tone: m.blocked.length ? "warn" : "", extra: `<span class="d27-delta flat">asılılıq gözləyir</span>` },
    { label: "Plan / Fakt saat", value: m.planned, unit: `/ ${m.actual}`, extra: `<span class="d27-delta ${m.actual > m.planned ? "bad" : "flat"}">${m.planned ? Math.round((m.actual / m.planned) * 100) : 0}% sərf</span>` },
    { label: "IPMA balı", value: m.ipma, unit: "/ 100", extra: `<span class="d27-delta flat">idarəetmə keyfiyyəti</span>` }
  ];
  return `<div class="d27-kpis">${cards.map((c) => `
    <article class="d27-kpi ${c.tone ? `tone-${c.tone}` : ""}">
      <span class="d27-kpi-label">${c.label}</span>
      <div class="d27-kpi-main"><strong class="kpi-num">${c.value}</strong>${c.unit ? `<small>${c.unit}</small>` : ""}</div>
      <div class="d27-kpi-foot">${c.extra}${c.spark || ""}</div>
    </article>`).join("")}</div>`;
}

function dash27AttentionMarkup(items) {
  const rows = items.slice(0, 8).map(({ task, kind, late }) => `
    <li class="d27-att-row ${kind}">
      <span class="d27-att-icon" aria-hidden="true">${dashIcon(kind === "blocked" ? "block" : "clock")}</span>
      <div class="d27-att-body">
        <strong>${escapeHtml(task.name)}</strong>
        <small><span class="d27-tag ${kind}">${kind === "blocked" ? "Bloklanıb" : `${late} gün gecikir`}</span>
          ${escapeHtml(getProject(task))} · Son tarix ${escapeHtml(shortDate(task.end))}</small>
        ${kind === "blocked" ? `<small class="d27-reason">${escapeHtml(dependencyBlockedMessage(task))}</small>` : ""}
      </div>
      <span class="d27-owner" title="${escapeHtml(resourceLabel(task.projectResource || task.owner))}">${escapeHtml(dash27Initials(resourceLabel(task.projectResource || task.owner)))}</span>
      <button type="button" class="d27-btn" data-open-task="${escapeHtml(task.id)}">Aç</button>
    </li>`).join("");
  const overdue = items.filter((i) => i.kind === "overdue").length;
  const blocked = items.length - overdue;
  return `
    <article class="d27-card d27-attention">
      <header class="d27-card-head">
        <div><h2>Diqqət tələb edir</h2><p>Gecikmiş və bloklanmış işlər — səbəbi ilə</p></div>
        <div class="d27-badges">${overdue ? `<span class="d27-tag overdue">${overdue} gecikir</span>` : ""}${blocked ? `<span class="d27-tag blocked">${blocked} bloklanıb</span>` : ""}</div>
      </header>
      ${rows ? `<ul class="d27-list">${rows}</ul>` : `<p class="d27-empty">Hər şey qaydasındadır — gecikən və ya bloklanmış task yoxdur.</p>`}
    </article>`;
}

function dash27NextMarkup(steps) {
  return `
    <article class="d27-card d27-next">
      <header class="d27-card-head"><div><h2>Növbəti addımlar</h2><p>Datadan çıxan tövsiyələr</p></div></header>
      ${steps.length ? `<ul class="d27-list">${steps.map((s) => `
        <li><button type="button" class="d27-step tone-${s.tone}" ${s.taskId ? `data-open-task="${escapeHtml(s.taskId)}"` : `data-dash-view="${s.view}"`}>
          <span><strong>${escapeHtml(s.text)}</strong><small>${escapeHtml(s.detail)}</small></span><span aria-hidden="true">›</span>
        </button></li>`).join("")}</ul>` : `<p class="d27-empty">Hazırda təcili addım yoxdur.</p>`}
    </article>`;
}

function dash27TrendMarkup(points, m) {
  const last = points[points.length - 1];
  return `
    <article class="d27-card d27-trend-card">
      <header class="d27-card-head">
        <div><h2>Tamamlanma trendi</h2><p>Bitən task-lar vs. plana görə bitməli olanlar (kumulyativ)</p></div>
        <div class="d27-legend"><span class="d27-leg done">Fakt</span><span class="d27-leg plan">Plan</span></div>
      </header>
      <p class="d27-big"><strong>${last.done}</strong> <small>/ ${last.plan} plan · bu dövrdə +${m.doneInPeriod}</small></p>
      ${dash27TrendSvg(points)}
    </article>`;
}

function dash27StatusMarkup(tasks) {
  const total = tasks.length || 1;
  const rows = statuses.map((status) => ({ status, count: tasks.filter((t) => t.status === status).length }))
    .filter((r) => r.count);
  const cls = (s) => s === "Bitib" ? "done" : s === "Plan" ? "plan" : "work";
  return `
    <article class="d27-card d27-status">
      <header class="d27-card-head"><div><h2>Status bölgüsü</h2><p>${tasks.length} task</p></div></header>
      <div class="d27-stack" role="img" aria-label="${rows.map((r) => `${r.status}: ${r.count}`).join(", ")}">
        ${rows.map((r, i) => `<span class="${cls(r.status)} shade-${i % 3}" style="flex:${r.count}" title="${escapeHtml(r.status)}: ${r.count}"></span>`).join("")}
      </div>
      <ul class="d27-stack-legend">${rows.map((r, i) => `
        <li><i class="${cls(r.status)} shade-${i % 3}"></i>${escapeHtml(r.status)}<strong>${r.count}</strong><small>${Math.round((r.count / total) * 100)}%</small></li>`).join("")}</ul>
    </article>`;
}

function dash27UpcomingMarkup(tasks) {
  const items = tasks.filter((t) => t.status !== "Bitib" && daysUntil(t.end) >= 0)
    .sort((a, b) => parseDate(a.end) - parseDate(b.end)).slice(0, DASH27_LIST_LIMIT);
  return `
    <article class="d27-card d27-upcoming">
      <header class="d27-card-head"><div><h2>Yaxın deadline-lar</h2><p>Növbəti ${DASH27_LIST_LIMIT} açıq task</p></div></header>
      ${items.length ? `<ol class="d27-timeline">${items.map((t) => {
        const d = daysUntil(t.end);
        return `<li><button type="button" data-open-task="${escapeHtml(t.id)}">
          <span class="d27-dot ${isTaskBlocked(t) ? "warn" : ""}"></span>
          <span><strong>${escapeHtml(t.name)}</strong><small>${escapeHtml(shortDate(t.end))} · ${escapeHtml(getProject(t))}</small></span>
          <span class="d27-days ${d <= 2 ? "soon" : ""}">${d === 0 ? "bu gün" : `${d} gün`}</span></button></li>`;
      }).join("")}</ol>` : `<p class="d27-empty">Yaxın deadline yoxdur.</p>`}
    </article>`;
}

function dash27HealthMarkup(rows) {
  const sorted = dash27SortHealth(rows);
  const th = (key, label) => {
    const active = dash27State.sortKey === key;
    const arrow = active ? (dash27State.sortDir === "asc" ? "↑" : "↓") : "↕";
    return `<th scope="col"><button type="button" data-dash-sort="${key}" aria-sort="${active ? (dash27State.sortDir === "asc" ? "ascending" : "descending") : "none"}">${label} <span aria-hidden="true">${arrow}</span></button></th>`;
  };
  return `
    <article class="d27-card d27-health">
      <header class="d27-card-head"><div><h2>Portfel sağlamlığı</h2><p>Qrafik fərqi = faktiki icra vs. zamana görə gözlənilən</p></div></header>
      ${sorted.length ? `<div class="d27-table-wrap"><table class="d27-table">
        <thead><tr>${th("name", "Layihə")}${th("progress", "İcra")}${th("variance", "Qrafik fərqi")}${th("risks", "Risk")}${th("ipma", "IPMA")}</tr></thead>
        <tbody>${sorted.map((r) => `<tr>
          <th scope="row">${escapeHtml(r.name)}${dash27AtRisk(r) ? ` <span class="d27-tag blocked">Risk altında</span>` : ""}</th>
          <td><div class="d27-bar"><span style="width:${Math.min(100, r.progress)}%"></span></div><small>${r.progress}%</small></td>
          <td class="${r.variance < 0 ? "neg" : r.variance > 0 ? "pos" : ""}">${r.variance > 0 ? "+" : r.variance < 0 ? "−" : ""}${Math.abs(r.variance)} gün</td>
          <td class="${r.risks >= 4 ? "warn" : ""}">${r.risks}</td>
          <td><strong>${r.ipma}</strong><small>/100</small></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="d27-empty">Task-ı olan layihə yoxdur.</p>`}
    </article>`;
}

function dash27WorkloadMarkup() {
  const rows = workloadRows().slice(0, 8);
  const behind = rows.filter((r) => r.status === "behind").length;
  return `
    <article class="d27-card d27-workload">
      <header class="d27-card-head">
        <div><h2>Komanda yüklənməsi</h2><p>İcra % (zolaq) vs. sərf olunan vaxt % (xətt)</p></div>
        ${behind ? `<span class="d27-tag blocked">${behind} nəfər geri qalır</span>` : ""}
      </header>
      ${rows.length ? `<ul class="d27-load">${rows.map((r) => `
        <li class="${r.status}">
          <span class="d27-owner">${escapeHtml(dash27Initials(resourceLabel(r.owner)))}</span>
          <div><div class="d27-load-top"><strong>${escapeHtml(resourceLabel(r.owner))}</strong>
            <small>${r.count} task · ${r.actual}/${r.planned} s · icra ${r.done}%</small></div>
            <div class="d27-bar"><span style="width:${Math.min(100, r.done)}%"></span><i style="left:${Math.min(100, r.spend)}%" title="Sərf ${r.spend}%"></i></div>
          </div></li>`).join("")}</ul>` : `<p class="d27-empty">Aktiv task-ı olan icraçı yoxdur.</p>`}
    </article>`;
}

function dash27ActivityMarkup(events) {
  return `
    <article class="d27-card d27-activity">
      <header class="d27-card-head"><div><h2>Son fəaliyyət</h2><p>Şərhlər, tamamlanmalar, mərhələ keçidləri</p></div></header>
      ${events.length ? `<ul class="d27-feed">${events.map((e) => `
        <li><button type="button" data-open-task="${escapeHtml(e.taskId)}">
          <span class="d27-feed-icon ${e.icon}" aria-hidden="true">${dashIcon(e.icon === "check" ? "check" : "activity")}</span>
          <span><strong>${escapeHtml(userDisplayLabel(e.who) || e.who || "Sistem")}</strong> ${escapeHtml(e.text)}
          <small>${escapeHtml(dash27Relative(e.at))}</small></span></button></li>`).join("")}</ul>`
        : `<p class="d27-empty">Hələ fəaliyyət yoxdur.</p>`}
    </article>`;
}

function dash27Markup(tasks) {
  const m = dash27Metrics(tasks, dash27State.period);
  const attention = dash27Attention(tasks);
  const health = dash27ProjectHealth(tasks);
  return {
    head: dash27HeaderMarkup(m),
    body: `
      ${dash27KpiMarkup(m)}
      <div class="d27-bento">
        ${dash27AttentionMarkup(attention)}
        ${dash27NextMarkup(dash27NextSteps(tasks, attention, health))}
        ${dash27TrendMarkup(dash27Trend(tasks, dash27State.period), m)}
        ${dash27UpcomingMarkup(tasks)}
        ${dash27StatusMarkup(tasks)}
        ${dash27HealthMarkup(health)}
        ${dash27ActivityMarkup(dash27Activity(tasks))}
        ${dash27WorkloadMarkup()}
      </div>`
  };
}
