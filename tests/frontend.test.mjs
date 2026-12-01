// Unit tests for the frontend calculation modules (no DOM, no network).
// Classic-script modules are loaded into one shared vm context, the same way
// the browser shares their globals.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODULES = ["modules/utils.js", "modules/format.js", "modules/metrics.js", "modules/dependencies.js"];

// Pulls one top-level function out of script.js (it cannot be loaded whole without a DOM).
function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `function ${name} not found`);
  let depth = 0;
  for (let i = source.indexOf("{", start); i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unterminated function ${name}`);
}

function loadContext() {
  const context = vm.createContext({
    console,
    appState: { tasks: [], projects: [] },
    appSettings: { capacityHours: 40 },
    currentLanguage: "az",
    translations: { az: { locale: "az-AZ" } },
    text: (key) => key,
    addNotification: () => {},
    recordAudit: () => {}
  });
  const code = MODULES.map((file) => readFileSync(join(root, file), "utf8")).join("\n;\n")
    + "\n;\n" + extractFunction(readFileSync(join(root, "script.js"), "utf8"), "stateFingerprint");
  vm.runInContext(code, context, { filename: "frontend-modules.js" });
  return context;
}

const ctx = loadContext();
const iso = (d) => d.toISOString().slice(0, 10);
const daysFromToday = (n) => iso(new Date(Date.now() + n * 86400000));

test("workingDaysBetween counts Monday–Friday only, both ends included", () => {
  assert.equal(ctx.workingDaysBetween("2026-11-30", "2026-12-06"), 5); // Mon..Sun
  assert.equal(ctx.workingDaysBetween("2026-12-05", "2026-12-06"), 0); // Sat..Sun
  assert.equal(ctx.workingDaysBetween("2026-12-06", "2026-11-30"), 0); // reversed
  assert.equal(ctx.workingDaysBetween("", "2026-11-30"), 0);
});

test("daily hours follow weekly capacity", () => {
  ctx.appSettings.capacityHours = 30;
  assert.equal(ctx.dailyWorkHours(), 6);
  ctx.appSettings.capacityHours = 40;
  assert.equal(ctx.dailyWorkHours(), 8);
});

test("planned hours come from working days unless typed by hand", () => {
  const task = { start: "2026-11-30", end: "2026-12-04" };
  assert.equal(ctx.plannedHoursForTask(task), 40);
  assert.equal(ctx.plannedHoursForTask({ ...task, plannedHours: 12 }), 12);
});

test("actual hours of an overdue open task stop at its end date", () => {
  const task = { start: "2026-01-05", end: "2026-01-09", status: "Davam edir" };
  assert.equal(ctx.actualHoursForTask(task), 40); // not growing until today
});

test("actual hours of a finished task stop at completion", () => {
  const task = { start: "2026-01-05", end: "2026-01-30", status: "Bitib", completedAt: "2026-01-06T10:00:00Z" };
  assert.equal(ctx.actualHoursForTask(task), 16);
});

test("actual hours are zero before the start and time entries win", () => {
  assert.equal(ctx.actualHoursForTask({ start: daysFromToday(30), end: daysFromToday(40), status: "Plan" }), 0);
  assert.equal(ctx.actualHoursForTask({ start: "2026-01-05", end: "2026-01-09", timeEntries: [{ hours: 1.5 }, { hours: 2 }] }), 3.5);
});

test("dependencies block only planned tasks with unfinished predecessors", () => {
  ctx.appState.tasks = [
    { id: "a", name: "A", status: "Davam edir" },
    { id: "b", name: "B", status: "Plan", dependencyIds: ["a"] },
    { id: "c", name: "C", status: "Plan", dependencyIds: ["d"] },
    { id: "d", name: "D", status: "Bitib" }
  ];
  assert.equal(ctx.isTaskBlocked(ctx.appState.tasks[1]), true);
  assert.equal(ctx.isTaskBlocked(ctx.appState.tasks[2]), false);
  assert.equal(ctx.canStartTask(ctx.appState.tasks[1]), false);
});

test("dependency cycles are detected", () => {
  ctx.appState.tasks = [
    { id: "a", dependencyIds: ["b"] },
    { id: "b", dependencyIds: ["c"] },
    { id: "c", dependencyIds: [] }
  ];
  assert.equal(ctx.dependencyCreatesCycle("c", ["a"]), true);
  assert.equal(ctx.dependencyCreatesCycle("c", []), false);
  assert.equal(ctx.dependencyCreatesCycle("", ["a"]), false);
});

test("escapeHtml neutralises markup", () => {
  assert.equal(ctx.escapeHtml(`<img src=x onerror="a">&'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#039;");
});

test("state fingerprint ignores only the export timestamp", () => {
  const a = { exportedAt: "2026-12-01T10:00:00Z", tasks: [{ id: 1 }] };
  const b = { exportedAt: "2026-12-01T11:00:00Z", tasks: [{ id: 1 }] };
  const c = { exportedAt: "2026-12-01T11:00:00Z", tasks: [{ id: 2 }] };
  assert.equal(ctx.stateFingerprint(a), ctx.stateFingerprint(b));
  assert.notEqual(ctx.stateFingerprint(a), ctx.stateFingerprint(c));
});
