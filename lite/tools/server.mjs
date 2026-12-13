#!/usr/bin/env node
/*
 * Один запуск — весь сайт на твоём компьютере:
 *
 *   npm start                (в корне репозитория; то же: node lite/tools/server.mjs)
 *
 *   http://localhost:3133/lite/     лёгкая версия   (/ ведёт сюда же)
 *   http://localhost:3133/cat       каталог Жмиля, /cat/@2txt — каталог Тохи
 *   http://localhost:3133/app/      React-версия — живая: правишь app/src, страница обновляется сама
 *   /api/vote                       живые числа голосования (ключи TG_* из .env)
 *   /api/kp-search?q=пацаны         поиск на Кинопоиске для аукциона («Где смотреть») — ключ KP_TOKEN остаётся
 *                                   на компьютере, в браузер не попадает
 *   /api/sheet                      забрать правки из Google Таблицы (SHEET_URL в .env) без перезапуска
 *   /api/schedule     (POST)        график стримов из календаря на сайте (кнопка ✎, только здесь) → lite/data/config.js
 *   /api/sheet-push   (POST)        правки с сайта (база /app/base, «Править» в карточке) → в Google Таблицу через
 *                                   Apps Script (SHEET_SYNC_URL и SHEET_SYNC_SECRET в .env, скрипт — lite/tools/sheet-sync.gs),
 *                                   потом забирает таблицу обратно и пересобирает данные app
 *
 * Что делает при запуске:
 *   — сам ставит пакеты для app, если их нет или добавились новые (npm install в папке app, нужен интернет);
 *   — если lite/data поменялись (новые записи, постеры), пересобирает данные app без интернета
 *     (npm run sync:offline) — app показывает то же, что lite;
 *   — если в .env есть SHEET_URL, скачивает каталог из Google Таблицы (как npm run sheet);
 *   — поднимает Vite внутри этого же сервера (адрес /app/);
 *   — если в .env есть KP_TOKEN, в фоне ищет на Кинопоиске обложки новых тайтлов (как npm run kp)
 *     и потом пересобирает данные app — обнови страницу, и постеры появятся. Выключить: --no-kp.
 * Без пакетов app (или с флагом --no-app) /app/ берётся из готовой сборки app/dist, если она есть.
 *
 * Порт меняется в .env (PORT). С телефона в той же Wi-Fi сети — адрес «В сети» из консоли.
 * Если открыть lite/index.html двойным кликом (как файл), VK пишет «Видео недоступно» — поэтому сервер.
 */
import http from "node:http";
import os from "node:os";
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, REPO, loadEnv } from "./env.mjs";
import { readPoll } from "./vote.mjs";

const env = loadEnv();
const PORT = Number(env.PORT) || 3133;
const VOTE_CACHE_MS = 30 * 1000;
const APP = path.join(REPO, "app");
const APP_DIST = path.join(APP, "dist");
const args = process.argv.slice(2);
const wantApp = !args.includes("--no-app") && existsSync(path.join(APP, "package.json"));

const TYPES = {
   ".html": "text/html; charset=utf-8",
   ".css": "text/css; charset=utf-8",
   ".js": "text/javascript; charset=utf-8",
   ".mjs": "text/javascript; charset=utf-8",
   ".json": "application/json; charset=utf-8",
   ".csv": "text/csv; charset=utf-8",
   ".txt": "text/plain; charset=utf-8",
   ".svg": "image/svg+xml",
   ".png": "image/png",
   ".jpg": "image/jpeg",
   ".jpeg": "image/jpeg",
   ".gif": "image/gif",
   ".webp": "image/webp",
   ".avif": "image/avif",
   ".mp4": "video/mp4",
   ".webm": "video/webm",
   ".ttf": "font/ttf",
   ".otf": "font/otf",
   ".woff2": "font/woff2",
   ".ico": "image/x-icon",
};

let vote = null; // { time, body, status }

const server = http.createServer((req, res) => {
   handle(req, res).catch((error) => {
      console.error(error);
      if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Ошибка сервера");
   });
});

// Google Таблица с каталогом (SHEET_URL в .env): правки — до сборки данных app
if (env.SHEET_URL || env.SHEET_CSV_URL) pullSheet();

const vite = wantApp ? await startApp(server) : null;

server.on("error", (error) => {
   if (error.code === "EADDRINUSE") {
      console.error(`Порт ${PORT} занят — сайт уже запущен в другом окне? Закрой его или поменяй PORT в .env.`);
   } else {
      console.error(error);
   }
   process.exit(1);
});

server.listen(PORT, () => {
   const local = `http://localhost:${PORT}`;
   const lan = Object.values(os.networkInterfaces())
      .flat()
      .find((i) => i && i.family === "IPv4" && !i.internal);
   const hasDist = existsSync(path.join(APP_DIST, "index.html"));
   const appState = vite
      ? "живой, правки в app/src видны сразу"
      : hasDist
        ? "готовая сборка app/dist"
        : wantApp
          ? "не запущен — см. сообщение выше"
          : "выключен (--no-app)";
   console.log("");
   console.log("  Жмилевский.РФ");
   console.log(`  lite   ${local}/lite/      каталог: ${local}/cat   Тоха: ${local}/cat/@2txt`);
   console.log(`  app    ${local}/app/       (${appState})`);
   if (lan) console.log(`  В сети http://${lan.address}:${PORT}/lite/  — открой с телефона в той же Wi-Fi`);
   console.log(env.TG_BOT_TOKEN ? "  Числа голосования: /api/vote" : "  Числа голосования выключены — нет TG_BOT_TOKEN в .env");
   console.log(
      env.KP_TOKEN && !args.includes("--no-kp")
         ? "  Обложки: ищу на Кинопоиске в фоне (KP_TOKEN из .env)"
         : "  Обложки Кинопоиска не ищу — нет KP_TOKEN в .env (бот @poiskkinodev_bot)"
   );
   console.log("  Остановить — Ctrl+C\n");
   if (env.KP_TOKEN && !args.includes("--no-kp")) fetchPosters();
});

for (const signal of ["SIGINT", "SIGTERM"]) {
   process.on(signal, async () => {
      if (kpRunning) kpRunning.kill();
      if (vite) await vite.close().catch(() => {});
      process.exit(0);
   });
}

// ---------------- адреса ----------------

async function handle(req, res) {
   const url = new URL(req.url, "http://localhost");
   let pathname;
   try {
      pathname = decodeURIComponent(url.pathname);
   } catch {
      return send(res, 400, "Плохой адрес");
   }

   if (pathname === "/api/vote") return sendVote(res);
   if (pathname === "/api/kp-search") return sendKpSearch(res, url.searchParams.get("q") || "");
   if (pathname === "/api/sheet") return sendSheet(res);
   if (pathname === "/api/sheet-push") return pushSheet(req, res);
   if (pathname === "/api/schedule") return saveSchedule(req, res);

   // Корень → lite. #адрес браузер сохранит сам (старые ссылки /#streams/…, /#auction)
   if (pathname === "/" || pathname === "/index.html" || pathname === "/lite") return redirect(res, "/lite/" + url.search);
   if (pathname === "/app") return redirect(res, "/app/" + url.search);

   // Каталоги стримеров: /cat — Жмиль, /cat/@2txt — Тоха… — та же страница lite (как на Vercel, см. vercel.json)
   if (/^\/cat(\/|$)/.test(pathname)) return sendFile(req, res, path.join(ROOT, "index.html"));

   if (pathname.startsWith("/app/")) {
      if (vite) return vite.middlewares(req, res, () => send(res, 404, "Нет такого файла"));
      return sendStatic(req, res, APP_DIST, pathname.slice("/app/".length), true);
   }

   if (pathname.startsWith("/lite/")) return sendStatic(req, res, ROOT, pathname.slice("/lite/".length));
   if (pathname === "/favicon.ico" || pathname === "/favicon.svg") return sendFile(req, res, path.join(ROOT, "favicon.svg"));

   send(res, 404, "Нет такого адреса. Сайт: /lite/, /cat, /app/");
}

// Файл из папки dir. Скрытые файлы (.env и т. п.) и выход из папки — нельзя.
// spa: неизвестный адрес внутри app отдаёт его index.html
async function sendStatic(req, res, dir, relative, spa = false) {
   if (relative.split("/").some((part) => part.startsWith("."))) return send(res, 403, "Нельзя");
   let file = path.normalize(path.join(dir, relative));
   if (file !== dir && !file.startsWith(dir + path.sep)) return send(res, 403, "Нельзя");
   if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
   if (!existsSync(file)) {
      if (spa && existsSync(path.join(dir, "index.html")) && !path.extname(relative)) file = path.join(dir, "index.html");
      else if (spa && !existsSync(dir)) return sendAppMissing(res);
      else return send(res, 404, "Нет такого файла");
   }
   return sendFile(req, res, file);
}

// Отдаём файл потоком; видео — кусками (Range), чтобы работала перемотка
function sendFile(req, res, file) {
   const size = statSync(file).size;
   const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
   const headers = { "Content-Type": type, "Cache-Control": "no-cache", "Accept-Ranges": "bytes" };
   const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
   if (range && size > 0) {
      let start = range[1] === "" ? size - Number(range[2]) : Number(range[1]);
      let end = range[1] !== "" && range[2] !== "" ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(end, size - 1);
      if (start > end) {
         res.writeHead(416, { "Content-Range": `bytes */${size}` });
         return res.end();
      }
      res.writeHead(206, { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
      if (req.method === "HEAD") return res.end();
      return createReadStream(file, { start, end }).pipe(res);
   }
   res.writeHead(200, { ...headers, "Content-Length": size });
   if (req.method === "HEAD") return res.end();
   createReadStream(file).pipe(res);
}

// Поиск на Кинопоиске для аукциона: [{ kp, name, year, type, poster }]
async function sendKpSearch(res, query) {
   const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
   };
   if (!env.KP_TOKEN) return json(404, { error: "Нет KP_TOKEN в .env" });
   if (!query.trim()) return json(200, { docs: [] });
   try {
      const api = env.KP_API || "https://api.poiskkino.dev/v1.5/movie/search";
      const response = await fetch(api + "?page=1&limit=8&query=" + encodeURIComponent(query.trim()), { headers: { "X-API-KEY": env.KP_TOKEN, accept: "application/json" } });
      if (!response.ok) return json(response.status, { error: "Кинопоиск ответил " + response.status });
      const docs = ((await response.json()).docs || []).map((d) => ({
         kp: d.id,
         name: d.name || d.alternativeName || d.enName || "",
         year: d.year || null,
         type: d.type || "",
         poster: (d.poster && (d.poster.previewUrl || d.poster.url)) || null,
      }));
      json(200, { docs });
   } catch (error) {
      json(502, { error: "Кинопоиск не отвечает: " + error.message });
   }
}

function send(res, status, text) {
   res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
   res.end(text);
}

function redirect(res, location) {
   res.writeHead(302, { Location: location });
   res.end();
}

function sendAppMissing(res) {
   res.writeHead(503, { "Content-Type": "text/html; charset=utf-8" });
   res.end(
      '<body style="background:#000;color:#eee;font:18px/1.6 Arial,sans-serif;max-width:640px;margin:10vh auto;padding:0 24px">' +
         "<h1>app ещё не готов</h1><p>Пакеты для React-версии не поставились. В корне репозитория выполни " +
         "<code>npm install --prefix app</code> и запусти <code>npm start</code> ещё раз.</p>" +
         '<p><a style="color:#fe0000" href="/lite/">Открыть лёгкую версию</a></p></body>'
   );
}

async function sendVote(res) {
   if (!vote || Date.now() - vote.time > VOTE_CACHE_MS) {
      try {
         vote = { time: Date.now(), status: 200, body: JSON.stringify(await readPoll(env)) };
      } catch (e) {
         vote = { time: Date.now(), status: 502, body: JSON.stringify({ error: e.message }) };
      }
   }
   res.writeHead(vote.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
   res.end(vote.body);
}

// ---------------- обложки Кинопоиска ----------------

// То же, что npm run kp, но в фоне: сайт уже работает, а обложки докачиваются.
// Найденное сразу пишется в lite/data/posters.js и lite/assets/posters/ — lite видит их после обновления страницы,
// ---------------- Google Таблица ----------------

// Скачать таблицу → lite/data/sheet.js (lite/tools/sheet.mjs). Не скачалась — остаётся прошлая копия
function pullSheet() {
   const result = spawnSync(process.execPath, [path.join(ROOT, "tools", "sheet.mjs")], { cwd: REPO, stdio: "inherit", timeout: 90 * 1000 });
   if (result.status !== 0) console.warn("! Google Таблица не прочиталась — каталог из прошлой копии (lite/data/sheet.js).");
   return result.status === 0;
}

// /api/sheet: забрать правки и пересобрать данные app — потом обнови страницу
function sendSheet(res) {
   if (!env.SHEET_URL && !env.SHEET_CSV_URL) return send(res, 400, "Нет SHEET_URL в .env — впиши ссылку на Google Таблицу и перезапусти npm start.");
   console.log("Google Таблица: забираю правки…");
   const ok = pullSheet();
   if (vite) syncAppData();
   send(res, ok ? 200 : 502, ok ? "Готово: правки из таблицы забраны. Обнови страницу сайта." : "Таблица не скачалась — подробности в окне npm start.");
}

// /api/sheet-push: правки с сайта → Apps Script → таблица; затем забрать таблицу и пересобрать данные app
async function pushSheet(req, res) {
   const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
   };
   if (req.method !== "POST") return json(405, { ok: false, error: "Нужен POST" });
   if (!env.SHEET_SYNC_URL) return json(404, { ok: false, needSetup: true, error: "Нет SHEET_SYNC_URL в .env — подключи Apps Script (lite/tools/sheet-sync.gs) или впиши адрес в базе на сайте." });
   let body;
   try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
   } catch {
      return json(400, { ok: false, error: "Плохой JSON" });
   }
   try {
      const response = await fetch(env.SHEET_SYNC_URL, {
         method: "POST",
         headers: { "Content-Type": "text/plain;charset=utf-8" },
         body: JSON.stringify({ updates: body.updates || [], appends: body.appends || [], secret: env.SHEET_SYNC_SECRET || "" }),
         redirect: "follow",
      });
      const result = await readAppsScript(response);
      if (!result.ok) return json(502, { ok: false, error: result.error || "Таблица не приняла правки" });
      console.log(`Google Таблица: записал правки с сайта (ячеек: ${result.updated || 0}, новых строк: ${(result.appended || []).length}) — забираю обратно…`);
      const pulled = (env.SHEET_URL || env.SHEET_CSV_URL) && pullSheet();
      if (pulled && vite) syncAppData();
      json(200, { ...result, ok: true, pulled: Boolean(pulled) });
   } catch (error) {
      json(502, { ok: false, error: "Apps Script не ответил: " + error.message });
   }
}

// /api/schedule: { startHour, startMinute, endHour, endMinute, weekdays, timezone } → блок schedule в lite/data/config.js
async function saveSchedule(req, res) {
   const json = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
   };
   if (req.method !== "POST") return json(405, { ok: false, error: "Нужен POST" });
   let body;
   try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
   } catch {
      return json(400, { ok: false, error: "Плохой JSON" });
   }
   const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
   const values = [int(body.startHour, 23), int(body.startMinute, 59), int(body.endHour, 23), int(body.endMinute, 59)];
   const weekdays = Array.isArray(body.weekdays) ? [...new Set(body.weekdays.filter((d) => int(d, 6) !== null))] : [];
   if (values.includes(null) || !weekdays.length) return json(400, { ok: false, error: "Нужны время (ЧЧ:ММ) и хотя бы один день" });
   const timezone = /^[A-Za-z_]+\/[A-Za-z_]+$/.test(body.timezone || "") ? body.timezone : "Europe/Moscow";
   const file = path.join(ROOT, "data", "config.js");
   const text = readFileSync(file, "utf8");
   const eol = text.includes("\r\n") ? "\r\n" : "\n";
   const block = ["schedule: {", `      startHour: ${values[0]},`, `      startMinute: ${values[1]},`, `      endHour: ${values[2]},`, `      endMinute: ${values[3]},`, `      weekdays: [${weekdays.join(", ")}],`, `      timezone: "${timezone}",`, "   },"].join(eol);
   const next = text.replace(/schedule:\s*\{[^}]*\},/, block);
   if (next === text && !/schedule:\s*\{/.test(text)) return json(500, { ok: false, error: "В lite/data/config.js не нашёлся блок schedule" });
   writeFileSync(file, next);
   console.log(`График стримов: ${weekdays.join(",")} ${values[0]}:${String(values[1]).padStart(2, "0")}–${values[2]}:${String(values[3]).padStart(2, "0")} → lite/data/config.js`);
   if (vite) syncAppData();
   json(200, { ok: true });
}

/*
 * Ответ Apps Script → { ok, … }. Вместо JSON Google иногда отдаёт HTML-страницу (вход в аккаунт, «нет доступа»,
 * ошибка в скрипте) — тогда не падаем на JSON.parse, а объясняем, что поправить.
 */
async function readAppsScript(response) {
   const text = await response.text();
   const type = response.headers.get("content-type") || "";
   if (!/json/i.test(type) && /^\s*</.test(text)) {
      const title = (text.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
      const error = (text.match(/(?:TypeError|ReferenceError|Exception|Ошибка)[^<]{0,200}/) || [])[0] || "";
      return {
         ok: false,
         error:
            `Apps Script вернул страницу вместо данных (HTTP ${response.status}${title ? ", «" + title.trim() + "»" : ""}). ` +
            (error
               ? "Ошибка в скрипте: " + error.trim()
               : "Проверь развёртывание: «Веб-приложение», доступ «Все», адрес заканчивается на /exec; после правки кода — «Новое развёртывание»."),
      };
   }
   if (!response.ok && !text) return { ok: false, error: `Apps Script ответил HTTP ${response.status}` };
   try {
      return JSON.parse(text);
   } catch {
      return { ok: false, error: `Apps Script ответил не JSON (HTTP ${response.status}): ${text.slice(0, 120)}` };
   }
}

// app — после пересборки данных в конце. На лимите API (200 запросов в сутки) остановится и продолжит при следующем запуске.
let kpRunning = null;
function fetchPosters() {
   if (kpRunning) return;
   const child = spawn(process.execPath, [path.join(ROOT, "tools", "kp.mjs")], { cwd: REPO, stdio: ["ignore", "pipe", "pipe"] });
   kpRunning = child;
   let found = 0;
   const print = (chunk, warn) => {
      for (const line of String(chunk).split(/\r?\n/)) {
         if (!line.trim()) continue;
         if (/^\s*\d+\. .+ → /.test(line)) {
            if (!/не нашлось/.test(line)) found++;
            continue; // по строке на тайтл — слишком много для общего окна
         }
         (warn ? console.warn : console.log)("  [Кинопоиск] " + line.trim());
      }
   };
   child.stdout.on("data", (chunk) => print(chunk, false));
   child.stderr.on("data", (chunk) => print(chunk, true));
   const tick = setInterval(() => {
      if (found) console.log(`  [Кинопоиск] найдено обложек: ${found} — обнови страницу, чтобы увидеть`);
   }, 60 * 1000);
   child.on("close", () => {
      clearInterval(tick);
      kpRunning = null;
      if (vite) syncAppData();
      if (found) console.log("  [Кинопоиск] обложки готовы — обнови страницу (и lite, и app)");
   });
}

// ---------------- app (React) ----------------

// Пакеты → данные → Vite. Если что-то не вышло — вернём null, и /app/ возьмётся из app/dist
async function startApp(httpServer) {
   const vitePackage = path.join(APP, "node_modules", "vite", "package.json");
   // Ставим, если нет хоть одного пакета из app/package.json (например, после git pull добавился новый)
   const wanted = JSON.parse(readFileSync(path.join(APP, "package.json"), "utf8"));
   const missing = Object.keys({ ...wanted.dependencies, ...wanted.devDependencies }).filter((name) => !existsSync(path.join(APP, "node_modules", name, "package.json")));

   if (missing.length) {
      console.log(existsSync(vitePackage) ? `Ставлю новые пакеты для app: ${missing.join(", ")} (нужен интернет)…` : "Ставлю пакеты для app — один раз, пару минут (нужен интернет)…");
      // Одной строкой через оболочку: на Windows npm — это npm.cmd
      const install = spawnSync("npm install --no-audit --no-fund", { cwd: APP, stdio: "inherit", shell: true });
      if (install.status !== 0 || !existsSync(vitePackage)) {
         console.warn("! Пакеты app не поставились. Попробуй вручную: npm install --prefix app");
         return null;
      }
   }

   syncAppData();

   try {
      const pkg = JSON.parse(readFileSync(vitePackage, "utf8"));
      let entry = pkg.exports && pkg.exports["."];
      while (entry && typeof entry === "object") entry = entry.import || entry.node || entry.default;
      const { createServer } = await import(pathToFileURL(path.join(path.dirname(vitePackage), entry || pkg.module || pkg.main)).href);
      return await createServer({
         root: APP,
         configFile: path.join(APP, "vite.config.js"),
         base: "/app/",
         appType: "spa",
         clearScreen: false,
         // Vite 8: свой http-сервер для HMR (живые правки) — через middlewareMode и ws
         server: { middlewareMode: { server: httpServer }, ws: { server: httpServer } },
      });
   } catch (error) {
      console.warn("! Vite не запустился: " + error.message);
      console.warn("  Нужен Node.js 20.19+ или 22.12+ (node -v). /app/ возьмётся из app/dist, если сборка есть.");
      return null;
   }
}

// Данные app (app/public/data) собираются из lite/data. Если lite/data новее — пересобираем без интернета.
function syncAppData() {
   const marker = path.join(APP, "public", "data", "streamers.json");
   const newest = newestFile(path.join(ROOT, "data"));
   const builtAt = existsSync(marker) ? statSync(marker).mtimeMs : 0;
   const config = path.join(APP, "streamers.config.mjs");
   const configAt = existsSync(config) ? statSync(config).mtimeMs : 0;
   if (Math.max(newest, configAt) <= builtAt) return;
   console.log("lite/data обновились — пересобираю данные app (без интернета)…");
   const sync = spawnSync(process.execPath, [path.join(APP, "scripts", "sync.mjs"), "--offline"], { cwd: APP, stdio: "inherit" });
   if (sync.status !== 0) console.warn("! Данные app не пересобрались — app покажет прошлые. Подробности выше.");
}

function newestFile(dir) {
   let newest = 0;
   if (!existsSync(dir)) return newest;
   for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      newest = Math.max(newest, entry.isDirectory() ? newestFile(full) : statSync(full).mtimeMs);
   }
   return newest;
}
