#!/usr/bin/env node
// Project Manager — bundle builder (#4 refaktoru).
// 27 klassik modul + script.js ciddi sıra ilə qlobal scope paylaşır.
// Bu script onları TƏK app.bundle.js-ə BİRLƏŞDİRİR (minify YOX — qlobal
// adları qorumaq üçün; esbuild --bundle/--minify IIFE-yə salıb scope-u pozardı).
// Nəticə: 28 request → 1. Fayllar dev üçün ayrı qalır, bundle build-də yaranır.
//
// İstifadə: node scripts/build.mjs   (deploy.mjs bunu avtomatik çağırır)

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Kanonik sıra — index.html-dəki klassik <script> ardıcıllığı ilə EYNİ olmalıdır.
// supabase-config.js (CDN global-a bağlı) və motion.js (ES module) bundle-dan
// KƏNARDA qalır — onlar index.html-də ayrıca yüklənir.
export const BUNDLE_ORDER = [
  "modules/state.js",
  "modules/translations.js",
  "modules/ids.js",
  "modules/crypto.js",
  "modules/seed-data.js",
  "modules/utils.js",
  "modules/labels.js",
  "modules/format.js",
  "modules/normalize.js",
  "modules/storage.js",
  "modules/realtime-client.js",
  "modules/tenant.js",
  "modules/scope.js",
  "modules/dependencies.js",
  "modules/notifications.js",
  "modules/company.js",
  "modules/governance.js",
  "modules/permissions.js",
  "modules/project-crud.js",
  "modules/metrics.js",
  "modules/lookups.js",
  "modules/option-builders.js",
  "modules/lovable-ui.js",
  "modules/render-markup.js",
  "modules/dashboard-2027.js",
  "modules/onboarding.js",
  "modules/project-chat.js",
  "modules/hero-signal-field.js",
  "modules/glide-reveal.js",
  "script.js",
];

export function buildBundle() {
  const parts = [
    "/* Project Manager — app.bundle.js (avtomatik yaradılıb, ƏL İLƏ REDAKTƏ ETMƏ) */",
    "/* Mənbə fayllar: modules/*.js + script.js — dəyişiklik onlarda edilir, sonra `npm run build` */",
  ];
  for (const rel of BUNDLE_ORDER) {
    const src = readFileSync(join(ROOT, rel), "utf8");
    parts.push(`\n/* ==================== ${rel} ==================== */`);
    parts.push(src);
    parts.push(";"); // ASI qoruması — fayllar arası təhlükəsiz ayırıcı
  }
  const out = parts.join("\n");
  writeFileSync(join(ROOT, "app.bundle.js"), out);
  return { files: BUNDLE_ORDER.length, bytes: Buffer.byteLength(out) };
}

// Birbaşa çağırıldıqda işə düş
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = buildBundle();
  console.log(`✓ app.bundle.js yaradıldı — ${r.files} fayl, ${(r.bytes / 1024).toFixed(0)}KB`);
}
