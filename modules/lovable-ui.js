// Project Manager — Lovable "Layihə Vizual" ui-bits.tsx-in vanilla qarşılığı:
// StatusBadge, PriorityBadge, Avatar, AvatarGroup, ProgressBar + lucide ikonları.
// Classic script (no ES module). Deps (runtime): escapeHtml, statusLabel,
// priorityLabel, projectHue (script.js).

const LV_ICONS = {
  moreHorizontal: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  arrowUpRight: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  rotate: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  paperclip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  atSign: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  send: '<path d="M14.54 21.69a.5.5 0 0 0 .94-.03l6.5-19a.5.5 0 0 0-.64-.64l-19 6.5a.5.5 0 0 0-.03.94l7.93 3.18a2 2 0 0 1 1.11 1.11z"/><path d="m21.85 2.15-10.94 10.94"/>',
  checkSmall: '<path d="M20 6 9 17l-5-5"/>',
  trash2: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
  listChecks: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>'
};

// Şərh mətnindəki @ad qeydlərini vurğulayır (Lovable CommentText).
function lvMentionText(text) {
  return escapeHtml(String(text || "")).replace(/(^|\s)(@[\p{L}\p{N}._-]+(?:\s[\p{Lu}][\p{L}]+)?)/gu, '$1<span class="lv-mention">$2</span>');
}

function lvIcon(name) {
  return `<svg class="lv-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LV_ICONS[name] || ""}</svg>`;
}

function lvStatusBadge(status) {
  const tone = status === "Bitib" ? "lv-success"
    : status === "Plan" ? "lv-muted"
      : status === "Davam edir" ? "lv-primary" : "lv-warning";
  return `<span class="lv-badge ${tone}"><i></i>${escapeHtml(statusLabel(status))}</span>`;
}

function lvPriorityBadge(priority) {
  const tone = priority === "Kritik" || priority === "Yüksək" ? "lv-destructive"
    : priority === "Aşağı" ? "lv-muted" : "lv-info";
  return `<span class="lv-badge lv-prio ${tone}">${escapeHtml(priorityLabel(priority))}</span>`;
}

function lvInitials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
}

function lvAvatar(name, size = 28, ring = false) {
  return `<span class="lv-avatar ${ring ? "ring" : ""}" style="width:${size}px;height:${size}px;background:hsl(${projectHue(name || "?")} 55% 45%)" title="${escapeHtml(name || "")}">${escapeHtml(lvInitials(name))}</span>`;
}

function lvAvatarGroup(names, max = 4, size = 26) {
  if (!names.length) return "";
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return `<div class="lv-avatar-group">${shown.map((n) => lvAvatar(n, size, true)).join("")}${rest > 0 ? `<span class="lv-avatar ring lv-more" style="width:${size}px;height:${size}px">+${rest}</span>` : ""}</div>`;
}

function lvProgressBar(value) {
  return `<div class="lv-progress"><div style="width:${Math.min(100, Math.max(0, Number(value) || 0))}%"></div></div>`;
}

// ── Lovable (recharts) qrafikləri — HTML/SVG ilə ─────────────────────────────
function lvNiceTicks(max, count = 4) {
  const raw = Math.max(1, max) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw;
  return Array.from({ length: count + 1 }, (_, i) => +(step * i).toFixed(2));
}

function lvChartFrame(ticks, plot, xLabels) {
  const top = ticks[ticks.length - 1];
  return `<div class="lv-chart">
    <div class="lv-chart-y">${ticks.slice().reverse().map((t) => `<span>${t}</span>`).join("")}</div>
    <div class="lv-chart-plot">
      ${ticks.map((t) => `<i class="lv-chart-grid" style="bottom:${(t / top) * 100}%"></i>`).join("")}
      ${plot}
    </div>
    <div class="lv-chart-x ${xLabels.some((l) => l.pos != null) ? "pinned" : ""}">${xLabels.map((l) => `<span title="${escapeHtml(l.title || l.text)}"${l.pos != null ? ` style="left:${l.pos}%"` : ""}>${escapeHtml(l.text)}</span>`).join("")}</div>
  </div>`;
}

// series: [{ name, color, values[] }] — kateqoriya başına qruplaşdırılmış sütunlar.
function lvBarChart(categories, series) {
  const ticks = lvNiceTicks(Math.max(1, ...series.flatMap((s) => s.values)));
  const top = ticks[ticks.length - 1];
  // recharts Tooltip: kateqoriya üzərində boz zolaq + kart (ad, rəngli "seriya : dəyər").
  const flip = (ci) => ci >= Math.ceil(categories.length / 2);
  const groups = categories.map((c, ci) => `<div class="lv-bar-group">${series.map((s) =>
    `<span class="lv-bar" style="height:${(s.values[ci] / top) * 100}%;background:${s.color}"></span>`).join("")}
    <div class="lv-tip ${flip(ci) ? "flip" : ""}" role="tooltip"><p>${escapeHtml(c.title || c.text)}</p>${series.map((s) =>
      `<span style="color:${s.color}">${escapeHtml(s.name)} : ${s.values[ci]}</span>`).join("")}</div></div>`).join("");
  return lvChartFrame(ticks, `<div class="lv-bar-groups">${groups}</div>`, categories)
    + `<div class="lv-chart-legend">${series.map((s) => `<span><i style="background:${s.color}"></i><b style="color:${s.color}">${escapeHtml(s.name)}</b></span>`).join("")}</div>`;
}

// values: null = data yoxdur (xətt həmin nöqtəni atlayır).
function lvLineChart(labels, values, max = 100) {
  const ticks = lvNiceTicks(max);
  const top = ticks[ticks.length - 1];
  const n = labels.length;
  const pts = values.map((v, i) => (v == null ? null : [(i / Math.max(1, n - 1)) * 100, 100 - (v / top) * 100])).filter(Boolean);
  let d = "";
  pts.forEach((p, i) => {
    if (!i) { d = `M${p[0]},${p[1]}`; return; }
    const p0 = pts[i - 2] || pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] || p;
    d += ` C${p1[0] + (p[0] - p0[0]) / 6},${p1[1] + (p[1] - p0[1]) / 6} ${p[0] - (p3[0] - p1[0]) / 6},${p[1] - (p3[1] - p1[1]) / 6} ${p[0]},${p[1]}`;
  });
  // Hover zonaları: hər ay üçün şaquli xətt + böyüyən nöqtə + tooltip kartı.
  const step = 100 / Math.max(1, n - 1);
  const hits = labels.map((label, i) => {
    const x = i * step;
    const v = values[i];
    return `<div class="lv-line-hit" style="left:${x - step / 2}%;width:${step}%">
      <i class="lv-line-cursor"></i>
      ${v == null ? "" : `<i class="lv-line-active" style="top:${100 - (v / top) * 100}%"></i>`}
      <div class="lv-tip ${i >= n / 2 ? "flip" : ""}" role="tooltip"><p>${escapeHtml(label)}</p>
        <span style="color:var(--d-primary)">${v == null ? "Bu ay son tarixli task yoxdur" : `Məhsuldarlıq : ${v}%`}</span></div>
    </div>`;
  }).join("");
  const svg = `<svg class="lv-line-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>
    ${pts.map((p) => `<i class="lv-line-dot" style="left:${p[0]}%;top:${p[1]}%"></i>`).join("")}${hits}`;
  // Ay adları nöqtələrin altına dəqiq düşsün (bərabər hüceyrə yox, i/(n-1) mövqeyi).
  return lvChartFrame(ticks, svg, labels.map((t, i) => ({ text: t, pos: i * step })));
}

// ── RU/EN: yeni (Lovable) UI mətnləri üçün lüğət qatı ─────────────────────
// Şablonlar AZ yazılıb; dil RU/EN olanda render-dən sonra mətn düyünləri,
// placeholder və title-lar burada tərcümə olunur. AZ-da heç nə dəyişmir.
const LV_I18N = {
  "Diqqət tələb edir": ["Требует внимания", "Needs attention"],
  "Gecikən və bloklanmış tasklar — ən kritik yuxarıda": ["Просроченные и заблокированные — самые критичные сверху", "Overdue and blocked tasks — most critical first"],
  "Növbəti addımlar": ["Следующие шаги", "Next steps"],
  "Dataya əsasən tövsiyələr": ["Рекомендации по данным", "Data-driven suggestions"],
  "Tamamlanma trendi": ["Тренд выполнения", "Completion trend"],
  "Tamamlanan": ["Выполнено", "Completed"],
  "Plan": ["План", "Plan"],
  "Həftəlik": ["Неделя", "Weekly"], "Aylıq": ["Месяц", "Monthly"], "İllik": ["Год", "Yearly"],
  "Yaxın deadline-lar": ["Ближайшие дедлайны", "Upcoming deadlines"],
  "Növbəti 6 açıq task": ["Следующие 6 открытых задач", "Next 6 open tasks"],
  "Status bölgüsü": ["Распределение по статусам", "Status breakdown"],
  "Portfel sağlamlığı": ["Здоровье портфеля", "Portfolio health"],
  "Başlığa klikləyərək sırala": ["Нажмите заголовок для сортировки", "Click a header to sort"],
  "Son fəaliyyət": ["Последняя активность", "Recent activity"],
  "Komandada nə dəyişdi": ["Что изменилось в команде", "What changed in the team"],
  "Komanda yüklənməsi": ["Загрузка команды", "Team load"],
  "Bu həftə plan saatı vs. tutum": ["Плановые часы недели vs. ёмкость", "This week planned hours vs. capacity"],
  "Cəmi task": ["Всего задач", "Total tasks"], "Aktiv": ["Активные", "Active"], "Tamamlandı": ["Выполнено", "Completed"],
  "Gecikmiş": ["Просрочено", "Overdue"], "Bloklanmış": ["Заблокировано", "Blocked"],
  "Plan / Fakt saat": ["План / Факт часы", "Plan / Actual hours"], "IPMA balı": ["Балл IPMA", "IPMA score"],
  "Layihə": ["Проект", "Project"], "İcra": ["Выполнение", "Progress"], "Cədvəl fərqi": ["Отклонение", "Schedule variance"],
  "Risk": ["Риск", "Risk"], "Risk altında": ["Под риском", "At risk"],
  "Aç": ["Открыть", "Open"], "Tarix dəyiş": ["Сменить дату", "Change date"], "Hamısını göstər": ["Показать все", "Show all"],
  "Daha az göstər": ["Показать меньше", "Show less"], "bu gün": ["сегодня", "today"], "cari mərhələ": ["текущий этап", "current stage"],
  "əlavə mərhələ": ["доп. этап", "extra stage"], "Mərhələlər": ["Этапы", "Stages"], "Vaxt jurnalı": ["Журнал времени", "Time log"],
  "Yeni mərhələ əlavə et": ["Добавить этап", "Add a stage"], "Əlavə et": ["Добавить", "Add"], "Bitdi": ["Готово", "Done"],
  "Geri al": ["Отменить", "Undo"], "Ləğv": ["Отмена", "Cancel"], "Təsdiq et": ["Подтвердить", "Confirm"],
  "Şərh yaz… (istəyə bağlı)": ["Комментарий… (необязательно)", "Comment… (optional)"],
  "Hələ vaxt qeydi yoxdur": ["Пока нет записей времени", "No time entries yet"], "Saat": ["Часы", "Hours"],
  "Qeyd (istəyə bağlı)": ["Заметка (необязательно)", "Note (optional)"], "Fayl seç": ["Выбрать файл", "Choose file"],
  "Qeyd et": ["Упомянуть", "Mention"], "İrəliləyiş": ["Прогресс", "Progress"], "Layihə rəngi": ["Цвет проекта", "Project colour"],
  "İrəliləyişi yenilə": ["Обновить прогресс", "Update progress"], "tamamlandı": ["выполнено", "completed"],
  "Tarix aralığı": ["Период", "Date range"], "Plan / Fakt saat ": ["План / Факт часы", "Plan / Actual hours"],
  "Məhsuldarlıq trendi": ["Тренд продуктивности", "Productivity trend"],
  "Vaxtında bitən tasklar, % (0–100)": ["Задачи в срок, % (0–100)", "On-time tasks, % (0–100)"],
  "Aktiv, planlaşdırılan və bitmiş": ["Активные, плановые и завершённые", "Active, planned and done"],
  "Planlaşdırılıb": ["Запланировано", "Planned"], "Davam edir": ["В работе", "In progress"], "Bitib": ["Завершено", "Done"],
  "Bloklanıb": ["Заблокировано", "Blocked"], "İcra var, status Plan": ["Есть прогресс, статус План", "Progress but status Plan"],
  "100%, bitirilməyib": ["100%, не закрыта", "100%, not closed"], "Komanda çatı": ["Командный чат", "Team chat"],
  "Layihə çatı": ["Чат проекта", "Project chat"], "Birbaşa mesaj": ["Личное сообщение", "Direct message"],
  "İzləyicilər": ["Наблюдатели", "Watchers"], "Qeyd": ["Заметка", "Note"], "İzləyici yoxdur": ["Нет наблюдателей", "No watchers"],
  "🔔 İzlə": ["🔔 Следить", "🔔 Watch"], "🔕 İzləmə": ["🔕 Не следить", "🔕 Unwatch"], "Hələ əlavə mərhələ yoxdur": ["Пока нет доп. этапов", "No extra stages yet"],
  "Hər şey qaydasındadır — gecikən və ya bloklanmış task yoxdur.": ["Всё в порядке — нет просроченных и заблокированных задач.", "All good — no overdue or blocked tasks."]
};
const LV_I18N_PATTERNS = [
  [/^(\d+) gecikmiş$/, ["$1 просрочено", "$1 overdue"]],
  [/^(\d+) bloklanmış$/, ["$1 заблокировано", "$1 blocked"]],
  [/^(\d+) gün gecikir$/, ["просрочено на $1 дн.", "$1 days overdue"]],
  [/^(\d+) gün$/, ["$1 дн.", "$1 days"]],
  [/^(\d+) task$/, ["$1 задач", "$1 tasks"]],
  [/^Hamısını göstər \(\+(\d+)\)$/, ["Показать все (+$1)", "Show all (+$1)"]],
  [/^Son tarix (.+)$/, ["Срок $1", "Due $1"]],
  [/^(\d+) saat$/, ["$1 ч", "$1 h"]]
];
function lvTranslateText(s) {
  const lang = typeof currentLanguage !== "undefined" ? currentLanguage : "az";
  if (lang === "az" || !s) return s;
  const i = lang === "ru" ? 0 : 1;
  const trimmed = s.trim();
  if (!trimmed) return s;
  const hit = LV_I18N[trimmed];
  if (hit) return s.replace(trimmed, hit[i]);
  for (const [re, out] of LV_I18N_PATTERNS) if (re.test(trimmed)) return s.replace(trimmed, trimmed.replace(re, out[i]));
  return s;
}
function lvTranslateTree(root) {
  const lang = typeof currentLanguage !== "undefined" ? currentLanguage : "az";
  if (lang === "az" || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const next = lvTranslateText(n.nodeValue);
    if (next !== n.nodeValue) n.nodeValue = next;
  }
  root.querySelectorAll?.("[placeholder],[title],[aria-label]").forEach((el) => {
    ["placeholder", "title", "aria-label"].forEach((a) => {
      const v = el.getAttribute(a);
      if (v) { const t = lvTranslateText(v); if (t !== v) el.setAttribute(a, t); }
    });
  });
}
