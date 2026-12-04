#!/usr/bin/env node
/*
 * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.
 *
 * Запуск из корня репозитория:
 *   npm run kp                          — найти то, чего ещё нет в lite/data/posters.js, и скачать постеры
 *   npm run kp -- --all                 — перепроверить всё
 *   npm run kp -- --limit 50            — не больше 50 запросов к API за запуск
 *   npm run kp -- --images              — только докачать постеры (API не трогает)
 *   npm run kp -- --no-images           — не качать постеры
 * (то же самое: node lite/tools/kp.mjs …)
 *
 * Ключ — KP_TOKEN в .env в корне репозитория (бот @poiskkinodev_bot, API poiskkino.dev).
 * Демо-ключ даёт 200 запросов в сутки: скрипт сохраняет найденное после каждого запроса
 * и останавливается на лимите. Завтра запусти ещё раз — продолжит с того же места.
 *
 * Постеры скачиваются в lite/assets/posters/<kp>.jpg — сайт (и lite, и app) берёт их оттуда и на Кинопоиск не ходит.
 * Картинки качаются с CDN и лимит API не тратят. Закоммить lite/assets/posters вместе с lite/data/posters.js.
 *
 * Тайтлы берутся из записей всех стримеров (lite/data/streamers.js) и из lite/data/catalog.js.
 *
 * Не та обложка — поправь kp в data/posters.js, удали poster и файл assets/posters/<старый kp>.jpg
 * (или поставь "skip": true, чтобы скрипт эту строку больше не трогал).
 */
import fs from "node:fs";
import path from "node:path";
import { ROOT, loadEnv, loadSiteScripts, litePath } from "./env.mjs";
import { pendingTitles, searchTitle, savePoster } from "./kp-core.mjs";

const OUT = path.join(ROOT, "data", "posters.js");
const PAUSE = 300; // мс между запросами

const args = process.argv.slice(2);
const recheckAll = args.includes("--all");
const onlyImages = args.includes("--images");
const withImages = !args.includes("--no-images");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex !== -1 ? Number(args[limitIndex + 1]) : Infinity;

const env = loadEnv();
const API = env.KP_API || "https://api.poiskkino.dev/v1.5/movie/search";

const site = loadSiteScripts(["data/catalog.js", "data/titles.js", "data/posters.js", "js/titles.js"]);
const Parser = site.TitleParser;
const posters = { ...(site.POSTERS || {}) };

// Записи всех стримеров: data/streams.js (Жмиль), data/streamers/<id>/streams.js (остальные)
const roster = loadSiteScripts(["data/streamers.js"]).STREAMERS || [{ name: "Жмиль", streams: "data/streams.js" }];
const allStreams = [];
for (const streamer of roster) {
   const file = litePath(streamer.streams);
   const list = (file && loadSiteScripts([file]).STREAMS) || [];
   allStreams.push(...list);
}

// Все тайтлы: из названий записей и из data/catalog.js
const titles = new Map();
for (const stream of allStreams) {
   for (const item of Parser.parse(stream.title)) {
      if (!titles.has(item.key)) titles.set(item.key, { key: item.key, name: item.name, type: item.type, year: item.year });
   }
}
for (const t of site.CATALOG || []) {
   const key = Parser.key(t.title);
   titles.set(key, { key, name: t.title, type: t.type || "film", year: t.year });
}

let requests = 0;
let found = 0;
let interrupted = false;

if (onlyImages) {
   console.log("Только постеры: API не трогаю.");
} else if (!env.KP_TOKEN) {
   console.log("Нет KP_TOKEN в .env — новые тайтлы не ищу (токен у бота @poiskkinodev_bot). Докачиваю постеры к уже найденным.");
} else {
   const todo = pendingTitles([...titles.values()], posters, recheckAll);
   console.log(`Тайтлов: ${titles.size}, уже есть: ${titles.size - todo.length}, искать: ${todo.length}`);

   for (const title of todo) {
      if (requests >= limit) break;
      let result;
      try {
         result = await searchTitle(title, { api: API, token: env.KP_TOKEN, Parser });
      } catch (e) {
         console.error(`Ошибка при поиске «${title.name}»: ${e.message}`);
         interrupted = true;
         process.exitCode = 1;
         break;
      }
      requests++;

      if (result === "auth") {
         console.error("Ключ не подошёл. Проверь KP_TOKEN и доступ к API poiskkino.dev.");
         break;
      }
      if (result === "limit") {
         console.log("Лимит запросов на сегодня кончился. Найденное сохранено — продолжи завтра.");
         break;
      }

      // Кэшируем найденное и подтверждённое отсутствие; транспортные и HTTP-ошибки не кэшируются.
      posters[title.key] = result || { missing: true };
      if (result) found++;
      if (result && withImages) await downloadPoster(title.key);
      save();
      console.log(
         `${String(requests).padStart(3)}. ${title.name} → ` +
            (result ? `${result.name} (${result.year || "?"})${result.doubt ? "  ← проверь" : ""}` : "не нашлось")
      );
      await new Promise((r) => setTimeout(r, PAUSE));
   }
}

// Постеры, которые ещё не скачаны (найдены раньше или прошлый запуск прервался)
let downloaded = 0;
if (withImages) {
   const left = Object.keys(posters).filter((key) => {
      const entry = posters[key];
      return entry && entry.kp && !entry.skip && /^https?:/i.test(entry.poster || "");
   });
   if (left.length) console.log(`Докачиваю постеры: ${left.length}`);
   for (const key of left) {
      if (await downloadPoster(key)) downloaded++;
      if (downloaded && downloaded % 20 === 0) save();
   }
   if (left.length) save();
}

const summary = `запросов к API ${requests}, найдено ${found}, постеров скачано ${downloaded}`;
if (interrupted) console.log(`Остановлено: ${summary}. Успешные результаты сохранены.`);
else console.log(`Готово: ${summary}. Файлы: lite/data/posters.js, lite/assets/posters/`);

async function downloadPoster(key) {
   try {
      const result = await savePoster(posters[key], { root: ROOT, fs, path });
      return result === "downloaded";
   } catch (e) {
      console.warn(`  ! ${e.message} — останется ссылка на Кинопоиск`);
      return false;
   }
}

function save() {
   const lines = Object.keys(posters)
      .sort()
      .map((key) => "   " + JSON.stringify(key) + ": " + JSON.stringify(posters[key]));
   fs.writeFileSync(
      OUT,
      "/*\n" +
         " * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.\n" +
         " * Файл создаёт lite/tools/kp.mjs (npm run kp). Постеры лежат в lite/assets/posters/<kp>.jpg,\n" +
         " * исходная ссылка — в posterUrl. Не та обложка — поправь kp, удали poster и старый файл постера\n" +
         ' * или поставь "skip": true, чтобы скрипт строку больше не трогал.\n' +
         ' * "missing": true — на Кинопоиске не нашлось.\n' +
         " */\n" +
         "window.POSTERS = {\n" +
         lines.join(",\n") +
         "\n};\n"
   );
}
