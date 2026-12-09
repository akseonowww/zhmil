/*
 * Каталог из Google Таблицы: чтение ячеек (lite/js/sheet.js), строки вместо разбора названий (js/titles.js)
 * и загрузка CSV (lite/tools/sheet.mjs --file).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadSiteScripts } from "../tools/env.mjs";

const LITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { SheetCatalog: S } = loadSiteScripts(["js/sheet.js"]);
// Объекты из vm — из другого «мира», сравниваем как JSON
const plain = (value) => JSON.parse(JSON.stringify(value));

test("время: 1:23:45, 23:45 (мин:сек), секунды и 1ч2м3с", () => {
   assert.equal(S.parseTime("1:23:45"), 5025);
   assert.equal(S.parseTime("23:45"), 1425);
   assert.equal(S.parseTime("750"), 750);
   assert.equal(S.parseTime("1ч 2м 3с"), 3723);
   assert.equal(S.parseTime("1h2m3s"), 3723);
   assert.equal(S.parseTime(""), null);
   assert.equal(S.parseTime("потом"), null);
   assert.equal(S.formatTime(5025), "1:23:45");
   assert.equal(S.formatTime(1425), "23:45");
});

test("серии: «4: 1-3, 7», «1-3», «2:» и обратно", () => {
   assert.deepEqual(plain(S.parseEpisodes("4: 1-3, 7")), { season: 4, episodes: [1, 2, 3, 7] });
   assert.deepEqual(plain(S.parseEpisodes("1-3")), { season: null, episodes: [1, 2, 3] });
   assert.deepEqual(plain(S.parseEpisodes("2: ")), { season: 2, episodes: [] });
   assert.equal(S.formatEpisodes(4, [7, 1, 2, 3]), "4: 1-3, 7");
   assert.equal(S.formatEpisodes(null, [5, 6]), "5-6");
});

test("запись: номер VK, ссылки VK и YouTube", () => {
   assert.equal(S.recordId("456247361", "-170567511"), "-170567511_456247361");
   assert.equal(S.recordId("https://vkvideo.ru/video-170567511_456247361?t=1m"), "-170567511_456247361");
   assert.equal(S.recordId("https://vk.com/video?z=video-1_2%2Fpl"), "-1_2");
   assert.equal(S.recordId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30"), "yt:dQw4w9WgXcQ");
   assert.equal(S.recordId("https://youtu.be/dQw4w9WgXcQ"), "yt:dQw4w9WgXcQ");
   assert.equal(S.recordId("https://rutube.ru/video/abc"), "");
   assert.deepEqual(plain(S.links("https://a.ru/1 https://b.ru/2\nне ссылка, https://c.ru")), ["https://a.ru/1", "https://b.ru/2", "https://c.ru"]);
});

test("ещё источники: «Ник ссылка», площадка и ник из ссылки", () => {
   assert.deepEqual(plain(S.sources("Маркин https://youtu.be/abc, https://twitch.tv/jesusavgn\nХесус Twitch https://twitch.tv/videos/1")), [
      { url: "https://youtu.be/abc", name: "Маркин" },
      { url: "https://twitch.tv/jesusavgn" },
      { url: "https://twitch.tv/videos/1", name: "Хесус Twitch" },
   ]);
   // Метка перед ником: «чистая» (без донатов и не по теме), «нарезка»…
   assert.deepEqual(plain(S.sources("чистая Маркин https://youtu.be/abc нарезка https://t.me/x")), [
      { url: "https://youtu.be/abc", name: "Маркин", label: "чистая" },
      { url: "https://t.me/x", label: "нарезка" },
   ]);
   assert.equal(S.platform("https://www.youtube.com/watch?v=x").icon, "yt");
   assert.equal(S.platform("https://vkvideo.ru/video-1_2").icon, "vk");
   assert.equal(S.platform("https://rutube.ru/video/x").name, "Rutube");
   assert.equal(S.nickOf("https://www.youtube.com/@deadp47/videos"), "deadp47");
   assert.equal(S.nickOf("https://twitch.tv/jesusavgn"), "jesusavgn");
   assert.equal(S.nickOf("https://twitch.tv/videos/123"), "");
   assert.equal(S.nickOf("https://vkvideo.ru/video-1_2"), "");
});

test("«КП / ссылка»: Кинопоиск, IMDb, Кинориум, оригинал; «Вручную»: год, жанры, рейтинг, постер", () => {
   assert.deepEqual(plain(S.refOf("https://www.kinopoisk.ru/film/326/")), { kp: 326 });
   assert.deepEqual(plain(S.refOf("2494")), { kp: 2494 });
   assert.deepEqual(plain(S.refOf("https://www.imdb.com/title/tt0111161/")), { imdb: "tt0111161" });
   assert.deepEqual(plain(S.refOf("tt0111161")), { imdb: "tt0111161" });
   assert.deepEqual(plain(S.refOf("https://ru.kinorium.com/91512/")), { kinorium: 91512 });
   assert.deepEqual(plain(S.refOf("https://youtu.be/dQw4w9WgXcQ")), { url: "https://youtu.be/dQw4w9WgXcQ" });
   assert.deepEqual(plain(S.parseInfo("2019 · драма, комедия · 7.8 · https://x.ru/p.jpg")), { year: 2019, genres: ["драма", "комедия"], rating: 7.8, poster: "https://x.ru/p.jpg" });
   assert.deepEqual(plain(S.parseInfo("1994 драма криминал 9,3")), { year: 1994, genres: ["драма", "криминал"], rating: 9.3, poster: "" });
});

test("строки таблицы вместо разбора названия записи; скрытые не идут; других записей не касается", () => {
   const sheet = `window.SHEET = { rows: [
      { s: "-1_10", name: "Пацаны", kp: 460586, type: "series", season: 4, ep: [1, 2], t: 750, e: 6000, src: ["https://youtu.be/dQw4w9WgXcQ"], r: 8 },
      { s: "-1_10", name: "Мусор", type: "film", hide: true },
      { who: "2txt", s: "yt:dQw4w9WgXcQ", date: "2026-12-01", name: "Ролик", url: "https://youtu.be/dQw4w9WgXcQ", type: "video" }
   ] };`;
   const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sheet-"));
   fs.writeFileSync(path.join(dir, "sheet.js"), sheet);
   const w = loadSiteScripts(["data/titles.js", path.relative(LITE, path.join(dir, "sheet.js")), "js/sheet.js", "js/titles.js"]);
   const P = w.TitleParser;

   const items = P.forStream({ id: "-1_10", title: "х/ф Казино" });
   assert.equal(items.length, 1);
   assert.deepEqual(plain({ name: items[0].name, kp: items[0].kp, season: items[0].season, episodes: items[0].episodes, start: items[0].start, end: items[0].end, rating: items[0].rating }),
      { name: "Пацаны", kp: 460586, season: 4, episodes: [1, 2], start: 750, end: 6000, rating: 8 }
   );
   // Записи нет в таблице — разбор названия, как раньше
   assert.equal(P.forStream({ id: "-1_11", title: "х/ф Казино" })[0].name, "Казино");
   // Стример другой — строки Тохи Жмилю не достаются
   assert.equal(P.forStream({ id: "yt:dQw4w9WgXcQ", title: "" }).length, 0);
   assert.equal(P.forStream({ id: "yt:dQw4w9WgXcQ", title: "" }, "2txt")[0].url, "https://youtu.be/dQw4w9WgXcQ");
   // Запись только в таблице — появляется у своего стримера
   const extra = w.SheetCatalog.extraStreams("2txt", new Set());
   assert.equal(extra.length, 1);
   assert.equal(extra[0].image, "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
   assert.equal(w.SheetCatalog.extraStreams("zhmil", new Set(["-1_10"])).length, 0);
});

test("npm run sheet -- --file: CSV из таблицы → строки (колонки по названиям, кавычки, переносы)", () => {
   const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sheet-csv-"));
   const csv = [
      "Кто,Запись,Дата,▶,Что смотрели,КП / ссылка,На КП,Тип,Серии,С,По,Ещё источники,Ж,Скрыть,Заметка,Вручную",
      ",456247357,15.11.26,▶,Побег из Шоушенка,https://www.imdb.com/title/tt0111161/,IMDb ↗,кино,,,,,,FALSE,,\"1994 · драма, криминал · 9.3 · http://127.0.0.1:9/p.jpg\"",
      ',456247358,16.11.26,▶,Клетки за работой,1172367,"Клетки за работой! (2018)",аниме,1: 5-13,12:30,1:40:00,"Маркин https://youtu.be/abcdefghijk' + "\n" + 'https://rutube.ru/video/x",8,FALSE,',
      "Тоха,https://www.youtube.com/watch?v=dQw4w9WgXcQ,01.12.26,▶,Ролик,https://youtu.be/dQw4w9WgXcQ,оригинал ↗,видео,,0:30,3:30,,,FALSE,",
      ",456247361,19.11.26,▶,,,,,,,,,,FALSE,пустая заготовка",
   ].join("\n");
   const file = path.join(dir, "sheet.csv");
   fs.writeFileSync(file, csv);

   // Пишем в копию lite, чтобы не трогать настоящие data/sheet.js и posters.js
   const copy = path.join(dir, "lite");
   fs.cpSync(path.join(LITE, "js"), path.join(copy, "js"), { recursive: true });
   fs.cpSync(path.join(LITE, "tools"), path.join(copy, "tools"), { recursive: true });
   fs.mkdirSync(path.join(copy, "data", "streamers", "2txt"), { recursive: true });
   for (const f of ["titles.js", "posters.js", "streamers.js", "streams.js"]) fs.copyFileSync(path.join(LITE, "data", f), path.join(copy, "data", f));
   fs.writeFileSync(path.join(copy, "data", "streamers", "2txt", "streams.js"), "window.STREAMS = [];");

   const run = spawnSync(process.execPath, [path.join(copy, "tools", "sheet.mjs"), "--file", file], { cwd: dir, encoding: "utf8", env: { ...process.env, KP_TOKEN: "" } });
   assert.equal(run.status, 0, run.stderr);
   const { SHEET } = loadSiteScripts([path.relative(LITE, path.join(copy, "data", "sheet.js"))]);
   assert.equal(SHEET.rows.length, 3);
   // Не с Кинопоиска: IMDb и вписанное вручную; постер не скачался (нет сети) — остаётся ссылка
   assert.deepEqual(plain(SHEET.rows.shift()), {
      s: "-170567511_456247357",
      date: "2026-11-15",
      name: "Побег из Шоушенка",
      type: "film",
      imdb: "tt0111161",
      y: 1994,
      g: ["драма", "криминал"],
      xr: 9.3,
      img: "http://127.0.0.1:9/p.jpg",
      row: 2,
   });
   assert.deepEqual(plain(SHEET.rows[0]), {
      s: "-170567511_456247358",
      date: "2026-11-16",
      name: "Клетки за работой",
      kp: 1172367,
      type: "anime",
      season: 1,
      ep: [5, 6, 7, 8, 9, 10, 11, 12, 13],
      t: 750,
      e: 6000,
      src: [{ url: "https://youtu.be/abcdefghijk", name: "Маркин" }, "https://rutube.ru/video/x"],
      r: 8,
      row: 3,
   });
   assert.equal(SHEET.rows[1].who, "2txt");
   assert.equal(SHEET.rows[1].s, "yt:dQw4w9WgXcQ");
   assert.equal(SHEET.rows[1].type, "video");
   assert.equal(SHEET.rows[1].url, "https://youtu.be/dQw4w9WgXcQ");
   // Копия таблицы для базы на сайте (/app/base): колонки как в таблице, без «Заметки», с номерами строк
   const table = JSON.parse(fs.readFileSync(path.join(copy, "data", "sheet-table.json"), "utf8"));
   assert.ok(!table.columns.includes("Заметка"));
   assert.equal(table.keys[table.columns.indexOf("С")], "start");
   assert.deepEqual(table.rows.map((r) => r.row), [2, 3, 4, 5]);
   assert.equal(table.rows[1].cells[table.columns.indexOf("С")], "12:30");
});

test("каталог app: тайтл с IMDb — рейтинг IMDb, постер и жанры из таблицы, номер КП из таблицы главнее поиска", async () => {
   const { buildCatalog } = await import("../../app/scripts/lib/catalog.mjs");
   const sheet = `window.SHEET = { rows: [
      { s: "-1_1", name: "Побег из Шоушенка", type: "film", imdb: "tt0111161", y: 1994, g: ["драма"], xr: 9.3, img: "./assets/posters/u-1.jpg" },
      { s: "-1_2", name: "Военная игра", type: "series", kp: 4999999 }
   ] };`;
   const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sheet-cat-"));
   fs.writeFileSync(path.join(dir, "sheet.js"), sheet);
   const w = loadSiteScripts(["data/titles.js", path.relative(LITE, path.join(dir, "sheet.js")), "js/sheet.js", "js/titles.js"]);
   const titles = buildCatalog({
      streams: [{ id: "-1_1", title: "" }, { id: "-1_2", title: "" }],
      Parser: w.TitleParser,
      kpIndex: { "военная игра": { kp: 730426, name: "Новая цена — верная", poster: "x.jpg", rating: 6 } },
      who: "zhmil",
   });
   const shawshank = titles.find((t) => t.title === "Побег из Шоушенка");
   assert.equal(shawshank.imdb, "tt0111161");
   assert.equal(shawshank.rating, 9.3);
   assert.equal(shawshank.ratingFrom, "imdb");
   assert.equal(shawshank.poster, "./assets/posters/u-1.jpg");
   assert.equal(shawshank.year, 1994);
   assert.deepEqual(plain(shawshank.genres), ["драма"]);
   const war = titles.find((t) => t.title === "Военная игра");
   assert.equal(war.kp, 4999999); // не 730426 из поиска
   assert.equal(war.poster, undefined); // постер чужого фильма не берём
});
