// metrics.js — task & portfolio metrikaları (saf oxuma funksiyaları, DOM/mutasiya YOX).
// script.js-dən əvvəl klassik <script> kimi yüklənir → paylaşılan global scope.
// Yalnız runtime-da (render/hesablama) çağırılır. Runtime globalları:
//   currentSmartFilter, currentUser, appSettings, accessibleTasks, visibleProjects (script.js),
//   isTaskBlocked (dependencies.js), daysUntil (utils.js),
//   projectHasOpenRisk/resourceInCurrentScope/visibleRegisters (scope.js),
//   projectGovernanceAudit (governance.js).

// Ağıllı filtr məntiqi dəyərə görə ayrıldı ki, filtr sayğacları da eyni
// qaydadan istifadə etsin (çipin yanındakı rəqəm faktiki nəticə ilə üst-üstə
// düşməlidir — iki yerdə təkrarlanan məntiq gec-tez ayrılır).
function taskMatchesSmartValue(task, value) {
  if (value === "Hamısı") return true;
  if (value === "blocked") return isTaskBlocked(task);
  if (value === "overdue") return task.status !== "Bitib" && daysUntil(task.end) < 0;
  if (value === "risk") return task.priority === "Yüksək" || projectHasOpenRisk(task.project);
  if (value === "mine") return !currentUser || [task.owner, task.projectResource].some(resourceInCurrentScope);
  return true;
}

function taskMatchesSmartFilter(task) {
  return taskMatchesSmartValue(task, currentSmartFilter);
}

function portfolioMetrics(sourceTasks = accessibleTasks()) {
  const activeTasks = sourceTasks.filter((task) => task.status !== "Bitib");
  const doneTasks = sourceTasks.filter((task) => task.status === "Bitib");
  const overdue = activeTasks.filter((task) => daysUntil(task.end) < 0).length;
  const blocked = activeTasks.filter(isTaskBlocked).length;
  const registerItems = visibleRegisters().filter((item) => item.status !== "Resolved");
  const risks = registerItems.filter((item) => item.type === "risk").length;
  const issues = registerItems.filter((item) => item.type === "issue").length;
  const highRisks = registerItems.filter((item) => item.type === "risk" && item.impact === "High").length;
  const completion = sourceTasks.length ? Math.round((doneTasks.length / sourceTasks.length) * 100) : 0;
  const projectAudits = visibleProjects().map(projectGovernanceAudit);
  const governanceScore = projectAudits.length ? Math.round(projectAudits.reduce((sum, audit) => sum + audit.score, 0) / projectAudits.length) : 100;
  const score = Math.max(0, Math.min(100, Math.round((100 - overdue * 8 - blocked * 7 - risks * 5 - issues * 4 - highRisks * 8) * 0.75 + governanceScore * 0.25)));
  return { active: activeTasks.length, done: doneTasks.length, overdue, blocked, risks, issues, highRisks, completion, governanceScore, score };
}

// ── İş saatı hesablaması ─────────────────────────────────────────────────────
// Plan və fakt saat tarixlərdən avtomat hesablanır, amma YALNIZ REAL İŞ
// GÜNLƏRİ sayılır: şənbə/bazar çıxılır. Gündəlik iş saatı həftəlik capacity-dən
// gəlir (Parametrlər → Capacity saat, defolt 40 → gündə 8 saat).
function dailyWorkHours() {
  return (Number(appSettings.capacityHours) || 40) / 5;
}

// Hər iki tarix daxil olmaqla aralıqdakı iş günlərinin sayı.
function workingDaysBetween(startIso, endIso) {
  if (!startIso || !endIso) return 0;
  const start = new Date(String(startIso).slice(0, 10) + "T00:00:00Z");
  const end = new Date(String(endIso).slice(0, 10) + "T00:00:00Z");
  if (isNaN(start) || isNaN(end) || end < start) return 0;
  let days = 0;
  for (let d = start.getTime(); d <= end.getTime(); d += 86400000) {
    const dow = new Date(d).getUTCDay();
    if (dow !== 0 && dow !== 6) days += 1;
  }
  return days;
}

function workingHoursBetween(startIso, endIso) {
  return Math.round(workingDaysBetween(startIso, endIso) * dailyWorkHours() * 100) / 100;
}

// PLAN: başlama → bitmə tarixi arasındakı bütün iş saatları.
function autoPlannedHours(task) {
  return workingHoursBetween(task?.start, task?.end);
}

// FAKT: başlama → BU GÜN (tapşırıq bitibsə tamamlanma tarixi) arasında KEÇƏN
// iş saatları. Plan ilə eyni düsturdan hesablansaydı, fakt həmişə plana bərabər
// çıxardı və müqayisə mənasını itirərdi — ona görə son hədd fərqlidir.
function autoActualHours(task) {
  if (!task?.start) return 0;
  const today = isoDate(new Date());
  // Açıq task: bu günə qədər, AMMA son tarixdən o yana yox — əvvəl gecikmiş
  // taskda fakt saat dayanmadan artırdı (648/144 kimi rəqəmlər).
  const end = String(task.end || today).slice(0, 10);
  const finish = task.status === "Bitib"
    ? (String(task.completedAt || task.end || today).slice(0, 10))
    : (today < end ? today : end);
  if (finish < String(task.start).slice(0, 10)) return 0; // hələ başlamayıb
  return workingHoursBetween(task.start, finish);
}

// Əl ilə yazılmış dəyər varsa o üstündür — avtomat yalnız boş qalanda işləyir.
function plannedHoursForTask(task) {
  return Number(task.plannedHours) || autoPlannedHours(task);
}

// Üstünlük sırası: real vaxt qeydləri → əl ilə yazılmış fakt → avtomat keçən saat.
function actualHoursForTask(task) {
  const entries = Array.isArray(task.timeEntries) ? task.timeEntries : [];
  if (entries.length) {
    return Math.round(entries.reduce((sum, entry) => sum + (Number(entry.hours) || 0), 0) * 100) / 100;
  }
  return Number(task.actualHours) || autoActualHours(task);
}

// Resurs effektivliyi. Köhnə "yüklənmə" bütün-müddət plan saatını həftəlik
// tutuma bölürdü → mənasız faiz (9420%). İndi iki real ölçü:
//   • Sərf%       = fakt ÷ plan  (planlanan vaxtın nə qədəri xərclənib)
//   • Tamamlanma% = progress (plan saatına görə çəkili) — iş faktiki nə qədər bitib
//   • delta = Tamamlanma − Sərf → status (öndə / qrafikdə / geridə)
// Yüklənmə İCRAÇIya (Layihə resursu) aid edilir; resurs boşdursa məsul şəxsə.
function workloadRows() {
  const activeTasks = accessibleTasks().filter((task) => task.status !== "Bitib");
  const rows = new Map();
  activeTasks.forEach((task) => {
    const resource = task.projectResource || task.owner || "";
    if (!resource) return;
    const planned = plannedHoursForTask(task);
    const progress = Math.max(0, Math.min(100, Number(task.progress) || 0));
    const current = rows.get(resource) || { owner: resource, planned: 0, actual: 0, count: 0, progressWeighted: 0 };
    current.planned += planned;
    current.actual += actualHoursForTask(task);
    current.progressWeighted += progress * planned; // plan saatına görə çəkili tamamlanma
    current.count += 1;
    rows.set(resource, current);
  });
  return [...rows.values()]
    .map((row) => {
      const spend = row.planned ? Math.round((row.actual / row.planned) * 100) : 0;
      const done = row.planned ? Math.round(row.progressWeighted / row.planned) : 0;
      const delta = done - spend;
      const status = delta >= 10 ? "ahead" : delta <= -10 ? "behind" : "ontrack";
      return { ...row, planned: Math.round(row.planned * 10) / 10, actual: Math.round(row.actual * 10) / 10, spend, done, delta, status };
    })
    .sort((a, b) => a.delta - b.delta); // ən riskli (ən aşağı delta) yuxarıda
}
