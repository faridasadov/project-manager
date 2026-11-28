// render-markup.js — render funksiyalarının SAF markup (data → HTML-string) hissələri.
// script.js-dən əvvəl klassik <script> kimi yüklənir → paylaşılan global scope.
// Bu funksiyalar yalnız verilən data-dan HTML string qaytarır — DOM oxumur/yazmır,
// appState-ə toxunmur (data-nı render wrapper ötürür). DOM-a yazan nazik render
// wrapper-ləri (customerList.innerHTML = ...) script.js-də qalır.
// Runtime globalları (saf helper-lər): escapeHtml (utils.js), text,
//   fileSizeLabel (utils.js), formatDateTime (format.js).
// Render fazasının pilot modulu — gələcək markup çıxarışları buraya əlavə olunur.

function customerListMarkup(scopedCustomers) {
  return scopedCustomers.length ? scopedCustomers.map((customer) => `
    <div class="resource-item">
      <span><strong>${escapeHtml(customer.name)}</strong>${escapeHtml([customer.contact, customer.email].filter(Boolean).join(" · "))}</span>
      <div class="mini-actions">
        <button type="button" data-customer-action="delete" data-id="${escapeHtml(customer.id)}">${text("delete")}</button>
      </div>
    </div>
  `).join("") : `<div class="empty">${text("empty")}</div>`;
}

function managedFileListMarkup(scopedFiles) {
  return scopedFiles.length ? scopedFiles.map((file) => `
    <div class="resource-item">
      <span><strong>${escapeHtml(file.name)}</strong>${fileSizeLabel(Number(file.size) || 0)} · ${escapeHtml(formatDateTime(file.createdAt))}</span>
      <div class="mini-actions">
        <a class="attachment-chip" href="${escapeHtml(file.dataUrl)}" data-storage-path="${escapeHtml(file.storagePath || "")}" download="${escapeHtml(file.name)}">${text("download")}</a>
        <button type="button" data-file-action="delete" data-id="${escapeHtml(file.id)}">${text("delete")}</button>
      </div>
    </div>
  `).join("") : `<div class="empty">${text("empty")}</div>`;
}

// Dashboard: deadline xəbərdarlıqları. Deps: escapeHtml, getProject, shortDate, text.
function deadlineAlertsMarkup(alerts) {
  return alerts.length ? alerts.map(({ task, alert }) => `
    <button class="compact-item ${alert.type}" type="button" data-open-task="${escapeHtml(task.id)}" title="${escapeHtml(task.name)}">
      <strong>${escapeHtml(task.name)}</strong>
      <div class="task-meta">
        <span>${escapeHtml(getProject(task))}</span>
        <span>${shortDate(task.end)}</span>
        <span class="badge ${alert.type === "danger" ? "high" : ""}">${escapeHtml(alert.label)}</span>
      </div>
    </button>
  `).join("") : `<div class="empty">${text("noDeadlineAlerts")}</div>`;
}

// Dashboard: portfolio sağlamlıq paneli. Deps: text (metrics saf ədədlərdir → escape lazım deyil).
function portfolioHealthMarkup(metrics) {
  return `
    <div class="health-score">
      <strong>${metrics.score}</strong>
      <span>${text("healthScore")}</span>
    </div>
    <div class="health-meter"><span style="width:${metrics.score}%"></span></div>
    <div class="health-grid">
      <span><strong>${metrics.completion}%</strong>${text("completionRate")}</span>
      <span><strong>${metrics.overdue}</strong>${text("overdueTasks")}</span>
      <span><strong>${metrics.blocked}</strong>${text("blockedTasks")}</span>
      <span><strong>${metrics.risks}</strong>${text("riskLoad")}</span>
      <span><strong>${metrics.issues}</strong>${text("openIssueLoad")}</span>
      <span><strong>${metrics.governanceScore}%</strong>${text("ipmaScore")}</span>
    </div>
  `;
}

// Dashboard: növbəti işlər siyahısı. Deps: escapeHtml, text.
function nextActionsMarkup(actions) {
  return actions.length ? actions.map((action) => `
    <button class="compact-item action-item ${escapeHtml(action.type)}" type="button"
      ${action.taskId ? `data-open-task="${escapeHtml(action.taskId)}"` : `data-action-filter="${escapeHtml(action.target)}"`}>
      <strong>${escapeHtml(action.label)}</strong>
      <span>${escapeHtml(action.title)}</span>
      <small>${escapeHtml(action.meta || "")}</small>
    </button>
  `).join("") : `<div class="empty">${text("noActionNeeded")}</div>`;
}

// Manager paneli: tarix dəyişikliyi sorğuları. Deps: escapeHtml, text, formatDateTime.
function dateRequestsMarkup(requests) {
  return requests.length ? requests.map(({ task, request }) => `
    <div class="resource-item date-request-item">
      <span>
        <strong>${escapeHtml(task.name)}</strong>
        ${escapeHtml(task.project || "")}
        <small>${escapeHtml(request.oldStart)} - ${escapeHtml(request.oldEnd)} -> ${escapeHtml(request.newStart)} - ${escapeHtml(request.newEnd)}</small>
        <small>${escapeHtml(request.requestedBy || "")} · ${escapeHtml(formatDateTime(request.requestedAt))}</small>
      </span>
      <div class="mini-actions">
        <button type="button" data-date-request-action="approve" data-task-id="${escapeHtml(task.id)}" data-request-id="${escapeHtml(request.id)}">${text("approveDateChange")}</button>
        <button type="button" data-date-request-action="reject" data-task-id="${escapeHtml(task.id)}" data-request-id="${escapeHtml(request.id)}">${text("rejectDateChange")}</button>
      </div>
    </div>
  `).join("") : `<div class="empty">${text("noDateRequests")}</div>`;
}

// Admin: audit log siyahısı. Deps: escapeHtml, text, formatDateTime.
function auditLogMarkup(combinedAudit) {
  return combinedAudit.length ? combinedAudit.map((item) => `
      <div class="resource-item activity-item">
        <span>
          <strong>${escapeHtml(item.action || "-")}</strong>
          ${escapeHtml([item.actor, item.entity_type, item.entity_id].filter(Boolean).join(" · "))}
          ${item.detail ? `<small>${escapeHtml(item.detail)}</small>` : ""}
        </span>
        <small>${escapeHtml(formatDateTime(item.created_at || item.createdAt))}</small>
      </div>
    `).join("") : `<div class="empty">${text("empty")}</div>`;
}

// Admin: mail tarixçəsi siyahısı. Deps: escapeHtml, text, formatDateTime.
function mailHistoryMarkup(mailHistory) {
  return mailHistory.length ? mailHistory.map((item) => `
      <div class="resource-item activity-item">
        <span>
          <strong>${escapeHtml(item.subject || "-")}</strong>
          ${escapeHtml([item.type, item.recipient, item.status].filter(Boolean).join(" · "))}
        </span>
        <small>${escapeHtml(formatDateTime(item.created_at))}</small>
      </div>
    `).join("") : `<div class="empty">${text("empty")}</div>`;
}

// Bildiriş mərkəzi. Deps: escapeHtml, text, formatDateTime.
// Bildiriş tipini Azərbaycanca etiketə çevir (UI-də "activity" kimi görünməsin).
function notificationTypeLabel(type) {
  const map = {
    activity: "Fəaliyyət",
    assignment: "Təyinat",
    mention: "Qeyd",
    watch: "İzləmə",
    deadline: "Son tarix",
    digest: "Hesabat"
  };
  return map[type] || type || "";
}

// Bildiriş tipinə görə kiçik ikon (Lovable notification-drawer dizaynı).
function notificationIcon(type) {
  const svg = {
    assignment: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>',
    activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    mention: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>',
    watch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    deadline: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>'
  };
  return svg[type] || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
}

function notificationCenterMarkup(rows) {
  if (!rows.length) return `<div class="empty">${text("empty")}</div>`;
  const unread = rows.filter((r) => !r.read).length;
  return `
    <div class="notification-actions">
      <span class="ntf-summary">${unread ? `${unread} oxunmamış bildiriş` : "Hamısı oxunub"}</span>
      <span class="ntf-action-btns">
        <button type="button" data-notification-action="mark-read" ${unread ? "" : "disabled"}>${text("markAllRead")}</button>
        <button type="button" data-notification-action="enable" class="ntf-enable" title="${text("enableBrowserNotifications")}" aria-label="${text("enableBrowserNotifications")}">🔔</button>
      </span>
    </div>
    ${rows.map((item) => {
      const t = item.type || "";
      return `
      <div class="notification-item ntf-${escapeHtml(t)} ${item.read ? "read" : ""}">
        <span class="ntf-icon">${notificationIcon(t)}</span>
        <span class="ntf-body">
          <strong>${escapeHtml(item.message || item.subject || "-")}</strong>
          <span class="ntf-meta">
            <span class="ntf-tag">${escapeHtml(notificationTypeLabel(t))}</span>
            <time>${escapeHtml(formatDateTime(item.createdAt || item.created_at) || "-")}</time>
          </span>
        </span>
      </div>`;
    }).join("")}
  `;
}

// Arxivlənmiş layihələr. Deps: escapeHtml, text, statusClass, statusLabel, shortDate.
function archivedProjectsMarkup(archived) {
  return archived.length ? archived.map((project) => `
    <article class="project-card archived-project-card">
      <div class="project-card-header">
        <div class="project-card-titlerow">
          <h3>${escapeHtml(project.name)}</h3>
          <div class="project-card-badges">
            <span class="badge ${statusClass(project.status)}">${statusLabel(project.status)}</span>
            <span>${shortDate(project.start)} – ${shortDate(project.end)}</span>
          </div>
        </div>
        <div class="project-card-pct"><strong>${Number(project.progress) || 0}%</strong></div>
      </div>
      <div class="project-card-actions">
        ${canManageProjects() ? `<button class="proj-btn proj-secondary" type="button" data-project-action="restore-archive" data-project="${escapeHtml(project.name)}">${text("restoreProject")}</button>` : ""}
        ${canManageOrgUsers() ? `<button class="proj-btn proj-danger" type="button" data-project-action="delete" data-project="${escapeHtml(project.name)}">${text("delete")}</button>` : ""}
      </div>
    </article>
  `).join("") : `<div class="empty">${text("empty")}</div>`;
}

// Task detal: fayl əlavələri. Deps: escapeHtml, fileSizeLabel.
function renderAttachments(task) {
  const attachments = task.attachments || [];
  if (!attachments.length) return "";
  return `
    <div class="attachment-list">
      ${attachments.map((attachment) => `
        <a class="attachment-chip" href="${escapeHtml(attachment.dataUrl)}" data-storage-path="${escapeHtml(attachment.storagePath || "")}" download="${escapeHtml(attachment.name)}" title="${escapeHtml(attachment.name)} (${fileSizeLabel(Number(attachment.size) || 0)})">
          <span>${escapeHtml(attachment.name)}</span>
        </a>
      `).join("")}
    </div>
  `;
}

// Şərh əlavələri (kompakt). Deps: escapeHtml, fileSizeLabel.
function renderCommentAttachments(comment) {
  const attachments = comment.attachments || [];
  if (!attachments.length) return "";
  return `
    <div class="attachment-list compact-attachments">
      ${attachments.map((attachment) => `
        <a class="attachment-chip" href="${escapeHtml(attachment.dataUrl)}" data-storage-path="${escapeHtml(attachment.storagePath || "")}" download="${escapeHtml(attachment.name)}" title="${escapeHtml(attachment.name)} (${fileSizeLabel(Number(attachment.size) || 0)})">
          <span>${escapeHtml(attachment.name)}</span>
        </a>
      `).join("")}
    </div>
  `;
}

// Task əlaqələri (parent / asılılıq / bloklayan). Deps: taskNameById (dependencies.js),
//   incompleteDependencies (dependencies.js), text, escapeHtml.
function renderTaskRelations(task) {
  const parent = task.parentTaskId ? taskNameById(task.parentTaskId) : "";
  const dependencies = (task.dependencyIds || []).map(taskNameById).filter(Boolean);
  const blockers = incompleteDependencies(task).map((item) => item.name).filter(Boolean);
  if (!parent && !dependencies.length) return "";
  return `
    <div class="task-relations">
      ${parent ? `<span>${text("parentTask")}: ${escapeHtml(parent)}</span>` : ""}
      ${dependencies.length ? `<span>${text("dependsOn")}: ${escapeHtml(dependencies.join(", "))}</span>` : ""}
      ${blockers.length ? `<span class="blocked-relation">${text("blockedBy")}: ${escapeHtml(blockers.join(", "))}</span>` : ""}
    </div>
  `;
}

// Şərh sil düyməsi (icazə əsaslı). Deps: canDeleteTaskComment (script.js), escapeHtml, text.
function renderCommentDeleteButton(task, comment) {
  if (!canDeleteTaskComment(task)) return "";
  return `<button class="comment-delete" type="button" data-action="delete-comment" data-task-id="${escapeHtml(task.id)}" data-comment-id="${escapeHtml(comment.id)}" aria-label="${text("delete")}">${text("delete")}</button>`;
}

// Task kartında inline şərhlər (son 2). Deps: escapeHtml, text, formatDateTime,
//   renderCommentDeleteButton, renderCommentAttachments.
// Task siyahısı kartında komment PREVIEW-u — tək sətir (kart komment artdıqca
// uzanmasın deyə). Əvvəl son 2 komment + inline forma açılırdı → kart hündürləşib
// siyahı dağınıq olurdu. İndi yalnız SON komment bir sətirdə (author + qısaldılmış
// mətn), klikləyəndə task detalını açır. Tam komment axını + yazma forması detal
// modalındadır (renderComments). Komment yoxdursa heç nə (💬 N çipi onsuz da var).
function renderTaskCardComments(task) {
  const comments = task.comments || [];
  if (!comments.length) return "";
  const last = comments[comments.length - 1];
  const body = String(last.text || "").replace(/\s+/g, " ").trim();
  if (!body) return "";
  return `
    <button class="task-card-comment-preview" type="button" data-action="view" data-id="${escapeHtml(task.id)}" title="${text("comments")}">
      <span class="tccp-icon" aria-hidden="true">${lvIcon("message")}</span>
      ${last.author ? `<span class="tccp-author">${escapeHtml(last.author)}:</span>` : ""}
      <span class="tccp-text">${escapeHtml(body)}</span>
      ${comments.length > 1 ? `<span class="tccp-more">+${comments.length - 1}</span>` : ""}
    </button>
  `;
}

// Task kartı əməliyyat düymələri. Deps: escapeHtml(dolayı), text, isTaskBlocked (dependencies.js),
//   canApproveTask (permissions.js).
// Task əməliyyat düymələri icazəyə görə ŞƏRTİ render olunur (Farid: adi user
// taski redaktə/sil/ləğv edə bilməz; yalnız baxa və öz işini "tamamla sorğusu"
// ilə irəli apara bilər). Əvvəl bütün düymələr hər kəsə görünürdü (handler-lər
// inert idi, amma user "redaktə edə bilirəm" təəssüratı alırdı) — indi manager/
// admin olmayan üçün Redaktə/Növbəti/Sil ÜMUMİYYƏTLƏ render olunmur.
function renderTaskActions(task) {
  const manage = canManageTasks();
  // Silmə YALNIZ admin (Farid: adi user/manager task-da "Sil" düyməsini görməsin
  // və əl çatan olmasın; handler-də də isAdmin gate-i var).
  const canDelete = isAdmin();
  let actions = `<button class="action-button" type="button" data-action="view" data-id="${task.id}">${lvIcon("eye")}Bax</button>`;
  if (task.status === "Bitib") {
    if (manage) {
      actions += `
        <button class="action-button next-action" type="button" data-action="reopen" data-id="${task.id}">${lvIcon("rotate")}${text("reopen")}</button>`;
    }
    if (canDelete) {
      actions += `
        <button class="action-button danger-action" type="button" data-action="delete" data-id="${task.id}">${lvIcon("trash")}${text("delete")}</button>`;
    }
  } else {
    const blocked = isTaskBlocked(task);
    // Tamamla sorğusu / təsdiq: user öz işini irəli apara bilər (canContribute).
    const completionAction = task.completionRequestedAt
      ? `${canApproveTask(task) ? `<button class="action-button next-action" type="button" data-action="approve-done" data-id="${task.id}">${lvIcon("check")}${text("approveDone")}</button>` : `<span class="pending-label">${text("pendingDone")}</span>`}`
      : `${canContribute() ? `<button class="action-button next-action" type="button" data-action="request-done" data-id="${task.id}" ${blocked ? "disabled" : ""}>${lvIcon("check")}${text("doneRequest")}</button>` : ""}`;
    if (manage) {
      actions += `
        <button class="action-button edit-action" type="button" data-action="edit" data-id="${task.id}">${lvIcon("pencil")}${text("edit")}</button>
        <button class="action-button next-action" type="button" data-action="next" data-id="${task.id}" ${blocked ? "disabled" : ""}>${lvIcon("arrowRight")}${text("next")}</button>`;
    }
    actions += completionAction;
    if (canDelete) {
      actions += `
        <button class="action-button danger-action" type="button" data-action="delete" data-id="${task.id}">${lvIcon("trash")}${text("delete")}</button>`;
    }
  }
  return `<div class="task-actions">${actions}</div>`;
}

// Task detal: tam şərh siyahısı + form. Deps: escapeHtml, text, formatDateTime,
//   renderCommentDeleteButton, renderCommentAttachments.
// Komment avatarı üçün 1-2 hərfli initial (ad boşdursa "?"). Vahid teal avatar —
// rəngbərəng "svetofor" yox (istifadəçi tərcihi).
function commentInitials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  const chars = parts.length >= 2 ? parts[0][0] + parts[1][0] : (parts[0] || "?").slice(0, 2);
  return escapeHtml(chars.toUpperCase());
}

function renderComments(task) {
  const comments = task.comments || [];
  // Lovable comment-thread.tsx: avatar + kartda ad/tarix/mətn (@qeydlər vurğulu),
  // aşağıda yazı qutusu: "Fayl seç", "Qeyd et" (@), "Göndər".
  const items = comments.length ? `<ul class="lv-comments">${comments.map((comment) => `
    <li class="comment-item">
      ${lvAvatar(comment.author, 32)}
      <div class="lv-comment-card">
        <div class="lv-comment-head">
          <strong>${escapeHtml(comment.author)}</strong>
          <time datetime="${escapeHtml(comment.createdAt || "")}">${escapeHtml(formatDateTime(comment.createdAt))}</time>
          <span class="lv-comment-tools">${renderCommentDeleteButton(task, comment)}</span>
        </div>
        <p class="lv-comment-text">${lvMentionText(comment.text)}</p>
        ${renderCommentAttachments(comment)}
      </div>
    </li>`).join("")}</ul>` : `<div class="comment-empty">${text("noComments")}</div>`;

  const formHtml = (task.status === "Bitib" || !canComment(task)) ? "" : `
      <form class="comment-form lv-composer" data-task-id="${task.id}">
        <textarea name="comment" rows="3" placeholder="${text("commentPlaceholder")}" required></textarea>
        <small class="file-picker-status">${text("noFilesSelected")}</small>
        <div class="lv-composer-bar">
          <div class="lv-composer-tools">
            <label class="lv-ghost-btn">
              ${lvIcon("paperclip")}${text("chooseFiles")}
              <input class="comment-attachment-input" name="attachments" type="file" multiple aria-label="${text("attachments")}">
            </label>
            <button type="button" class="lv-ghost-btn" data-comment-mention>${lvIcon("atSign")}Qeyd et</button>
          </div>
          <button type="submit" class="lv-send-btn">${lvIcon("send")}${text("addComment")}</button>
        </div>
      </form>
  `;

  return `
    <div class="comments">
      <h4>${text("comments")}</h4>
      ${items}
      ${formHtml}
    </div>
  `;
}

// Lovable task-detail-drawer.tsx "Vaxt jurnalı": cəmi saat, hər qeyd avatar +
// ad + "tarix · qeyd" + saat nişanı; altında yığcam əlavə sətri.
function renderTimeLog(task) {
  const entries = Array.isArray(task.timeEntries) ? task.timeEntries : [];
  const total = Math.round(entries.reduce((s, e) => s + (Number(e.hours) || 0), 0) * 100) / 100;
  const rows = entries.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((e) => {
    const name = userDisplayLabel(e.user) || e.user || "-";
    return `<li class="lv-time-row">
      ${lvAvatar(name, 26)}
      <div class="lv-time-main"><span class="lv-time-name">${escapeHtml(name)}</span>
        <span class="lv-time-sub">${escapeHtml(shortDate(e.date))}${e.note ? ` · ${escapeHtml(e.note)}` : ""}</span></div>
      <span class="lv-time-chip">${escapeHtml(String(e.hours))} s</span>
    </li>`;
  }).join("");
  const form = task.status === "Bitib" || !canContribute() ? "" : `
    <form class="lv-time-add" data-time-add="${escapeHtml(task.id)}">
      <input name="hours" type="number" min="0.25" step="0.25" placeholder="Saat" required aria-label="Saat">
      <input name="date" type="date" value="${isoDate(new Date())}" required aria-label="Tarix">
      <input name="note" type="text" placeholder="Qeyd (istəyə bağlı)" aria-label="Qeyd">
      <button type="submit">${lvIcon("plus")}Əlavə et</button>
    </form>`;
  return `
    <section class="task-detail-section lv-time-card">
      <h3 class="lv-sec-title"><span>Vaxt jurnalı</span><b>${total} saat</b></h3>
      ${rows ? `<ul class="lv-time-list">${rows}</ul>` : `<div class="lv-check-empty">Hələ vaxt qeydi yoxdur</div>`}
      ${form}
    </section>`;
}

// Layihə governance xülasəsi (IPMA). Deps: text, projectGovernanceAudit (governance.js), escapeHtml.
function renderProjectGovernance(project) {
  const checklist = project.charter?.gateChecklist || [];
  const audit = projectGovernanceAudit(project);
  const modules = [
    [text("stakeholderRegister"), project.charter?.stakeholders],
    [text("communicationPlan"), project.charter?.communicationPlan],
    [text("decisionLog"), project.charter?.decisionLog],
    [text("changeControl"), project.charter?.changeControl],
    [text("riskOpportunity"), project.charter?.riskOpportunity],
    [text("qualityChecklist"), project.charter?.qualityChecklist],
    [text("competenceMatrix"), project.charter?.competenceMatrix]
  ];
  const hasModules = modules.some(([, rows]) => rows?.length);
  if (!project.charter?.goal && !project.charter?.scope && !project.charter?.successCriteria && !checklist.length && !project.charter?.closureNotes && !hasModules) {
    // Still show gate status even without charter data
    const approvals = project.charter?.gateApprovals || {};
    const gates = ["Initiation", "Planning", "Execution", "Closing"];
    const approvedCount = gates.filter(g => approvals[g]?.approvedAt).length;
    return `
      <details class="governance-summary">
        <summary class="governance-score-line">
          <span class="gov-pill">IPMA</span>
          <strong>${text("governance")}</strong>
          <span class="gov-score">${audit.score}%</span>
          <span class="gov-gates">${approvedCount}/4 ${text("gatesWord")}</span>
          ${audit.missing.length ? `<span class="governance-warning-pill">${audit.missing.length} ${text("missingShort")}</span>` : ""}
        </summary>
        <div class="governance-detail">
          <div class="gate-status-row">
            ${gates.map(gate => `<span class="gate-chip ${approvals[gate]?.approvedAt ? "gate-ok" : "gate-pending"}">${gateLabel(gate)}</span>`).join("")}
          </div>
        </div>
      </details>
    `;
  }
  const approvals = project.charter?.gateApprovals || {};
  const gates = ["Initiation", "Planning", "Execution", "Closing"];
  const approvedCount = gates.filter(g => approvals[g]?.approvedAt).length;
  return `
    <details class="governance-summary">
      <summary class="governance-score-line">
        <span class="gov-pill">IPMA</span>
        <strong>${text("governance")}</strong>
        <span class="gov-score">${audit.score}%</span>
        <span class="gov-gates">${approvedCount}/4 ${text("gatesWord")}</span>
        ${audit.missing.length ? `<span class="governance-warning-pill">${audit.missing.length} ${text("missingShort")}</span>` : ""}
      </summary>
      <div class="governance-detail">
        <div class="gate-status-row">
          ${gates.map(gate => `<span class="gate-chip ${approvals[gate]?.approvedAt ? "gate-ok" : "gate-pending"}">${gateLabel(gate)}${approvals[gate]?.approvedAt ? " ✓" : ""}</span>`).join("")}
        </div>
        ${audit.missing.length ? `<div class="governance-warning">${escapeHtml(audit.missing.slice(0, 4).join(" · "))}${audit.missing.length > 4 ? " ..." : ""}</div>` : ""}
        ${project.charter?.goal ? `<div><strong>${text("projectCharter")}:</strong> ${escapeHtml(project.charter.goal)}</div>` : ""}
        ${project.charter?.scope ? `<div><strong>${text("projectScope")}:</strong> ${escapeHtml(project.charter.scope)}</div>` : ""}
        ${modules.map(([label, rows]) => rows?.length ? `<div><strong>${label}:</strong> ${escapeHtml(rows.slice(0, 3).join(", "))}${rows.length > 3 ? " …" : ""}</div>` : "").join("")}
      </div>
    </details>
  `;
}

// Kanban kartı əməliyyat düymələri. Deps: isTaskBlocked (dependencies.js), text.
function renderKanbanActions(task) {
  const blocked = isTaskBlocked(task);
  const icoEdit = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`;
  const icoNext = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;
  const icoTrash = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
  const icoReopen = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>`;
  // İcazəyə görə şərti (renderTaskActions ilə eyni siyasət): manager/admin
  // olmayan Redaktə/Növbəti/Sil görmür, yalnız "Tamamla sorğusu" (canContribute).
  const manage = canManageTasks();
  const canDelete = isAdmin(); // silmə yalnız admin (bax renderTaskActions)
  const trashBtn = canDelete
    ? `<button class="kb-btn kb-btn-danger" type="button" data-action="delete" data-id="${task.id}">${icoTrash}${text("delete")}</button>`
    : "";
  let actions = "";
  if (task.status === "Bitib") {
    if (manage) {
      actions = `
        <button class="kb-btn kb-btn-ghost" type="button" data-action="reopen" data-id="${task.id}">${icoReopen}${text("reopen")}</button>`;
    }
    actions += trashBtn;
  } else if (manage) {
    actions = `
        <button class="kb-btn kb-btn-ghost" type="button" data-action="edit" data-id="${task.id}">${icoEdit}${text("edit")}</button>
        <button class="kb-btn kb-btn-primary" type="button" data-action="next" data-id="${task.id}" ${blocked ? "disabled" : ""}>${text("next")}${icoNext}</button>`;
    actions += trashBtn;
  } else if (!task.completionRequestedAt && canContribute()) {
    actions = `
        <button class="kb-btn kb-btn-primary" type="button" data-action="request-done" data-id="${task.id}" ${blocked ? "disabled" : ""}>${lvIcon("check")}${text("doneRequest")}</button>`;
  }
  return `<div class="kanban-actions">${actions}</div>`;
}

// Gantt: milestone marker-ləri. Deps: appState.registers, daysBetween/isoDate (utils.js), escapeHtml.
function milestoneMarkers(project, minStart, days) {
  const projectMilestones = appState.registers
    .filter((item) => item.type === "milestone" && item.project === project.name && item.dueDate);
  const markers = projectMilestones.length ? projectMilestones : [{ title: project.name, dueDate: project.end }];
  return markers
    .map((item) => {
      const offset = Math.max(0, Math.min(days - 1, daysBetween(isoDate(minStart), item.dueDate)));
      return `<div class="gantt-milestone" style="grid-column:${offset + 1};" title="${escapeHtml(item.title)}"></div>`;
    })
    .join("");
}

// Gantt: asılılıq oxları. Deps: daysBetween/isoDate (utils.js), escapeHtml.
function dependencyArrows(task, projectTasks, minStart, days) {
  const dependencies = (task.dependencyIds || [])
    .map((id) => projectTasks.find((item) => item.id === id))
    .filter((item) => item?.end || item?.start);
  return dependencies.map((dependency) => {
    const fromDate = dependency.end || dependency.start;
    const toDate = task.start || task.end || fromDate;
    const from = Math.max(0, Math.min(days - 1, daysBetween(isoDate(minStart), fromDate)));
    const to = Math.max(0, Math.min(days - 1, daysBetween(isoDate(minStart), toDate)));
    const start = Math.min(from, to);
    const span = Math.max(1, Math.abs(to - from) + 1);
    return `<div class="gantt-dependency-arrow" style="grid-column:${start + 1} / span ${span};" title="${escapeHtml(dependency.name)} → ${escapeHtml(task.name)}"></div>`;
  }).join("");
}

// Hesabat: bir layihənin tam blok markup-ı (governance + task sətirləri + register-lər).
// renderReports-un per-project map gövdəsi. Deps: projectGovernanceAudit (governance.js),
//   visibleRegisters (scope.js), parseDate (utils.js), escapeHtml, statusLabel/priorityLabel/
//   registerTypeLabel/registerStatusLabel/impactLabel (labels.js), isTaskBlocked (dependencies.js),
//   text, shortDate/formatDateTime (format.js), resourceLabel (lookups.js),
//   plannedHoursForTask/actualHoursForTask (metrics.js).
function reportProjectMarkup(project, reportTasks) {
  const audit = projectGovernanceAudit(project);
  const projectTasks = reportTasks.filter((task) => task.project === project.name)
    .sort((a, b) => parseDate(a.start) - parseDate(b.start));
  const rows = projectTasks.length ? projectTasks.map((task) => `
      <div class="report-row">
        <strong>${escapeHtml(task.name)}</strong>
        <span>${statusLabel(task.status)}</span>
        <span>${priorityLabel(task.priority)}</span>
        <span>${isTaskBlocked(task) ? text("blocked") : "-"}</span>
        <span>${text("start")}: ${escapeHtml(shortDate(task.start))}</span>
        <span>${text("end")}: ${escapeHtml(shortDate(task.end))}</span>
        <span>${text("executedBy")}: ${escapeHtml(resourceLabel(task.owner))}</span>
        <span>${text("plannedHours")}: ${plannedHoursForTask(task)}</span>
        <span>${text("actualHours")}: ${actualHoursForTask(task)}</span>
        <span>${text("requestedAt")}: ${escapeHtml(formatDateTime(task.completionRequestedAt) || "-")}</span>
        <span>${text("approvedAt")}: ${escapeHtml(formatDateTime(task.approvedAt) || "-")}</span>
      </div>
    `).join("") : `<div class="empty">${text("empty")}</div>`;
  const registerRows = visibleRegisters(project.name).length ? visibleRegisters(project.name).map((item) => `
      <div class="report-row">
        <strong>${escapeHtml(item.title)}</strong>
        <span>${registerTypeLabel(item.type)}</span>
        <span>${registerStatusLabel(item.status)}</span>
        <span>${impactLabel(item.impact)}</span>
        <span>${shortDate(item.dueDate)}</span>
      </div>
    `).join("") : `<div class="empty">${text("empty")}</div>`;
  const governanceRows = `
      <div class="report-row">
        <strong>${text("ipmaScore")}: ${audit.score}%</strong>
        <span>${text("lifecycleStage")}: ${escapeHtml(lifecycleLabel(project.lifecycle))}</span>
        <span>${text("governanceCoverage")}: ${audit.done}/${audit.total}</span>
        <span>${text("openGovernanceRisk")}: ${audit.openGovernanceRisks.length}</span>
        <span>${text("gateApprovals")}: ${audit.approvedGates.length}/4</span>
        <span>${text("governanceMissing")}: ${escapeHtml(audit.missing.join(" · ") || "-")}</span>
      </div>
    `;
  return `
      <article class="report-project">
        <h3>${escapeHtml(project.name)}</h3>
        <h3>${text("ipmaReport")}</h3>
        <div class="report-rows governance-rows">${governanceRows}</div>
        <div class="report-rows">${rows}</div>
        <h3>${text("projectRegisters")}</h3>
        <div class="report-rows">${registerRows}</div>
      </article>
    `;
}

// Platform konsolu: əməliyyat xülasəsi kartları. Deps: escapeHtml, formatDateTime (format.js).
//   ops = platformOpsSummary(registry), auditCount = auditLogs.length + localAuditLogs.length.
function platformOpsMarkup(ops, auditCount) {
  return `
      <article>
        <span>Tenant health</span>
        <strong>${ops.averageHealth}%</strong>
        <small>${ops.riskCompanies} şirkət nəzarət tələb edir</small>
      </article>
      <article>
        <span>Risk siqnalları</span>
        <strong>${ops.overdueTotal + ops.blockedTotal}</strong>
        <small>${ops.overdueTotal} gecikən · ${ops.blockedTotal} blok</small>
      </article>
      <article>
        <span>Backup readiness</span>
        <strong>${ops.backupCount}</strong>
        <small>Son backup: ${escapeHtml(formatDateTime(ops.lastBackup) || "-")}</small>
      </article>
      <article>
        <span>Mail gateway</span>
        <strong>${ops.mailReady ? "Hazır" : "Yoxlanılmalıdır"}</strong>
        <small>${ops.mailReady ? "SMTP/API aktivdir" : "Provider və aktivlik yoxlanmalıdır"}</small>
      </article>
      <article>
        <span>Audit izi</span>
        <strong>${auditCount}</strong>
        <small>Son hadisə: ${escapeHtml(formatDateTime(ops.lastAudit) || "-")}</small>
      </article>
    `;
}

// Platform konsolu: bir şirkətin lifecycle kartı. Deps: escapeHtml, text.
function platformLifecycleCardMarkup(company) {
  return `
      <article class="platform-lifecycle-card" data-company-id="${escapeHtml(company.id)}">
        <div>
          <strong>${escapeHtml(company.name)}</strong>
          <small>${escapeHtml(company.status || "active")} · ${escapeHtml(company.plan || "standard")}</small>
        </div>
        <select data-lifecycle-field="plan">
          ${["standard", "pro", "enterprise"].map((plan) => `<option value="${plan}" ${company.plan === plan ? "selected" : ""}>${plan}</option>`).join("")}
        </select>
        <label><span>Trial bitir</span><input type="date" data-lifecycle-field="trialEndsAt" value="${escapeHtml(company.trialEndsAt || "")}"></label>
        <label><span>Abonement bitir</span><input type="date" data-lifecycle-field="subscriptionEndsAt" value="${escapeHtml(company.subscriptionEndsAt || "")}"></label>
        <input data-lifecycle-field="statusReason" type="text" placeholder="Status səbəbi">
        <div class="platform-card-actions">
          <button type="button" data-lifecycle-action="save">Yadda saxla</button>
          <button type="button" data-lifecycle-action="${company.status === "suspended" ? "activate" : "suspend"}">${company.status === "suspended" ? text("activateCompany") : text("suspendCompany")}</button>
        </div>
      </article>
    `;
}

// ── Manager paneli siyahı markup-ları (renderManagerPanel-dən). Deps: escapeHtml,
//    shortDate (format.js), roleLabel/resourceLabel (lookups.js),
//    registerTypeLabel/registerStatusLabel (labels.js), text. ─────────────────────
function mgrProjectListMarkup(myProjects) {
  return myProjects.length
    ? myProjects.map((p) => `
          <div class="resource-item">
            <span>
              <strong>${escapeHtml(p.name)}</strong>
              ${escapeHtml(p.status || "")} · ${projectCompletion(p)}% · ${shortDate(p.start)} → ${shortDate(p.end)}
            </span>
            <button type="button" data-mgr-open-project="${escapeHtml(p.name)}">Aç</button>
          </div>`).join("")
    : `<div class="empty">Sizə aid layihə yoxdur</div>`;
}

function mgrTeamListMarkup(myTeam) {
  return myTeam.length
    ? myTeam.map((u) => `
          <div class="resource-item">
            <span>
              <strong>${escapeHtml(u.profile?.fullName || u.username)}</strong>
              ${escapeHtml(roleLabel(u.role))} · ${escapeHtml(u.username)}
              ${u.profile?.position ? ` · ${escapeHtml(u.profile.position)}` : ""}
            </span>
          </div>`).join("")
    : `<div class="empty">Komanda üzvü yoxdur</div>`;
}

function mgrDateRequestListMarkup(myDateRequests) {
  return myDateRequests.length
    ? myDateRequests.map((r) => `
          <div class="resource-item">
            <span>
              <strong>${escapeHtml(r.taskName || r.taskId)}</strong>
              ${escapeHtml(r.requester || "")} · ${shortDate(r.newEnd)}
              ${r.reason ? `<small>${escapeHtml(r.reason)}</small>` : ""}
            </span>
            <div class="mini-actions">
              <button type="button" data-mgr-date-approve="${r.id}">Təsdiqlə</button>
              <button type="button" data-mgr-date-reject="${r.id}" class="danger">Rədd et</button>
            </div>
          </div>`).join("")
    : `<div class="empty">Gözləyən sorğu yoxdur</div>`;
}

function mgrRegisterListMarkup(myRegisters) {
  return myRegisters.length
    ? myRegisters.map((r) => `
          <div class="resource-item register-item ${escapeHtml(r.type)}">
            <span>
              <strong>${escapeHtml(r.title)}</strong>
              ${escapeHtml(r.project)} · ${registerTypeLabel(r.type)} · ${escapeHtml(registerStatusLabel(r.status))}
              ${r.mitigation ? `<small>${escapeHtml(r.mitigation)}</small>` : ""}
            </span>
            <button type="button" data-mgr-register-delete="${r.id}">${text("remove")}</button>
          </div>`).join("")
    : `<div class="empty">Aktiv register yoxdur</div>`;
}

function mgrTeamGroupListMarkup(myTeamGroups) {
  return myTeamGroups.length
    ? myTeamGroups.map((t) => `
          <div class="resource-item">
            <span>
              <strong>${escapeHtml(t.name)}</strong>
              ${(t.memberIds || []).length} üzv
            </span>
            <button type="button" data-mgr-team-delete="${t.id}">${text("remove")}</button>
          </div>`).join("")
    : `<div class="empty">Komanda yoxdur</div>`;
}

function mgrCustomerListMarkup(myCustomers) {
  return myCustomers.length
    ? myCustomers.map((c) => `
          <div class="resource-item">
            <span><strong>${escapeHtml(c.name)}</strong>${c.contact ? ` · ${escapeHtml(c.contact)}` : ""}</span>
          </div>`).join("")
    : `<div class="empty">Sifarişçi yoxdur</div>`;
}

function mgrLinkListMarkup(myLinks) {
  return myLinks.length
    ? myLinks.map((l) => `
          <div class="resource-item">
            <span>
              <strong>${escapeHtml(l.project)}</strong> → ${escapeHtml(resourceLabel(l.resource))}
            </span>
            <button type="button" data-mgr-link-delete="${l.id}">${text("remove")}</button>
          </div>`).join("")
    : `<div class="empty">Bağlantı yoxdur</div>`;
}

function mgrTrashListMarkup(myTrash) {
  return myTrash.length
    ? myTrash.map((t) => {
        const title = t.type === "task" ? t.data.name : (t.data.project || t.data.name);
        const typeLabel = t.type === "task" ? " — tapşırıq" : t.type === "team" ? " — komanda" : " — layihə";
        return `
            <div class="resource-item">
              <span><strong>${escapeHtml(title)}</strong>${typeLabel}</span>
              <div class="mini-actions">
                <button type="button" data-mgr-trash-restore="${t.id}">${text("restore")}</button>
                <button type="button" data-mgr-trash-delete="${t.id}" class="danger">${text("deleteForever")}</button>
              </div>
            </div>`;
      }).join("")
    : `<div class="empty">Zibil qutusu boşdur</div>`;
}

// Layihəyə manager təyini üçün seçim siyahısı. Deps: appState.users, escapeHtml, text.
function managerChoiceItems(selectedIds = []) {
  const managers = appState.users.filter((user) => user.role === "manager");
  return managers.length ? managers.map((user) => `
    <label class="manager-choice">
      <input type="checkbox" name="projectManager" value="${user.id}" ${selectedIds.includes(user.id) ? "checked" : ""}>
      <span>
        <strong>${escapeHtml(user.profile?.fullName || user.username)}</strong>
        <small>${escapeHtml(user.username)}</small>
      </span>
    </label>
  `).join("") : `<div class="empty">${text("empty")}</div>`;
}

// Rol matrisi: istifadəçi rol siyahısı (renderRoleMatrix-dən). Deps: escapeHtml, roleLabel.
//   Event listener-lər (dropdown/rol dəyiş) script.js wrapper-də qalır.
function roleUserListMarkup(scopedUsers, roleOptions, roleAccent, currentUserId) {
  return `
      <div class="role-user-list">
        ${scopedUsers.map((user) => `
          <div class="role-user-row" data-uid="${user.id}">
            <div class="role-user-info">
              <strong>${escapeHtml(user.profile?.fullName || user.username)}</strong>
              <span class="muted">${escapeHtml(user.username)}</span>
            </div>
            ${user.id === currentUserId
              ? `<span class="role-chip role-chip-locked" style="--chip-color:${roleAccent[user.role] || "var(--teal)"}">
                   ${roleLabel(user.role)}
                   <small class="role-self-note">Özünüz</small>
                 </span>`
              : `<div class="role-chip-wrap" data-user-id="${user.id}">
                   <button type="button" class="role-chip role-chip-editable" style="--chip-color:${roleAccent[user.role] || "var(--teal)"}" data-user-id="${user.id}" title="Rolu dəyiş">
                     ${roleLabel(user.role)}
                     <svg class="role-chip-caret" width="10" height="6" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg>
                   </button>
                   <div class="role-chip-dropdown" hidden>
                     ${roleOptions.map((r) => `
                       <button type="button" class="role-opt ${user.role === r ? "role-opt-active" : ""}" data-set-role="${r}" style="--opt-color:${roleAccent[r] || "var(--text)"}">
                         ${roleLabel(r)}
                         ${user.role === r ? `<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2 6l3 3 5-5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>` : ""}
                       </button>
                     `).join("")}
                   </div>
                 </div>`
            }
          </div>
        `).join("")}
      </div>
    `;
}

// Rol matrisi: icazə cədvəli (arayış). Deps: roleLabel.
function permMatrixMarkup(displayRoles, roleColors, perms) {
  return `
    <details class="perm-matrix-details">
      <summary class="role-section-head perm-matrix-toggle">İcazə cədvəli</summary>
      <div class="perm-table-wrap">
        <table class="perm-table">
          <thead>
            <tr>
              <th class="perm-th-perm">İcazə</th>
              ${displayRoles.map((r) => `<th style="color:${roleColors[r]}">${roleLabel(r)}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${perms.map((p) => `
              <tr>
                <td class="perm-td-label">${p.label}</td>
                ${displayRoles.map((r) => `<td class="perm-cell ${p.roles.includes(r) ? "perm-yes" : "perm-no"}">${p.roles.includes(r) ? "✓" : "—"}</td>`).join("")}
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </details>
  `;
}

// Layihə tamamlanma faizi — tasklara görə AVTOMATİK hesablanır (əvvəllər əl ilə
// daxil edilən statik project.progress idi, ona görə heç tərpənmirdi). Məntiq:
//   • status "Bitib" → 100%
//   • task varsa → hər taskın öz progress-inin (0–100) ORTALAMASI; qismən bitmiş
//     tasklar da hesaba düşür (task "Bitib"dirsə 100 sayılır)
//   • heç task yoxdursa → əl ilə daxil edilmiş project.progress (fallback)
// Deps: accessibleTasks (scope.js).
function projectCompletion(project, projectTasks) {
  if (project.status === "Bitib") return 100;
  const tasks = projectTasks || accessibleTasks().filter((task) => task.project === project.name);
  if (tasks.length) {
    const sum = tasks.reduce((acc, task) => {
      const p = Number(task.progress);
      const val = Number.isFinite(p) ? p : (task.status === "Bitib" ? 100 : 0);
      return acc + Math.max(0, Math.min(100, val));
    }, 0);
    return Math.round(sum / tasks.length);
  }
  return Math.min(100, Math.max(0, Number(project.progress) || 0));
}

// Layihələr görünüşü: bir layihə kartı (data-prep daxil). Deps: accessibleTasks,
//   projectManagers, registerCounts (scope.js), nextGateForProject (script.js),
//   renderProjectGovernance, escapeHtml, statusClass/statusLabel/priorityClass/
//   priorityLabel (labels.js+utils.js), shortDate (format.js), text.
function projectCardMarkup(project) {
  const projectTasks = accessibleTasks().filter((task) => task.project === project.name);
  const done = projectTasks.filter((task) => task.status === "Bitib").length;
  const percent = projectCompletion(project, projectTasks);
  const managerNames = projectManagers(project).map((user) => user.profile?.fullName || user.username);
  const counts = registerCounts(project.name);
  const nextGate = nextGateForProject(project);
  const lifecycle = project.lifecycle || "Initiation";
  const chip = project.customerId ? customerLabel(project.customerId) : lifecycleLabel(lifecycle);
  const name = escapeHtml(project.name);
  // Lovable layiheler.tsx kartı: üst accent zolaq, müştəri çipi, status/prioritet,
  // irəliləyiş, tarix + komanda avatarları. Mövcud əməliyyat düymələri aşağıda qalır.
  return `
      <article class="lv-project" data-project-card style="--lv-accent:hsl(${projectHue(project.name)} 62% 42%)">
        <div class="lv-project-bar"></div>
        <div class="lv-project-top">
          <div class="lv-min">
            <span class="lv-accent-chip"><i></i>${escapeHtml(chip)}</span>
            <h3>${name}</h3>
          </div>
          <button class="lv-open" type="button" data-project-action="open" data-project="${name}" aria-label="${name} — ${text("openProject")}">${lvIcon("arrowUpRight")}</button>
        </div>
        <div class="lv-badges">
          ${lvStatusBadge(project.status)}
          ${lvPriorityBadge(project.priority)}
          <span class="lv-muted-xs">· ${projectTasks.length} task · ${done} bitmiş</span>
          ${counts.risks || counts.issues ? `<span class="lv-badge lv-warning">Risk ${counts.risks} · Issue ${counts.issues}</span>` : ""}
        </div>
        <div class="lv-progress-block">
          <div class="lv-progress-label"><span>İrəliləyiş</span><strong>${percent}%</strong></div>
          ${lvProgressBar(percent)}
        </div>
        ${renderProjectGovernance(project)}
        <div class="lv-project-foot">
          <span class="lv-date">${lvIcon("calendar")}${shortDate(project.start)} – ${shortDate(project.end)}</span>
          ${lvAvatarGroup(managerNames)}
        </div>
        <div class="lv-actions">
          ${canManageTasks() ? `<button class="lv-action" type="button" data-project-action="add-task" data-project="${name}">${lvIcon("plus")}${text("addTaskToProject")}</button>` : ""}
          ${canManageProjects() ? `<button class="lv-action" type="button" data-project-action="edit" data-project="${name}">${lvIcon("pencil")}${text("editProject")}</button>` : ""}
          ${nextGate && canApproveGovernance() ? `<button class="lv-action" type="button" data-project-action="approve-gate" data-gate="${escapeHtml(nextGate)}" data-project="${name}">${lvIcon("check")}${text("gatesWord")}: ${escapeHtml(gateLabel(nextGate))}</button>` : ""}
          ${canManageProjects() ? `<button class="lv-action" type="button" data-project-action="archive" data-project="${name}">${lvIcon("archive")}${text("archiveProject")}</button>` : ""}
          ${canManageOrgUsers() ? `<button class="lv-action lv-danger" type="button" data-project-action="delete" data-project="${name}">${lvIcon("trash")}${text("delete")}</button>` : ""}
        </div>
      </article>
    `;
}

// Task siyahısı: bir task kartı (data-prep daxil). Deps: isTaskBlocked (dependencies.js),
//   getProject/resourceLabel (lookups.js), escapeHtml, statusClass/priorityClass (utils.js),
//   statusLabel/priorityLabel (labels.js), shortDate (format.js),
//   plannedHoursForTask/actualHoursForTask (metrics.js), renderTaskRelations/
//   renderTaskCardComments/renderTaskActions, selectedTaskIds (script.js global Set), text.
function taskCardMarkup(task) {
  const blocked = isTaskBlocked(task);
  const fileCount = (task.attachments || []).length;
  const owner = resourceLabel(task.owner);
  const progress = Number(task.progress) || 0;
  const stageNo = (PROJECT_STAGES.indexOf(task.stage || "order") + 1) || 1;
  // Lovable tasklar.tsx kartı: başlıq + prioritet, status + tarix, irəliləyiş,
  // son şərh, məsul + əməliyyatlar. Seçim checkbox-u və mərhələ çipi saxlanılıb.
  return `
    <article class="lv-task ${blocked ? "is-blocked" : ""}" data-task-card-id="${escapeHtml(task.id)}">
      <label class="task-cb-wrap" title="Seç" aria-label="Seç">
        <input type="checkbox" class="task-select-cb" data-task-id="${escapeHtml(task.id)}" ${selectedTaskIds.has(task.id) ? "checked" : ""}>
      </label>
      <div class="lv-task-top">
        <h4>${escapeHtml(task.name)}</h4>
        ${lvPriorityBadge(task.priority)}
      </div>
      <div class="lv-badges">
        ${lvStatusBadge(task.status)}
        ${blocked ? `<span class="lv-badge lv-warning"><i></i>${text("blocked")}</span>` : ""}
        <span class="lv-stage" title="${text("stageProcessTitle")}">${stageNo}/${PROJECT_STAGES.length} · ${escapeHtml(stageLabel(task.stage || "order"))}</span>
        <span class="lv-muted-xs">${shortDate(task.start)} – ${shortDate(task.end)}</span>
      </div>
      ${renderTaskRelations(task)}
      <div class="lv-progress-block sm">
        <div class="lv-progress-label"><span>İrəliləyiş</span><strong>${progress}%</strong></div>
        ${lvProgressBar(progress)}
      </div>
      ${renderTaskCardComments(task)}
      <div class="lv-task-foot">
        <div class="lv-assignee">${lvAvatar(owner, 26)}<span class="lv-name">${escapeHtml(owner || text("noOwner"))}</span>
          <span class="lv-muted-xs">${plannedHoursForTask(task)}s plan · ${actualHoursForTask(task)}s fakt${fileCount ? ` · ${fileCount} fayl` : ""}</span></div>
        ${renderTaskActions(task)}
      </div>
    </article>
  `;
}

// ── renderResourceControls admin siyahı markup-ları. Deps: escapeHtml, text,
//    projectManagers/customerLabel/resourceLabel/roleLabel (lookups+script), shortDate,
//    statusLabel/priorityLabel/registerTypeLabel/registerStatusLabel/impactLabel (labels.js),
//    resourceValue/resourceTypeLabel, teamMemberOptions/managerOptions (option-builders.js),
//    canManageRegister/canChangeRegisterStatus (permissions.js), isOrgAdmin (tenant.js),
//    appState.users, currentUser. ────────────────────────────────────────────────────
function resourceProjectListMarkup(scopedProjects, scopedTasks) {
  return scopedProjects.length ? scopedProjects.map((project) => {
    const taskCount = scopedTasks.filter((task) => task.project === project.name).length;
    const managerNames = projectManagers(project).map((user) => user.username);
    const memberNames = (project.teamMemberIds || []).map(resourceLabel).filter(Boolean);
    return `
      <div class="resource-item">
        <span><strong>${escapeHtml(project.name)}</strong>${text("customer")}: ${escapeHtml(customerLabel(project.customerId))} · ${taskCount} ${text("tasks")} · ${shortDate(project.start)} - ${shortDate(project.end)} · ${statusLabel(project.status)} · ${priorityLabel(project.priority)} · ${projectCompletion(project)}%</span>
        <div class="user-actions">
          <span class="manager-summary"><strong>${text("responsibleManagers")}</strong>${escapeHtml(managerNames.join(", ") || text("noManagersSelected"))}</span>
          <span class="manager-summary"><strong>${text("projectTeamMembers")}</strong>${escapeHtml(memberNames.join(", ") || text("empty"))}</span>
          <div class="mini-actions">
            <button type="button" data-resource-action="open-project-managers" data-id="${project.id}">${text("selectManagers")}</button>
          </div>
        </div>
      </div>
    `;
  }).join("") : `<div class="empty">${text("empty")}</div>`;
}

function resourceTeamListMarkup(scopedTeams) {
  return scopedTeams.length ? scopedTeams.map((team) => {
    // Silinmiş üzvləri göstərmirik və ad ilə siyahı arasında ayırıcı qoyuruq —
    // əvvəl "helpdeskuser:9eb20b61-..." kimi bitişik xam id çıxırdı.
    const values = (team.memberIds || [])
      .map((id) => id.includes(":") ? id : resourceValue("user", id))
      .filter(resourceExists);
    const names = values.map(resourceLabel).filter(Boolean);
    return `
      <details class="user-profile-card">
        <summary><span><strong>${escapeHtml(team.name)}</strong> · ${escapeHtml(names.join(", ") || text("empty"))} (${values.length})</span></summary>
        <div class="resource-body">
          <label>
            <span>${text("newTeam")}</span>
            <input class="team-edit-name" data-team-id="${team.id}" value="${escapeHtml(team.name)}">
          </label>
          <label>
            <span>${text("teamMembers")}</span>
            <select class="team-edit-members" data-team-id="${team.id}" multiple size="5">${teamMemberOptions(values)}</select>
          </label>
          <div class="mini-actions">
            <button type="button" data-resource-action="save-team" data-id="${team.id}">${text("saveTeam")}</button>
            <button type="button" data-resource-action="delete-team" data-id="${team.id}">${text("remove")}</button>
          </div>
        </div>
      </details>
    `;
  }).join("") : `<div class="empty">${text("empty")}</div>`;
}

function resourceLinksListMarkup(scopedLinks) {
  return scopedLinks.length ? scopedLinks.map((link) => `
    <div class="resource-item">
      <span><strong>${escapeHtml(link.project)}</strong>${resourceTypeLabel(link.resource)}: ${escapeHtml(resourceLabel(link.resource))}</span>
      <button type="button" data-resource-action="delete-link" data-id="${link.id}">${text("remove")}</button>
    </div>
  `).join("") : `<div class="empty">${text("empty")}</div>`;
}

function resourceRegisterListMarkup(scopedRegisters) {
  return scopedRegisters.length ? scopedRegisters.map((item) => {
    const canMgr = canManageRegister(item);
    const canStatus = canChangeRegisterStatus(item);
    const statusCycle = { Open: "Monitoring", Monitoring: "Resolved", Resolved: "Open" };
    const statusNext = statusCycle[item.status] || "Open";
    const statusLabel = { Open: "👁 Monitor et", Monitoring: "✓ Həll et", Resolved: "↺ Yenidən aç" };
    return `
    <div class="resource-item register-item ${escapeHtml(item.type)}">
      <div class="register-main">
        <div class="register-header">
          <span class="reg-type-badge reg-${escapeHtml(item.type)}">${registerTypeLabel(item.type)}</span>
          <strong>${escapeHtml(item.title)}</strong>
          <span class="reg-project">${escapeHtml(item.project)}</span>
        </div>
        <div class="register-meta">
          ${canMgr ? `
            <label class="reg-inline-label">Status
              <select data-register-field="status" data-id="${item.id}">
                <option value="Open" ${item.status === "Open" ? "selected" : ""}>Open</option>
                <option value="Monitoring" ${item.status === "Monitoring" ? "selected" : ""}>Monitoring</option>
                <option value="Resolved" ${item.status === "Resolved" ? "selected" : ""}>Resolved</option>
              </select>
            </label>
            <label class="reg-inline-label">Impact
              <select data-register-field="impact" data-id="${item.id}">
                <option value="Low" ${item.impact === "Low" ? "selected" : ""}>Low</option>
                <option value="Medium" ${item.impact === "Medium" ? "selected" : ""}>Medium</option>
                <option value="High" ${item.impact === "High" ? "selected" : ""}>High</option>
              </select>
            </label>
            ${item.dueDate ? `<span class="reg-meta-chip">📅 ${shortDate(item.dueDate)}</span>` : ""}
            ${item.owner ? `<span class="reg-meta-chip">${escapeHtml(resourceLabel(item.owner))}</span>` : ""}
          ` : `
            <span class="reg-status-chip reg-status-${escapeHtml(item.status)}">${escapeHtml(registerStatusLabel(item.status))}</span>
            <span class="reg-impact-chip">${impactLabel(item.impact)}</span>
            ${item.dueDate ? `<span class="reg-meta-chip">📅 ${shortDate(item.dueDate)}</span>` : ""}
            ${item.owner ? `<span class="reg-meta-chip">${escapeHtml(resourceLabel(item.owner))}</span>` : ""}
          `}
        </div>
        ${canMgr
          ? `<input class="reg-mitigation-input" type="text" placeholder="Azaldıcı tədbirlər..." value="${escapeHtml(item.mitigation || "")}" data-register-field="mitigation" data-id="${item.id}">`
          : item.mitigation ? `<small class="reg-mitigation-text">${escapeHtml(item.mitigation)}</small>` : ""}
      </div>
      <div class="register-actions">
        ${canStatus ? `<button type="button" class="reg-status-btn" data-register-action="status" data-id="${item.id}" data-next="${statusNext}">${statusLabel[item.status] || "Status"}</button>` : ""}
        ${canMgr ? `<button type="button" class="danger" data-register-action="delete" data-id="${item.id}">${text("remove")}</button>` : ""}
      </div>
    </div>`;
  }).join("") : `<div class="empty">${text("empty")}</div>`;
}

function resourceUserListMarkup(scopedUsers) {
  return scopedUsers.map((user) => {
    const displayName = user.profile?.fullName || user.username;
    const initials = displayName.split(" ").slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
    return `
    <details class="user-profile-card">
      <summary data-initials="${escapeHtml(initials)}">
        <span><strong>${escapeHtml(displayName)}</strong> · ${escapeHtml(user.profile?.position || roleLabel(user.role))} · ${escapeHtml(user.username)}${user.managerId ? ` · ${escapeHtml(appState.users.find((item) => item.id === user.managerId)?.username || "")}` : ""}</span>
      </summary>
      <form class="user-profile-form" data-user-id="${user.id}">
        <label><span>${text("login")}</span><input name="username" value="${escapeHtml(user.username)}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("fullName")}</span><input name="fullName" value="${escapeHtml(user.profile?.fullName || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("fatherName")}</span><input name="fatherName" value="${escapeHtml(user.profile?.fatherName || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("email")}</span><input name="email" type="email" value="${escapeHtml(user.profile?.email || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("position")}</span><input name="position" value="${escapeHtml(user.profile?.position || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("phone")}</span><input name="phone" value="${escapeHtml(user.profile?.phone || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("address")}</span><input name="address" value="${escapeHtml(user.profile?.address || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label><span>${text("company")}</span><input name="company" value="${escapeHtml(user.profile?.company || "")}" ${isOrgAdmin() ? "" : "readonly"}></label>
        <label class="admin-only"><span>${text("manager")}</span><select name="managerId">${managerOptions(user.managerId || "")}</select></label>
        ${isOrgAdmin() && user.id !== currentUser?.id ? `
        <label><span>Rol</span>
          <select name="role">
            <option value="user" ${user.role === "user" ? "selected" : ""}>${roleLabel("user")}</option>
            <option value="rehberlik" ${user.role === "rehberlik" ? "selected" : ""}>${roleLabel("rehberlik")}</option>
            <option value="contributor" ${user.role === "contributor" ? "selected" : ""}>${roleLabel("contributor")}</option>
            <option value="viewer" ${user.role === "viewer" ? "selected" : ""}>${roleLabel("viewer")}</option>
            <option value="sponsor" ${user.role === "sponsor" ? "selected" : ""}>${roleLabel("sponsor")}</option>
            <option value="manager" ${user.role === "manager" ? "selected" : ""}>${roleLabel("manager")}</option>
            <option value="admin" ${user.role === "admin" ? "selected" : ""}>${roleLabel("admin")}</option>
          </select>
        </label>
        ` : ""}
        <div class="user-actions">
        ${user.id === currentUser?.id ? `
          <div class="password-form" data-user-id="${user.id}">
            <input type="password" name="password" placeholder="${text("newPassword")}">
            <button type="button" data-user-action="request-own-password" data-id="${user.id}">${text("requestPasswordChange")}</button>
            <input type="text" name="token" placeholder="${text("confirmationCode")}">
            <button type="button" data-user-action="confirm-own-password" data-id="${user.id}">${text("confirmPasswordChange")}</button>
          </div>
        ` : `
          <div class="password-form" data-user-id="${user.id}">
            <input type="password" name="password" placeholder="${text("newPassword")}">
            <button type="button" data-user-action="change-password" data-id="${user.id}">${text("changePassword")}</button>
          </div>
        `}
        ${user.id === currentUser?.id ? "" : `<button type="button" data-user-action="delete-user" data-id="${user.id}">${text("remove")}</button>`}
        ${isOrgAdmin() ? `<button class="primary" type="submit">${text("saveProfile")}</button>` : ""}
        </div>
      </form>
    </details>
  `;
  }).join("");
}

function resourceTrashListMarkup(scopedTrash) {
  return scopedTrash.length ? scopedTrash.map((item) => {
    const title = item.type === "task" ? item.data.name : (item.data.project || item.data.name);
    const subtitle = item.type === "task"
      ? text("deletedTask")
      : item.type === "team" ? " — komanda"
      : item.type === "projectRecord" ? text("deletedProject") : `${text("deletedProject")} - ${resourceLabel(item.data.resource)}`;
    return `
      <div class="resource-item">
        <span><strong>${escapeHtml(title)}</strong>${escapeHtml(subtitle)}</span>
        <div class="mini-actions">
          <button type="button" data-trash-action="restore" data-id="${item.id}">${text("restore")}</button>
          <button type="button" data-trash-action="delete-forever" data-id="${item.id}">${text("deleteForever")}</button>
        </div>
      </div>
    `;
  }).join("") : `<div class="empty">${text("empty")}</div>`;
}

// ── Dashboard alt-siyahı markup-ları (renderDashboard-dan). Deps: statusClass (utils.js),
//    statusLabel (labels.js), daysUntil (utils.js), escapeHtml, getProject/resourceLabel
//    (lookups.js), text. ──────────────────────────────────────────────────────────────
function statusBarsMarkup(statuses, shownTasks, total, counts) {
  return statuses.map((status) => {
    const count = shownTasks.filter((task) => task.status === status).length;
    const width = Math.round((count / total) * 100);
    return `
      <div class="status-line">
        <div class="status-line-head">
          <span class="status-dot ${statusClass(status)}"></span>
          <span class="status-name">${statusLabel(status)}</span>
          <strong class="status-count">${count}</strong>
          <span class="status-pct">${width}%</span>
        </div>
        <div class="meter thick-meter"><span class="${statusClass(status)}" style="width:${width}%"></span></div>
      </div>
    `;
  }).join("") + `
    <div class="register-badges">
      <span class="reg-badge reg-risk">Risk: ${counts.risks}</span>
      <span class="reg-badge reg-issue">Issue: ${counts.issues}</span>
      <span class="reg-badge reg-milestone">Milestone: ${counts.milestones}</span>
    </div>
  `;
}

function upcomingListMarkup(upcoming) {
  return upcoming.length ? upcoming.map((task) => {
    const days = daysUntil(task.end);
    const urgency = days < 0 ? "danger" : days <= 3 ? "warning" : "";
    const daysLabel = days < 0 ? `${Math.abs(days)} gün gecikdi` : days === 0 ? "Bu gün" : `${days} gün qaldı`;
    return `
    <button class="compact-item ${urgency}" type="button" data-open-task="${escapeHtml(task.id)}" title="${escapeHtml(task.name)}">
      <strong>${escapeHtml(task.name)}</strong>
      <div class="task-meta">
        <span>${escapeHtml(getProject(task))}</span>
        <span class="badge ${statusClass(task.status)}">${statusLabel(task.status)}</span>
        <span style="color:${urgency === 'danger' ? 'var(--red)' : urgency === 'warning' ? 'var(--amber)' : 'var(--muted)'}">${daysLabel}</span>
      </div>
    </button>
  `;}).join("") : `<div class="empty">${text("noUpcoming")}</div>`;
}

function workloadListMarkup(rows) {
  const statusMeta = {
    ahead: { color: "var(--green)", label: text("wlAhead") },
    ontrack: { color: "var(--amber)", label: text("wlOnTrack") },
    behind: { color: "var(--red)", label: text("wlBehind") }
  };
  return rows.length ? rows.map((row) => {
    const st = statusMeta[row.status] || statusMeta.ontrack;
    const sign = row.delta > 0 ? "+" : "";
    const overBudget = row.spend > 100;
    return `
    <button class="compact-item workload-item status-${row.status}" type="button" data-owner="${escapeHtml(row.owner)}" title="Tasklara bax: ${escapeHtml(resourceLabel(row.owner))}">
      <div class="workload-row">
        <strong>${escapeHtml(resourceLabel(row.owner))}</strong>
        <span class="workload-status" style="color:${st.color}">
          <span class="wl-dot" style="background:${st.color}"></span>${st.label}
          <span class="wl-delta">${sign}${row.delta}</span>
        </span>
      </div>
      <div class="workload-meters">
        <div class="wl-meter">
          <div class="wl-meter-head"><span>${text("wlSpend")}</span><span class="wl-meter-val${overBudget ? " over" : ""}">${row.spend}%</span></div>
          <div class="progress-mini"><span style="width:${Math.min(100, row.spend)}%; background:${overBudget ? "var(--red)" : "#c0872a"}"></span></div>
        </div>
        <div class="wl-meter">
          <div class="wl-meter-head"><span>${text("wlDone")}</span><span class="wl-meter-val">${row.done}%</span></div>
          <div class="progress-mini"><span style="width:${Math.min(100, row.done)}%; background:#158a70"></span></div>
        </div>
      </div>
      <div class="task-meta">
        <span>${row.count} ${text("tasks")}</span>
        <span>${text("plannedHours")}: ${row.planned} / ${row.actual}</span>
      </div>
    </button>
  `;
  }).join("") : `<div class="empty">${text("empty")}</div>`;
}
