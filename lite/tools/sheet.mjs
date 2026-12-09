#!/usr/bin/env node
/*
 * Каталог в Google Таблице: строка — кусок реакции (запись, что смотрели, с какого по какое время).
 *
 *   npm run sheet               — скачать таблицу → lite/data/sheet.js и поправить обложки по номерам КП из неё.
 *                                 Ссылка на таблицу — SHEET_URL в .env (обычная ссылка «Поделиться» с доступом
 *                                 «Все, у кого есть ссылка», или ссылка «Опубликовать в интернете → CSV»).
 *                                 npm start делает это сам при запуске.
 *   npm run sheet -- --export   — весь каталог строками таблицы → lite/data/sheet-export.tsv (первое заполнение)
 *   npm run sheet -- --new      — только записи, которых в таблице ещё нет → lite/data/sheet-new.tsv:
 *                                 открой файл, скопируй строки и вставь в конец таблицы
 *
 * Колонки и что в них писать — lite/js/sheet.js. Порядок колонок не важен, важны названия в первой строке.
 * Ещё кладёт копию таблицы как есть (колонки и ячейки, без «Заметки») → lite/data/sheet-table.json:
 * её показывает база на сайте (/app/base) — там можно править ячейки и отправить правки обратно в таблицу
 * кнопкой «Синхронизировать» (lite/tools/sheet-sync.gs).
 * Номер КП из таблицы главнее поиска: «не тот фильм» правится номером, обложка перекачивается
 * (нужен KP_TOKEN в .env; без него номер запомнится, а обложка появится, когда ключ будет).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { ROOT, loadEnv, loadSiteScripts, litePath } from "./env.mjs";
import { fetchById, savePoster, writePosters } from "./kp-core.mjs";

const args = process.argv.slice(2);
const env = loadEnv();
const SHEET_FILE = path.join(ROOT, "data", "sheet.js");
const POSTERS_FILE = path.join(ROOT, "data", "posters.js");

const site = loadSiteScripts(["data/titles.js", "data/posters.js", "data/streamers.js", "data/sheet.js", "js/sheet.js", "js/titles.js"]);
const Parser = site.TitleParser;
const Sheet = site.SheetCatalog;
const roster = site.STREAMERS || [{ id: "zhmil", nick: "Жмиль", name: "Жмиль", aliases: [], streams: "data/streams.js" }];
const main = roster[0];

// Записи каждого стримера и «владелец» его VK-видео (-170567511) — чтобы в таблице хватало номера 456247361
const streamsOf = new Map();
const ownerOf = new Map();
for (const streamer of roster) {
   const file = litePath(streamer.streams);
   const list = (file && fs.existsSync(path.join(ROOT, file)) && loadSiteScripts([file]).STREAMS) || [];
   streamsOf.set(streamer.id, list);
   const counts = {};
   for (const s of list) {
      const m = String(s.id).match(/^(-?\d+)_\d+$/);
      if (m) counts[m[1]] = (counts[m[1]] || 0) + 1;
   }
   const owner = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
   if (owner) ownerOf.set(streamer.id, owner);
}

// ======================= таблица → сайт =======================

async function importSheet() {
   // --file путь.csv — взять скачанный CSV («Файл → Скачать → CSV») вместо ссылки
   const fileIndex = args.indexOf("--file");
   const localFile = fileIndex !== -1 ? args[fileIndex + 1] : "";
   const url = localFile ? "" : csvUrl(env.SHEET_URL || env.SHEET_CSV_URL || "");
   if (!url && !localFile) {
      console.log("Нет SHEET_URL в .env — Google Таблицу не читаю (каталог собирается из названий записей).");
      return;
   }
   let text;
   if (localFile) text = fs.readFileSync(path.resolve(localFile), "utf8");
   else try {
      const response = await fetch(url, { redirect: "follow" });
      text = await response.text();
      if (!response.ok) throw new Error("HTTP " + response.status);
      if (/^\s*<(!doctype|html)/i.test(text)) throw new Error("пришла страница, а не таблица — открой доступ «Все, у кого есть ссылка» или опубликуй лист как CSV");
   } catch (error) {
      console.warn("! Google Таблица не скачалась: " + error.message + ". Беру прошлую (lite/data/sheet.js).");
      process.exitCode = 0;
      return;
   }

   const table = parseCsv(text);
   const titles = (table[0] || []).map((t) => String(t || "").trim());
   const header = (table.shift() || []).map(columnOf);
   writeTable(titles, header, table);
   if (!header.includes("rec") || !header.includes("name")) {
      console.warn("! В первой строке таблицы нет колонок «Запись» и «Что смотрели» — не трогаю lite/data/sheet.js.");
      return;
   }

   const rows = [];
   const problems = [];
   table.forEach((cells, index) => {
      const raw = {};
      header.forEach((column, i) => column && (raw[column] = String(cells[i] == null ? "" : cells[i]).trim()));
      if (!raw.rec && !raw.name) return;
      const line = index + 2;
      const streamer = findStreamer(raw.who);
      if (!streamer) return problems.push(`строка ${line}: не знаю стримера «${raw.who}»`);
      const s = Sheet.recordId(raw.rec, ownerOf.get(streamer.id) || (streamer.id === main.id ? "-170567511" : ""));
      if (!s) return problems.push(`строка ${line}: не понял запись «${raw.rec}» (нужен номер VK, ссылка на VK или YouTube)`);
      if (!raw.name) return; // пустая строка-заготовка

      const type = Sheet.TYPES[String(raw.type || "").toLowerCase().trim()] || (raw.type ? null : "film");
      if (!type) problems.push(`строка ${line}: тип «${raw.type}» не знаю — ставлю «кино»`);
      const ref = Sheet.refOf(raw.kp); // { kp } | { imdb } | { kinorium } | { url }
      const info = Sheet.parseInfo(raw.info);
      const { season, episodes } = Sheet.parseEpisodes(raw.eps);
      const t = Sheet.parseTime(raw.start);
      const e = Sheet.parseTime(raw.end);
      if (raw.start && t == null) problems.push(`строка ${line}: не понял время «${raw.start}»`);
      if (raw.end && e == null) problems.push(`строка ${line}: не понял время «${raw.end}»`);
      const rating = parseFloat(String(raw.rating || "").replace(",", "."));

      rows.push(
         compact({
            who: streamer.id === main.id ? "" : streamer.id,
            s,
            date: parseDate(raw.date),
            name: raw.name,
            kp: ref.kp,
            url: ref.url,
            imdb: ref.imdb,
            kin: ref.kinorium,
            // «Вручную»: год, жанры, рейтинг IMDb / Кинориума, постер (скачивается ниже)
            y: info.year,
            g: info.genres,
            xr: info.rating,
            img: info.poster,
            type: type || "film",
            season,
            ep: episodes.length ? episodes : null,
            t,
            e,
            // «Ник ссылка» → { url, name }, просто ссылка → строка
            src: Sheet.sources(raw.src).map((x) => (x.name || x.label ? x : x.url)),
            r: Number.isFinite(rating) && rating > 0 ? Math.min(10, rating) : null,
            hide: /^(true|истина|1|да|x|х|\+|yes)$/i.test(raw.hide || "") || null,
            // Предупреждения для заставки перед просмотром: «мат, курение, эротика, иноагент»
            warn: raw.warn || null,
            row: line,
         })
      );
   });

   await savePosterLinks(rows);

   const updated = new Date().toISOString();
   fs.writeFileSync(
      SHEET_FILE,
      "/*\n * Каталог из Google Таблицы. Файл создаёт npm run sheet (lite/tools/sheet.mjs) — руками не правь, правь таблицу.\n" +
         ` * Скачано: ${updated.slice(0, 16).replace("T", " ")} UTC, строк: ${rows.length}\n */\n` +
         `window.SHEET = {\n   "updated": ${JSON.stringify(updated)},\n   "rows": [\n` +
         rows.map((row) => "      " + JSON.stringify(row)).join(",\n") +
         "\n   ]\n};\n"
   );
   const records = new Set(rows.map((r) => (r.who || "") + r.s)).size;
   console.log(`Google Таблица: строк ${rows.length}, записей ${records} → lite/data/sheet.js`);
   problems.slice(0, 20).forEach((p) => console.warn("  ! " + p));
   if (problems.length > 20) console.warn(`  … и ещё ${problems.length - 20}`);

   await fixPosters(rows);
}

// Копия таблицы для базы на сайте: колонки как в таблице, строки с номерами (без «Заметки» — она только для себя)
function writeTable(titles, header, table) {
   const keep = titles.map((t, i) => (header[i] !== "note" && t ? i : -1)).filter((i) => i >= 0);
   const rows = [];
   table.forEach((cells, index) => {
      const values = keep.map((i) => String(cells[i] == null ? "" : cells[i]));
      if (values.some((v) => v.trim())) rows.push({ row: index + 2, cells: values });
   });
   fs.writeFileSync(
      path.join(ROOT, "data", "sheet-table.json"),
      JSON.stringify({ updated: new Date().toISOString(), columns: keep.map((i) => titles[i]), keys: keep.map((i) => header[i] || ""), rows })
   );
}

// Постеры, вписанные вручную (IMDb, Кинориум…), — к себе: lite/assets/posters/u-<хеш>.<jpg|webp|png>.
// Не скачался (нет сети, сайт не отдаёт) — остаётся ссылка
async function savePosterLinks(rows) {
   const dir = path.join(ROOT, "assets", "posters");
   const done = new Map();
   for (const row of rows) {
      if (!row.img || !/^https?:/i.test(row.img)) continue;
      if (!done.has(row.img)) {
         const id = "u-" + crypto.createHash("sha1").update(row.img).digest("hex").slice(0, 10);
         const have = ["jpg", "webp", "png"].find((ext) => fs.existsSync(path.join(dir, `${id}.${ext}`)));
         let local = have ? `./assets/posters/${id}.${have}` : "";
         if (!local) {
            try {
               const response = await fetch(row.img, { headers: { accept: "image/avif,image/webp,image/*" } });
               const type = String(response.headers.get("content-type") || "");
               if (!response.ok || !type.startsWith("image/")) throw new Error(response.ok ? "пришла не картинка" : "HTTP " + response.status);
               const ext = type.includes("webp") ? "webp" : type.includes("png") ? "png" : "jpg";
               fs.mkdirSync(dir, { recursive: true });
               fs.writeFileSync(path.join(dir, `${id}.${ext}`), Buffer.from(await response.arrayBuffer()));
               local = `./assets/posters/${id}.${ext}`;
               console.log(`  Постер вручную: ${row.name} → lite/assets/posters/${id}.${ext}`);
            } catch (error) {
               console.warn(`  ! Постер «${row.name}» не скачался (${error.message}) — остаётся ссылка`);
            }
         }
         done.set(row.img, local || row.img);
      }
      row.img = done.get(row.img);
   }
}

// Номер КП из таблицы → lite/data/posters.js (по названию). Не тот фильм — заменяется, обложка перекачивается
async function fixPosters(rows) {
   const posters = { ...(site.POSTERS || {}) };
   const wanted = new Map();
   for (const row of rows) if (row.kp && !row.hide) wanted.set(Parser.key(row.name), { kp: row.kp, name: row.name });
   let changed = 0;
   let noToken = 0;
   for (const [key, { kp, name }] of wanted) {
      const have = posters[key];
      if (have && have.kp === kp) continue; // уже тот самый
      const twin = Object.values(posters).find((p) => p && p.kp === kp && p.name);
      let entry = twin ? { ...twin } : null;
      if (!entry && env.KP_TOKEN) {
         try {
            const result = await fetchById(kp, { api: env.KP_API, token: env.KP_TOKEN });
            if (result === "auth" || result === "limit") {
               console.warn("  ! Кинопоиск: " + (result === "auth" ? "ключ не подошёл" : "лимит на сегодня — остальные номера завтра"));
               break;
            }
            entry = result;
         } catch (error) {
            console.warn(`  ! Кинопоиск ${kp}: ${error.message}`);
         }
      }
      if (!entry) {
         if (!env.KP_TOKEN) noToken++;
         entry = { kp, name };
      }
      delete entry.skip;
      delete entry.missing;
      entry.sheet = true;
      try {
         await savePoster(entry, { root: ROOT, fs, path });
      } catch (error) {
         console.warn("  ! " + error.message);
      }
      console.log(`  КП из таблицы: ${name} → ${entry.name || kp}${entry.year ? ` (${entry.year})` : ""}${have && have.kp ? `, было ${have.name || have.kp}` : ""}`);
      posters[key] = entry;
      changed++;
   }
   if (changed) writePosters(fs, POSTERS_FILE, posters);
   if (noToken) console.log(`  Нет KP_TOKEN — у ${noToken} номеров из таблицы пока нет обложки.`);
}

// Обычная ссылка на таблицу → ссылка на CSV первого листа (или листа из #gid=…)
function csvUrl(link) {
   const value = String(link).trim();
   if (!value) return "";
   if (/output=csv|format=csv/.test(value)) return value;
   const published = value.match(/\/spreadsheets\/d\/e\/([\w-]+)/);
   if (published) return `https://docs.google.com/spreadsheets/d/e/${published[1]}/pub?output=csv${(value.match(/gid=(\d+)/) || [])[1] ? "&gid=" + value.match(/gid=(\d+)/)[1] + "&single=true" : ""}`;
   const id = value.match(/\/spreadsheets\/d\/([\w-]+)/);
   if (id) return `https://docs.google.com/spreadsheets/d/${id[1]}/export?format=csv&gid=${(value.match(/gid=(\d+)/) || [])[1] || 0}`;
   return value;
}

// Название колонки → поле
function columnOf(title) {
   const t = Sheet.simplify(title);
   if (t === "кто" || t === "стример") return "who";
   if (t === "запись" || t === "видео записи") return "rec";
   if (t === "дата") return "date";
   if (t === "что смотрели" || t === "название") return "name";
   if (t === "кп ссылка" || t === "кп" || t === "кинопоиск" || t === "ссылка") return "kp";
   if (t === "вручную" || t === "инфо" || t === "инфо вручную") return "info";
   if (t === "тип") return "type";
   if (t === "серии" || t === "сезон серии") return "eps";
   if (t === "с" || t === "начало") return "start";
   if (t === "по" || t === "конец") return "end";
   if (t === "еще источники" || t === "источники") return "src";
   if (t === "ж" || t === "оценка" || t === "оценка жмиля") return "rating";
   if (t === "скрыть") return "hide";
   if (t === "заметка") return "note";
   if (t === "предупреждения" || t === "метки" || t === "варнинги") return "warn";
   return "";
}

function findStreamer(text) {
   const t = Sheet.simplify(text);
   if (!t) return main;
   return roster.find((s) => [s.id, s.nick, s.name, ...(s.aliases || [])].some((x) => Sheet.simplify(x) === t));
}

// "19.11.2026", "19.11.26", "2026-11-19" → "2026-11-19"
function parseDate(text) {
   const value = String(text || "").trim();
   const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
   if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
   const ru = value.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
   if (ru) return `${ru[3].length === 2 ? "20" + ru[3] : ru[3]}-${ru[2].padStart(2, "0")}-${ru[1].padStart(2, "0")}`;
   return "";
}

// CSV с кавычками и переносами строк внутри ячеек
function parseCsv(text) {
   const rows = [];
   let row = [];
   let cell = "";
   let quoted = false;
   const src = String(text).replace(/^﻿/, "");
   for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
         if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++;
         else if (ch === '"') quoted = false;
         else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ",") row.push(cell), (cell = "");
      else if (ch === "\n" || ch === "\r") {
         if (ch === "\r" && src[i + 1] === "\n") i++;
         row.push(cell);
         rows.push(row);
         row = [];
         cell = "";
      } else cell += ch;
   }
   if (cell || row.length) row.push(cell), rows.push(row);
   return rows;
}

function compact(object) {
   const out = {};
   for (const [key, value] of Object.entries(object)) {
      if (value == null || value === "" || (Array.isArray(value) && !value.length)) continue;
      out[key] = value;
   }
   return out;
}

// ======================= каталог → таблица =======================

// Как в таблице. Пустые «», «Источник», «Постер», «На КП», «Жанры» таблица считает сама — в выгрузке они пустые
const COLUMNS = ["Кто", "Запись", "Дата", "", "Источник", "Постер", "Что смотрели", "Тип", "КП / ссылка", "Вручную", "На КП", "Жанры", "Серии", "С", "По", "Ещё источники", "Ж", "Скрыть", "Заметка"];

// Каждая реакция из названий записей — строка. Куски названия, которые разбор не понял, — строки с галочкой «Скрыть»:
// сними галочку, если это правда реакция (ролик, шоу), и поправь название. Запись без реакций — пустая строка с её названием в «Заметке».
function exportRows(onlyNew) {
   const inSheet = new Set(Sheet.rows.map((r) => (r.who || "") + "|" + r.s));
   const out = [COLUMNS];
   let records = 0;
   for (const streamer of roster) {
      const owner = ownerOf.get(streamer.id);
      const list = (streamsOf.get(streamer.id) || []).slice().sort((a, b) => String(dateOf(b)).localeCompare(String(dateOf(a))));
      for (const stream of list) {
         if (onlyNew && inSheet.has((streamer.id === main.id ? "" : streamer.id) + "|" + stream.id)) continue;
         records++;
         const rec = owner && String(stream.id).startsWith(owner + "_") ? String(stream.id).slice(owner.length + 1) : String(stream.id).startsWith("yt:") ? "https://youtu.be/" + stream.id.slice(3) : stream.id;
         const base = { who: streamer.name, rec, date: dateOf(stream) };
         const rows = guessRows(stream.title);
         if (!rows.length) rows.push({ name: "", note: stream.title });
         for (const row of rows) {
            const p = row.name && !row.hide ? site.POSTERS[Parser.key(row.name)] : null;
            out.push([
               base.who,
               base.rec,
               base.date,
               "",
               "",
               "",
               row.name,
               row.name ? Sheet.TYPE_NAMES[row.type] || "видео" : "",
               row.kp || (p && p.kp && !p.missing ? p.kp : ""),
               "",
               "",
               "",
               Sheet.formatEpisodes(row.season, row.episodes),
               "",
               "",
               "",
               "",
               row.hide ? "TRUE" : "FALSE",
               row.note || "",
            ]);
         }
      }
   }
   const file = path.join(ROOT, "data", onlyNew ? "sheet-new.tsv" : "sheet-export.tsv");
   fs.writeFileSync(file, out.map((r) => r.map((c) => String(c).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n") + "\n");
   console.log(`${onlyNew ? "Новых записей" : "Записей"}: ${records}, строк: ${out.length - 1} → ${path.relative(path.resolve(ROOT, ".."), file)}`);
   if (onlyNew && records) console.log("Открой файл, скопируй строки (без первой) и вставь в конец таблицы.");
}

function dateOf(stream) {
   if (stream.date) return stream.date;
   const m = String(stream.title || "").match(/\((\d{1,2})\.(\d{1,2})\.(\d{2,4})\)/);
   return m ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

// Название записи → строки: понятые разбором (видимые) и догадки (скрытые)
const SKIP = /^(видосы|видео|видео по предложениям|жмуз[\s-]*тв|марафон|live|test|тест|подкаст|жмиль подкаст|общение|жмиль общается|жмиль стримит|жмиль проводит|лагучий стрим|розыгрыш|сбор|разговоры|болталка|ответы на вопросы|итоги|кавер)/i;
function guessRows(title) {
   const parsed = Parser.parse(title).map((item) => ({ ...item }));
   const rows = parsed.slice();
   for (const segment of Parser.splitSegments(title)) {
      if (Parser.parse(segment).length) continue;
      if (/^\d+\s*сезон|сери/i.test(segment)) continue;
      // «Видосы (недоБрокеры, Твич-шобла)» — внутри скобок ролики
      const inner = segment.match(/^видосы\s*(?:про\s+[^(]*)?\(([^)]+)\)/i);
      const pieces = inner ? Parser.splitSegments(inner[1]) : [segment];
      for (const piece of pieces) {
         const guess = guessOne(piece);
         if (guess && !rows.some((r) => Sheet.simplify(r.name) === Sheet.simplify(guess.name))) rows.push(guess);
      }
   }
   return rows;
}

function guessOne(text) {
   let value = String(text).trim();
   if (/^\d{1,2}\.\d{1,2}/.test(value.replace(/[()]/g, ""))) return null;
   const eps = value.match(/\((\d+\s*:\s*[\d\s,\-–]+|[\d\s,\-–]+)\)/);
   const { season, episodes } = eps ? Sheet.parseEpisodes(eps[1]) : { season: null, episodes: [] };
   value = value
      .replace(/\([^)]*\)/g, " ")
      .replace(/^(жмиль\s+)?(смотрит|смотрим|про|играет в|играем в)\s+/i, "")
      .replace(/^жмиль\s+/i, "")
      .replace(/[«»"]/g, "")
      .replace(/\s+\d\s*\/\s*\d\s*$/, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s.,:;!—–-]+|[\s.,:;!—–-]+$/g, "")
      .trim();
   if (value.length < 3 || SKIP.test(value)) return null;
   const show = value.match(/^(шоу|дорама|сериал|передача)\s+(.+)$/i);
   if (show) value = show[2];
   const type = show || season || episodes.length ? "series" : "video";
   return { name: value.charAt(0).toUpperCase() + value.slice(1), type, season, episodes, hide: true };
}

// ======================= запуск =======================
if (args.includes("--export") || args.includes("--new")) exportRows(args.includes("--new"));
else await importSheet();
