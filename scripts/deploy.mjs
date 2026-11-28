#!/usr/bin/env node
// Project Manager — avtomatik deploy + cache-bust.
// Problem: index.html-də ?v= stampları əl ilə dəyişdirilirdi, unudulanda
// deploy sonrası köhnə JS keşdən gəlirdi (bir neçə Ctrl+Shift+R lazım olurdu).
// Bu script HƏR deploy-da: (1) JS validasiya, (2) təzə stamp, (3) sw CACHE bump,
// (4) wrangler deploy. Beləliklə istifadəçilər həmişə təzə versiyanı alır.
//
// İstifadə:
//   node scripts/deploy.mjs            → stamp + sw bump + wrangler deploy
//   node scripts/deploy.mjs --no-publish → yalnız stampla (deploy etmə)

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const noPublish = process.argv.includes("--no-publish");

function sh(cmd, opts = {}) {
  return execSync(cmd, { cwd: ROOT, stdio: "pipe", encoding: "utf8", ...opts });
}

// 1) JS validasiya (deploy≠işləyir — əvvəlcə syntax yoxla)
console.log("① JS syntax yoxlanır…");
const jsFiles = ["script.js"]; // server.js = 1.69 backend, Cloudflare-ə deploy olunmur
for (const f of readdirSync(join(ROOT, "modules"))) {
  if (f.endsWith(".js")) jsFiles.push(join("modules", f));
}
for (const f of jsFiles) {
  try {
    sh(`node --check "${f}"`);
  } catch (e) {
    console.error(`   ✗ syntax xətası: ${f}\n${e.stdout || ""}${e.stderr || ""}`);
    process.exit(1);
  }
}
console.log(`   ✓ ${jsFiles.length} fayl OK`);

// 1b) Bundle qur (#4) — 27 modul + script.js → app.bundle.js, sonra yoxla
console.log("①b app.bundle.js qurulur…");
const { buildBundle } = await import("./build.mjs");
const b = buildBundle();
try {
  sh(`node --check app.bundle.js`);
} catch (e) {
  console.error(`   ✗ bundle syntax xətası\n${e.stdout || ""}${e.stderr || ""}`);
  process.exit(1);
}
console.log(`   ✓ app.bundle.js — ${b.files} fayl, ${(b.bytes / 1024).toFixed(0)}KB`);

// 2) Təzə stamp (unikal, hər deploy-da dəyişir)
let gitShort = "nogit";
try { gitShort = sh("git rev-parse --short HEAD").trim(); } catch {}
const dateCompact = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
const stamp = `${dateCompact}-${gitShort}`;

// 3) index.html — bütün ?v= stamplarını təzələ
const idxPath = join(ROOT, "index.html");
let idx = readFileSync(idxPath, "utf8");
const before = (idx.match(/\?v=[^"'\s>]+/g) || []).length;
idx = idx.replace(/\?v=[^"'\s>]+/g, `?v=${stamp}`);
writeFileSync(idxPath, idx);
console.log(`② index.html: ${before} stamp → ?v=${stamp}`);

// 4) sw.js CACHE bump (pm-vNN → pm-v(N+1))
const swPath = join(ROOT, "sw.js");
let sw = readFileSync(swPath, "utf8");
const m = sw.match(/pm-v(\d+)/);
const nextN = m ? Number(m[1]) + 1 : 1;
const newCache = `pm-v${nextN}`;
sw = sw.replace(/pm-v\d+/g, newCache);
writeFileSync(swPath, sw);
console.log(`③ sw.js CACHE → ${newCache}`);

// 5) Deploy
if (noPublish) {
  console.log("④ --no-publish: wrangler deploy ATLANDI. Stamplar yeniləndi.");
  process.exit(0);
}
console.log("④ wrangler deploy…");
try {
  const out = sh("npx wrangler deploy", { stdio: "inherit" });
} catch (e) {
  console.error("   ✗ deploy uğursuz:", e.message);
  process.exit(1);
}
console.log(`\n✅ Deploy hazır — stamp ${stamp}, cache ${newCache}`);
console.log("   İş kompüterində artıq bir Ctrl+Shift+R kifayətdir.");
