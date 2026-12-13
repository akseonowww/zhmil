/*
 * API менеджера оформления (/app/decor) — только при разработке (npm start / npm run dev), в сборку не входит.
 * Подключён в vite.config.js. Токен бота TG_TOKEN остаётся на компьютере: браузер ходит сюда, а не в Telegram.
 *
 *   GET  /app/api/tg/status            { token, envSets, sets, items } — есть ли токен, наборы из .env (TG_SETS)
 *   POST /app/api/tg/import  {link}    набор по ссылке t.me/addstickers/… или t.me/addemoji/… (превью всех штук)
 *   POST /app/api/tg/sets              обновить все наборы из TG_SETS в .env
 *   POST /app/api/tg/inbox             «Забрать из бота»: что переслали боту (стикеры, гифки, эмодзи, картинки)
 *   POST /app/api/tg/forget  {id}      убрать из библиотеки (файл остаётся)
 *   POST /app/api/decor      {decor}   сохранить оформление → app/public/data/decor.json; файлы того, что в нём стоит,
 *                                      докачиваются целиком (в библиотеке у наборов сначала только превью), а сами
 *                                      эти штуки пишутся в decor.json (items) — сайту не нужна вся библиотека
 *
 * .env читается заново на каждый запрос — дописал TG_SETS, и «Обновить наборы» сразу его видит.
 *
 * Ещё отдаёт сами файлы /app/tg/… и /app/data/decor.json прямо с диска: Vite помнит список файлов public/
 * с запуска и за public/tg, public/data не следит (vite.config.js) — без этого скачанное только что было бы не видно.
 */
import path from "node:path";
import { existsSync, readFileSync, statSync, createReadStream } from "node:fs";
import { writeJson } from "./util.mjs";
import { openLibrary, importSet, pullInbox, ensureFiles, envSets, bot, decorItems } from "./tg-library.mjs";

const DECOR_FILE = (app) => path.join(app, "public", "data", "decor.json");
const TYPES = { webp: "image/webp", webm: "video/webm", mp4: "video/mp4", gif: "image/gif", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", json: "application/json; charset=utf-8" };

// Файл с диска; видео — с Range (браузер просит куски)
function sendFile(req, res, file) {
   const size = statSync(file).size;
   const type = TYPES[path.extname(file).slice(1).toLowerCase()] || "application/octet-stream";
   res.setHeader("content-type", type);
   res.setHeader("cache-control", "no-cache");
   res.setHeader("accept-ranges", "bytes");
   const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
   if (range && size) {
      const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
      if (start > end || start >= size) {
         res.statusCode = 416;
         res.setHeader("content-range", `bytes */${size}`);
         return res.end();
      }
      res.statusCode = 206;
      res.setHeader("content-range", `bytes ${start}-${end}/${size}`);
      res.setHeader("content-length", end - start + 1);
      if (req.method === "HEAD") return res.end();
      return createReadStream(file, { start, end }).pipe(res);
   }
   res.setHeader("content-length", size);
   if (req.method === "HEAD") return res.end();
   createReadStream(file).pipe(res);
}
const GROUPS = ["genres", "sections", "playlists", "auction"];

function readEnv(repo) {
   const env = { ...process.env };
   const file = path.join(repo, ".env");
   if (existsSync(file)) {
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
         const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
         if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
      }
   }
   return env;
}

function readBody(req) {
   return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on("data", (chunk) => {
         size += chunk.length;
         if (size > 2e6) reject(new Error("слишком большой запрос"));
         else chunks.push(chunk);
      });
      req.on("end", () => {
         try {
            resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
         } catch {
            reject(new Error("не JSON"));
         }
      });
      req.on("error", reject);
   });
}

// Оформление: { genres: { <ключ>: { logo, bg: [...], tint? } }, sections, playlists, auction: { logo, bg, tint? } } — лишнее отбрасываем
function cleanDecor(input) {
   const entry = (value) => {
      if (!value || typeof value !== "object") return null;
      const logo = typeof value.logo === "string" && value.logo.startsWith("tg:") ? value.logo : "";
      const bg = (Array.isArray(value.bg) ? value.bg : []).filter((x) => typeof x === "string" && x.startsWith("tg:")).slice(0, 5);
      return logo || bg.length ? { ...(logo ? { logo } : {}), ...(bg.length ? { bg } : {}), ...(value.tint === "color" ? { tint: "color" } : {}) } : null;
   };
   const out = {};
   for (const group of GROUPS) {
      if (group === "auction") {
         const one = entry(input && input.auction);
         if (one) out.auction = one;
         continue;
      }
      const map = {};
      for (const [key, value] of Object.entries((input && input[group]) || {})) {
         const one = entry(value);
         if (one && key) map[key] = one;
      }
      if (Object.keys(map).length) out[group] = map;
   }
   return out;
}

const idsOf = (decor) =>
   Object.values(decor).flatMap((group) => (group.logo !== undefined || group.bg ? [group] : Object.values(group))).flatMap((entry) => [entry.logo, ...(entry.bg || [])].filter(Boolean));

export function decorApi({ app }) {
   const repo = path.resolve(app, "..");
   let queue = Promise.resolve(); // всё по очереди: файл библиотеки пишет один запрос за раз
   const run = (task) => (queue = queue.then(task, task));
   let botName = { token: "", name: "" };

   const send = (res, status, data) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(JSON.stringify(data));
   };

   const routes = {
      "GET /api/tg/status": async () => {
         const env = readEnv(repo);
         const lib = openLibrary(app);
         // Имя бота — чтобы подсказать, кому пересылать; один раз на токен
         if (env.TG_TOKEN && botName.token !== env.TG_TOKEN) {
            botName = { token: env.TG_TOKEN, name: await bot(env.TG_TOKEN).call("getMe").then((me) => me.username, () => "") };
         }
         return { token: Boolean(env.TG_TOKEN), bot: env.TG_TOKEN ? botName.name : "", envSets: envSets(env), sets: lib.index.sets, items: lib.known.size };
      },
      "POST /api/tg/import": async (body) => {
         const env = readEnv(repo);
         return importSet(openLibrary(app), env.TG_TOKEN, body.link);
      },
      "POST /api/tg/sets": async () => {
         const env = readEnv(repo);
         const names = envSets(env);
         if (!names.length) throw new Error("в .env нет TG_SETS — допиши строку TG_SETS=https://t.me/addstickers/… (через запятую)");
         const results = [];
         for (const name of names) {
            try {
               results.push(await importSet(openLibrary(app), env.TG_TOKEN, name));
            } catch (error) {
               results.push({ name, error: error.message });
            }
         }
         return { results };
      },
      "POST /api/tg/inbox": async () => {
         const env = readEnv(repo);
         return pullInbox(openLibrary(app), env.TG_TOKEN);
      },
      "POST /api/tg/forget": async (body) => {
         const lib = openLibrary(app);
         lib.known.delete(String(body.id || "").replace(/^tg:/, ""));
         lib.save();
         return { ok: true };
      },
      "POST /api/decor": async (body) => {
         const decor = cleanDecor(body.decor);
         const ids = [...new Set(idsOf(decor))];
         const env = readEnv(repo);
         let downloaded = 0;
         let warning = "";
         try {
            downloaded = await ensureFiles(openLibrary(app), env.TG_TOKEN, ids);
         } catch (error) {
            warning = "файлы не докачались: " + error.message;
         }
         // Штуки, которые стоят в оформлении, — прямо в decor.json: сайту не нужно грузить всю библиотеку
         const items = decorItems(openLibrary(app), ids);
         writeJson(DECOR_FILE(app), { updatedAt: new Date().toISOString(), ...decor, items }, true);
         return { ok: true, decor, items, downloaded, warning };
      },
   };

   return {
      name: "decor-api",
      apply: "serve",
      configureServer(server) {
         server.middlewares.use(async (req, res, next) => {
            const pathname = (req.url || "").split("?")[0].replace(/^\/app(?=\/)/, "");
            if ((req.method === "GET" || req.method === "HEAD") && (pathname.startsWith("/tg/") || pathname === "/data/decor.json")) {
               const publicDir = path.join(app, "public");
               let file;
               try {
                  file = path.join(publicDir, decodeURIComponent(pathname));
               } catch {
                  return next();
               }
               if (!file.startsWith(publicDir + path.sep) || !existsSync(file) || statSync(file).isDirectory()) {
                  // Нет файла — 404, а не страница сайта (decor.json ещё не создан — тоже)
                  res.statusCode = 404;
                  return res.end("Нет такого файла");
               }
               return sendFile(req, res, file);
            }
            const route = routes[`${req.method} ${pathname}`];
            if (!route) return next();
            try {
               const body = req.method === "POST" ? await readBody(req) : {};
               send(res, 200, await run(() => route(body)));
            } catch (error) {
               send(res, 400, { error: error.message });
            }
         });
      },
   };
}
