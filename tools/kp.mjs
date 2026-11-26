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

const API = process.env.KP_API || "https://api.poiskkino.dev/v1.4/movie/search";
const OUT = path.join(ROOT, "data", "posters.js");
const PAUSE = 300; // мс между запросами

// Наш тип → тип в Кинопоиске
const KP_TYPES = {
   film: ["movie"],
   series: ["tv-series", "mini-series"],
   anime: ["anime"],
   cartoon: ["cartoon"],
   animated: ["animated-series", "cartoon"],
};

const args = process.argv.slice(2);
const recheckAll = args.includes("--all");
const limitIndex = args.indexOf("--limit");
const limit = limitIndex !== -1 ? Number(args[limitIndex + 1]) : Infinity;

const env = loadEnv();
if (!env.KP_TOKEN) {
   console.error("Нет KP_TOKEN в .env — возьми токен у бота @poiskkinodev_bot и впиши его.");
   process.exit(1);
}

const site = loadSiteScripts([
   "data/streams.js",
   "data/catalog.js",
   "data/titles.js",
   "data/posters.js",
   "js/titles.js",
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

const todo = [...titles.values()].filter((t) => {
   const saved = posters[t.key];
   if (saved && saved.skip) return false;
   return recheckAll || !saved;
});

console.log(`Тайтлов: ${titles.size}, уже есть: ${titles.size - todo.length}, искать: ${todo.length}`);

let requests = 0;
let found = 0;
for (const title of todo) {
   if (requests >= limit) break;
   const result = await search(title);
   requests++;

   if (result === "auth") {
      console.error("Ключ не подошёл. Проверь KP_TOKEN и что ты в чате @omdb_dev и на канале @mdwit0r.");
      break;
   }
   if (result === "limit") {
      console.log("Лимит запросов на сегодня кончился. Найденное сохранено — продолжи завтра.");
      break;
   }

   posters[title.key] = result || { missing: true };
   if (result) found++;
   save();
   console.log(
      `${String(requests).padStart(3)}. ${title.name} → ` +
         (result ? `${result.name} (${result.year || "?"})${result.doubt ? "  ← проверь" : ""}` : "не нашлось")
   );
   await new Promise((r) => setTimeout(r, PAUSE));
}

console.log(`Готово: запросов ${requests}, найдено ${found}. Файл: data/posters.js`);

// ---------------------------------------------------------------

async function search(title) {
   const url = API + "?page=1&limit=10&query=" + encodeURIComponent(title.name);
   let response;
   try {
      response = await fetch(url, { headers: { "X-API-KEY": env.KP_TOKEN, accept: "application/json" } });
   } catch (e) {
      console.warn("  нет связи с API:", e.message);
      return null;
   }
   if (response.status === 401 || response.status === 403) return "auth";
   if (response.status === 402 || response.status === 429) return "limit";
   if (!response.ok) return null;

   const docs = (await response.json()).docs || [];
   if (!docs.length) return null;

   const best = docs
      .map((doc) => ({ doc, score: score(doc, title) }))
      .sort((a, b) => b.score - a.score || votes(b.doc) - votes(a.doc))[0];
   const doc = best.doc;

   return {
      kp: doc.id,
      name: doc.name || doc.alternativeName || doc.enName || title.name,
      year: doc.year || null,
      type: doc.type || "",
      genres: (doc.genres || []).map((g) => g.name).filter(Boolean),
      rating: doc.rating && doc.rating.kp ? Math.round(doc.rating.kp * 10) / 10 : null,
      poster: (doc.poster && (doc.poster.previewUrl || doc.poster.url)) || "",
      doubt: best.score < 4 || undefined,
   };
}

// Насколько найденное похоже на то, что смотрели: тип, название, год
function score(doc, title) {
   let s = 0;
   if ((KP_TYPES[title.type] || []).includes(doc.type)) s += 4;
   const names = [doc.name, doc.alternativeName, doc.enName].map((n) => Parser.simplify(n));
   if (names.includes(title.key)) s += 3;
   else if (names.some((n) => n && (n.startsWith(title.key) || title.key.startsWith(n)))) s += 1;
   if (title.year && doc.year === title.year) s += 3;
   return s;
}

function votes(doc) {
   return (doc.votes && doc.votes.kp) || 0;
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
