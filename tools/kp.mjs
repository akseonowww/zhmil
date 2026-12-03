#!/usr/bin/env node
/*
 * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.
 *
 * Запуск из папки сайта:
 *   node tools/kp.mjs              — найти то, чего ещё нет в data/posters.js
 *   node tools/kp.mjs --all        — перепроверить всё
 *   node tools/kp.mjs --limit 50   — не больше 50 запросов за запуск
 *
 * Ключ — KP_TOKEN в .env (бот @poiskkinodev_bot, API poiskkino.dev).
 * Демо-ключ даёт 200 запросов в сутки: скрипт сохраняет найденное после каждого запроса
 * и останавливается на лимите. Завтра запусти ещё раз — продолжит с того же места.
 *
 * Не та обложка — поправь kp и poster в data/posters.js руками
 * (или поставь "skip": true, чтобы скрипт эту строку больше не трогал).
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, loadEnv, loadSiteScripts } from "./env.mjs";
import { pendingTitles, searchTitle } from "./kp-core.mjs";

const OUT = path.join(ROOT, "data", "posters.js");
const PAUSE = 300; // мс между запросами

const args = process.argv.slice(2);
const recheckAll = args.includes("--all");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex !== -1 ? Number(args[limitIndex + 1]) : Infinity;

const env = loadEnv();
const API = env.KP_API || "https://api.poiskkino.dev/v1.5/movie/search";
if (!env.KP_TOKEN) {
   console.error("Нет KP_TOKEN в .env — возьми токен у бота @poiskkinodev_bot и впиши его.");
   process.exit(1);
}

const site = loadSiteScripts([
   "data/streams.js",
   "data/catalog.js",
   "data/titles.js",
   "data/posters.js",
   "lite/js/titles.js",
]);
const Parser = site.TitleParser;
const posters = { ...(site.POSTERS || {}) };

// Все тайтлы: из названий записей и из data/catalog.js
const titles = new Map();
for (const stream of site.STREAMS || []) {
   for (const item of Parser.parse(stream.title)) {
      if (!titles.has(item.key)) titles.set(item.key, { key: item.key, name: item.name, type: item.type, year: item.year });
   }
}
for (const t of site.CATALOG || []) {
   const key = Parser.key(t.title);
   titles.set(key, { key, name: t.title, type: t.type || "film", year: t.year });
}

const todo = pendingTitles([...titles.values()], posters, recheckAll);

console.log(`Тайтлов: ${titles.size}, уже есть: ${titles.size - todo.length}, искать: ${todo.length}`);

let requests = 0;
let found = 0;
let interrupted = false;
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
   save();
   console.log(
      `${String(requests).padStart(3)}. ${title.name} → ` +
         (result ? `${result.name} (${result.year || "?"})${result.doubt ? "  ← проверь" : ""}` : "не нашлось")
   );
   await new Promise((r) => setTimeout(r, PAUSE));
}

if (interrupted) {
   console.log(`Остановлено: запросов ${requests}, найдено ${found}. Успешные результаты сохранены.`);
} else {
   console.log(`Готово: запросов ${requests}, найдено ${found}. Файл: data/posters.js`);
}

function save() {
   const lines = Object.keys(posters)
      .sort()
      .map((key) => "   " + JSON.stringify(key) + ": " + JSON.stringify(posters[key]));
   writeFileSync(
      OUT,
      "/*\n" +
         " * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.\n" +
         " * Файл создаёт tools/kp.mjs (node tools/kp.mjs). Не та обложка — поправь kp и poster руками\n" +
         ' * или поставь "skip": true, чтобы скрипт строку больше не трогал.\n' +
         ' * "missing": true — на Кинопоиске не нашлось.\n' +
         " */\n" +
         "window.POSTERS = {\n" +
         lines.join(",\n") +
         "\n};\n"
   );
}
