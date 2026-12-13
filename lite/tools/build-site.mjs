#!/usr/bin/env node
/*
 * Сборка сайта для хостинга (Vercel запускает её сам при каждом пуше — см. vercel.json).
 *
 *   npm run build        (то же: node lite/tools/build-site.mjs)
 *
 * 0. Докачивает эмодзи Telegram в app/public/tg (app/scripts/tg-emoji.mjs) — не вышло, сборка всё равно идёт
 * 1. Собирает app (React) — npm run build в папке app/
 * 2. Складывает всё в _site/:
 *      lite/   — лёгкая версия вместе с data/, assets/, fonts/ (без tools/ и tests/)
 *      app/    — собранный app (из app/dist)
 *      index.html — перекидывает на /lite/ (на Vercel то же делает redirect в vercel.json)
 *
 * Пакеты для app ставятся заранее: npm ci --prefix app (Vercel делает это в installCommand).
 * SKIP_APP_BUILD=1 — не собирать app заново, взять готовый app/dist.
 */
import { cpSync, existsSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(LITE, "..");
const APP = path.join(REPO, "app");
const OUT = path.join(REPO, "_site");

if (!process.env.SKIP_APP_BUILD && !process.env.SKIP_EMOJI) {
   console.log("→ Эмодзи Telegram…");
   try {
      execSync("node scripts/tg-emoji.mjs", { cwd: APP, stdio: "inherit", timeout: 180000 });
   } catch (error) {
      console.warn("! Эмодзи Telegram не обновились:", error.message);
   }
}

if (!process.env.SKIP_APP_BUILD) {
   console.log("→ Собираю app…");
   execSync("npm run build", {
      cwd: APP,
      stdio: "inherit",
      env: {
         ...process.env,
         // Общие картинки и шрифты app берёт из /lite/, ссылка «Лёгкая версия» — тоже туда
         VITE_SHARED_URL: process.env.VITE_SHARED_URL || "/lite/",
         VITE_LEGACY_URL: process.env.VITE_LEGACY_URL || "/lite/",
      },
   });
}

const dist = path.join(APP, "dist");
if (!existsSync(path.join(dist, "index.html"))) {
   console.error("Нет app/dist/index.html — сборка app не получилась.");
   process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// lite целиком, кроме скриптов для компьютера и тестов (и скрытых файлов вроде .env)
cpSync(LITE, path.join(OUT, "lite"), {
   recursive: true,
   filter: (source) => {
      const relative = path.relative(LITE, source);
      if (!relative) return true;
      const parts = relative.split(path.sep);
      return !["tools", "tests", "node_modules"].includes(parts[0]) && !parts.some((part) => part.startsWith("."));
   },
});
cpSync(dist, path.join(OUT, "app"), { recursive: true });

// Корень: на lite, с сохранением #адреса (старые ссылки /#streams/…, /#auction)
writeFileSync(
   path.join(OUT, "index.html"),
   `<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>Жмилевский.РФ</title>
<link rel="icon" href="/lite/favicon.svg" type="image/svg+xml">
<script>location.replace("/lite/" + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0; url=/lite/"></head>
<body style="background:#000"><a href="/lite/" style="color:#fff">Жмилевский.РФ</a></body></html>
`
);

console.log("Готово: _site/ (/ → /lite/, /cat → каталог, /app/ → React-версия)");
