// Project Manager — Lovable "Layihə Vizual" ui-bits.tsx-in vanilla qarşılığı:
// StatusBadge, PriorityBadge, Avatar, AvatarGroup, ProgressBar + lucide ikonları.
// Classic script (no ES module). Deps (runtime): escapeHtml, statusLabel,
// priorityLabel, projectHue (script.js).

const LV_ICONS = {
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
  message: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>'
};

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
