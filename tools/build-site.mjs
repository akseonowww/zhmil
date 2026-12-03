#!/usr/bin/env node
/*
 * Сборка сайта для хостинга (Vercel запускает её сам при каждом пуше — см. vercel.json).
 *
 *   node tools/build-site.mjs
 *
 * 1. Собирает app (React) — npm run build в папке app/
 * 2. Складывает всё в _site/:
 *      index.html, favicon.svg, lite/, data/, assets/, fonts/   — как в репозитории
 *      app/                                                      — собранный app (из app/dist)
 *    Получается: / → lite, /app/ → React-версия.
 *
 * Пакеты для app ставятся заранее: npm ci --prefix app (Vercel делает это в installCommand).
 * SKIP_APP_BUILD=1 — не собирать app заново, взять готовый app/dist.
 */
import { cpSync, existsSync, rmSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "_site");

if (!process.env.SKIP_APP_BUILD) {
   console.log("→ Собираю app…");
   execSync("npm run build", {
      cwd: path.join(ROOT, "app"),
      stdio: "inherit",
      env: {
         ...process.env,
         // app лежит в /app/, значит общие assets/ и fonts/ — на уровень выше, а lite — в /lite/
         VITE_SHARED_URL: process.env.VITE_SHARED_URL || "../",
         VITE_LEGACY_URL: process.env.VITE_LEGACY_URL || "../lite/",
      },
   });
}

const dist = path.join(ROOT, "app", "dist");
if (!existsSync(path.join(dist, "index.html"))) {
   console.error("Нет app/dist/index.html — сборка app не получилась.");
   process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const item of ["index.html", "favicon.svg", "lite", "data", "assets", "fonts"]) {
   const from = path.join(ROOT, item);
   if (existsSync(from)) cpSync(from, path.join(OUT, item), { recursive: true });
   else console.warn(`  ! нет ${item} — пропускаю`);
}
cpSync(dist, path.join(OUT, "app"), { recursive: true });

console.log("Готово: _site/ (/ → lite, /app/ → React-версия)");
