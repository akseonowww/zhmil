/*
 * База каталога — одна простая схема поверх файлов public/data (их собирает npm run sync):
 *
 *   ВИДЕО      запись стрима или ролик: VK, YouTube… (streams.json)
 *     └ КУСОК  часть видео: что смотрели, с какого по какое время, серии, ещё ссылки (строка Google Таблицы)
 *         └ ТАЙТЛ   фильм, сериал, аниме, игра — все его куски из всех видео (catalog.json)
 *              └ ФРАНШИЗА   тайтлы одной серии: «Шрек 1–4», «Астрал» (сама находится + data/franchises.js)
 *   ХРОНОЛОГИЯ  видео по порядку: циклы «1/4 … 4/4» из названий, плейлисты «по порядку»,
 *               свои (data/chronologies.js — на сайте у всех, конструктор во «Моё» — у себя в браузере)
 *   ИСТОЧНИК   где лежит видео или кусок: площадка записи + «Ещё источники» из таблицы (нарезки, перезаливы)
 *
 * Всё считается один раз на набор данных (WeakMap) — повторные вызовы бесплатные.
 *   const cat = useCatalog(data, { playlists }) → { pieces, stats, franchises, chronologies, top, … }
 */
import { useMemo } from "react";
import CatLinks from "./links.js";
import SheetCatalog from "./sheet.js";
import { simplify } from "./format.js";
import { useStore, KEYS } from "./store.js";
import FRANCHISES from "../data/franchises.js";
import SITE_CHRONOLOGIES from "../data/chronologies.js";

// ---------------- источники ----------------

// Ссылка → площадка { icon, name }: значки — kit/media.jsx (LinkIcon)
export function platformOf(url) {
   if (SheetCatalog && SheetCatalog.platform) return SheetCatalog.platform(url);
   return { icon: "", name: String(url || "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0] };
}

export const watchUrl = (stream) =>
   String(stream.id).startsWith("yt:") ? `https://www.youtube.com/watch?v=${stream.id.slice(3)}` : `https://vkvideo.ru/video${stream.id}`;

// Площадка самой записи
function mainSource(stream) {
   return stream.platform === "youtube" ? { url: watchUrl(stream), icon: "yt", name: "YouTube", main: true } : { url: watchUrl(stream), icon: "vk", name: "VK Видео", main: true };
}

// Ещё ссылки куска (нарезки, перезаливы) → { url, icon, name (площадка), who (ник из таблицы) }
function extraSource(src) {
   const url = typeof src === "string" ? src : src && src.url;
   if (!url) return null;
   const p = platformOf(url);
   const who = (src && src.name) || (SheetCatalog && SheetCatalog.nickOf ? SheetCatalog.nickOf(url) : "");
   // label — метка из таблицы: «чистая» (без донатов и не по теме), «полная», «нарезка»…
   return { url, icon: p.icon, name: p.name, who, label: (src && src.label) || "" };
}

const uniqBy = (list, key) => Array.from(new Map(list.map((x) => [key(x), x])).values());

// Источник — канал, где это лежит: площадка + ник («VK Видео», «YouTube · Маркин»). Ссылок у источника может быть много
const channelKey = (s) => s.name + "|" + (s.who || "").toLowerCase();

// ---------------- главное: разбор набора данных ----------------

const built = new WeakMap();

export function buildCatalog(data, { playlists = [] } = {}) {
   if (!data) return null;
   const cached = built.get(data);
   if (cached && cached.playlists === playlists) return cached.result;

   // Куски: каждая «смотрели X на записи Y» из catalog.json
   const pieces = [];
   const piecesByStream = new Map();
   for (const title of data.titles) {
      for (const w of title.watch) {
         const piece = {
            id: `${w.stream.id}|${title.key}|${w.season || ""}|${(w.episodes || []).join(".")}|${w.start || 0}`,
            stream: w.stream,
            title,
            start: w.start || 0,
            end: w.end || 0,
            season: w.season || null,
            episodes: w.episodes || [],
            sources: (w.sources || []).map(extraSource).filter(Boolean),
            row: w.row || null,
            warn: w.warn || "",
            edited: Boolean(w.edited),
         };
         pieces.push(piece);
         if (!piecesByStream.has(w.stream.id)) piecesByStream.set(w.stream.id, []);
         piecesByStream.get(w.stream.id).push(piece);
      }
   }
   piecesByStream.forEach((list) => list.sort((a, b) => a.start - b.start));

   // Ссылки записи: площадка + ссылки её кусков (нарезки, перезаливы)
   const sourcesOf = (stream) => uniqBy([mainSource(stream), ...(piecesByStream.get(stream.id) || []).flatMap((p) => p.sources)], (s) => s.url);

   // Сводка по тайтлу: сколько видео и источников
   const titleInfo = new Map();
   for (const title of data.titles) {
      const streams = uniqBy(title.watch.map((w) => w.stream), (s) => s.id);
      const links = uniqBy(
         [...streams.map(mainSource), ...title.watch.flatMap((w) => (w.sources || []).map(extraSource).filter(Boolean)), ...(title.url ? [extraSource(title.url)] : [])],
         (s) => s.url
      );
      titleInfo.set(title.key, { videos: streams.length, streams, links, sources: uniqBy(links, channelKey) });
   }

   // Общие счётчики
   const allLinks = uniqBy([...data.streams.map(mainSource), ...pieces.flatMap((p) => p.sources)], (s) => s.url);
   const allSources = uniqBy(allLinks, channelKey);
   const platforms = Array.from(
      allLinks.reduce((map, s) => map.set(s.name, { name: s.name, icon: s.icon, count: (map.get(s.name) || { count: 0 }).count + 1 }), new Map()).values()
   ).sort((a, b) => b.count - a.count);
   const stats = {
      videos: data.streams.length,
      titles: data.titles.length,
      pieces: pieces.length,
      sources: allSources.length,
      links: allLinks.length,
      platforms,
      hours: Math.round(data.streams.reduce((n, s) => n + (s.duration || 0), 0) / 3600),
   };

   const franchises = findFranchises(data.titles, titleInfo);
   const franchiseOf = new Map();
   for (const f of franchises) for (const t of f.titles) franchiseOf.set(t.key, f);

   const auto = [...findCycles(data.streams), ...playlistChronologies(data, playlists)];
   // Франшиза «по порядку»: куски её тайтлов от первого фильма к последнему — тоже хронология (для «Смотреть подряд»)
   const franchiseChronologies = franchises.map((f) => ({
      id: "fr-" + f.key,
      kind: "franchise",
      name: f.name,
      note: "франшиза по порядку",
      items: f.titles.flatMap((t) =>
         t.watch
            .slice()
            .sort((a, b) => (a.season || 0) - (b.season || 0) || (a.episodes[0] || 0) - (b.episodes[0] || 0) || String(a.stream.date || "").localeCompare(String(b.stream.date || "")))
            .map((w) => ({ stream: w.stream, start: w.start || 0, end: w.end || 0, date: w.stream.date || "", label: t.title + (w.episodes.length ? ` · ${w.season ? w.season + " сезон, " : ""}${w.episodes.length > 1 ? "серии " + w.episodes[0] + "–" + w.episodes[w.episodes.length - 1] : "серия " + w.episodes[0]}` : ""), note: "" }))
      ),
   }));

   const result = {
      pieces,
      piecesByStream,
      piecesOf: (stream) => piecesByStream.get(stream.id) || [],
      sourcesOf,
      titleInfo: (title) => titleInfo.get(title.key) || { videos: 0, streams: [], links: [], sources: [] },
      stats,
      franchises,
      franchiseOf: (title) => franchiseOf.get(title.key) || null,
      autoChronologies: auto,
      franchiseChronologies,
      top: topOfMonth(data),
      newest: newestDate(data),
   };
   built.set(data, { playlists, result });
   return result;
}

// Хук: модель каталога + хронологии (свои — из браузера, обновляются сразу)
export function useCatalog(data, { playlists = [] } = {}) {
   const mine = useStore(KEYS.chrono);
   const cat = useMemo(() => buildCatalog(data, { playlists }), [data, playlists]);
   const own = useMemo(() => (cat ? myChronologies(data, mine) : []), [cat, data, mine]);
   const chronologies = useMemo(() => (cat ? [...siteChronologies(data), ...cat.autoChronologies, ...own] : []), [cat, data, own]);
   // Для очереди и страницы хронологии — ещё и франшизы «по порядку»
   const allChronologies = useMemo(() => (cat ? [...chronologies, ...cat.franchiseChronologies] : []), [cat, chronologies]);
   return useMemo(() => (cat ? { ...cat, chronologies, allChronologies, mine: own } : null), [cat, chronologies, allChronologies, own]);
}

// ---------------- даты ----------------

const DAY = 24 * 3600 * 1000;
const toTime = (date) => (date ? Date.parse(date + "T12:00:00Z") : NaN);

function newestDate(data) {
   let best = "";
   for (const s of data.streams) if (s.date && s.date > best) best = s.date;
   return best;
}

/*
 * Топ-10 за месяц: тайтлы, которые больше всего смотрели за последние 30 дней каталога
 * (от самой свежей записи — не от сегодняшнего дня, чтобы ряд не пустел в перерыв между стримами).
 * Очки: кусок +3, серия +1, оценка Кинопоиска — при равенстве. Мало — окно растёт до 60 и 90 дней.
 */
export function topOfMonth(data, n = 10) {
   const newest = newestDate(data);
   if (!newest) return { titles: [], label: "" };
   const end = toTime(newest);
   for (const days of [30, 60, 90, 365]) {
      const from = end - days * DAY;
      const scored = [];
      for (const title of data.titles) {
         let score = 0;
         for (const w of title.watch) {
            const t = toTime(w.stream.date);
            if (t >= from && t <= end) score += 3 + (w.episodes ? w.episodes.length : 0);
         }
         if (score) scored.push({ title, score });
      }
      if (scored.length >= Math.min(n, 6) || days === 365) {
         scored.sort((a, b) => b.score - a.score || (b.title.rating || 0) - (a.title.rating || 0));
         const month = new Date(end).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
         return { titles: scored.slice(0, n).map((x) => x.title), days, label: days <= 30 ? `за месяц · ${month}` : `за ${days} дней` };
      }
   }
   return { titles: [], label: "" };
}

// ---------------- франшизы ----------------

// «Шрек 3», «Астрал5», «Такси 2», «Глухарь Финал», «Твин Пикс: Сквозь огонь» → основа названия
function franchiseBase(name) {
   let s = String(name || "").toLowerCase().replace(/ё/g, "е");
   s = s.replace(/\([^)]*\)/g, " ");
   s = s.split(/[:.–—]\s|\s-\s/)[0];
   s = s.replace(/\s*(?:часть\s*)?(?:\d+|[ivx]+)\s*$/i, "").replace(/\s+(начало|возвращение|финал|фильм)\s*$/i, "");
   s = s.replace(/\d+$/, "");
   return simplify(s).replace(/\s+/g, " ").trim();
}

/*
 * Франшизы: тайтлы с одной основой названия (сами) + правила data/franchises.js (руками).
 * { key, name, titles (по году), videos, poster, posters, lastDate }
 */
function findFranchises(titles, titleInfo) {
   const groups = new Map();
   const add = (key, name, title) => {
      if (!groups.has(key)) groups.set(key, { key, name, titles: [] });
      const g = groups.get(key);
      if (!g.titles.includes(title)) g.titles.push(title);
   };
   const manual = (FRANCHISES || []).map((f) => ({ ...f, key: CatLinks.slug(f.name), words: (f.words || [f.name]).map(simplify) }));
   const taken = new Set();
   for (const title of titles) {
      const text = simplify(title.title + " " + (title.original || ""));
      const rule = manual.find((f) => f.words.some((w) => w && text.includes(w)) || (f.kp || []).includes(title.kp));
      if (rule) {
         add(rule.key, rule.name, title);
         taken.add(title.key);
      }
   }
   const byBase = new Map();
   for (const title of titles) {
      if (taken.has(title.key)) continue;
      const base = franchiseBase(title.title);
      if (base.length < 3) continue;
      if (!byBase.has(base)) byBase.set(base, []);
      byBase.get(base).push(title);
   }
   byBase.forEach((list) => {
      // Разные названия одного и того же («Кайдзю8» и «Кайдзю №8») — не франшиза: нужен хотя бы один номер или подзаголовок
      if (list.length < 2 || new Set(list.map((t) => simplify(t.title).replace(/\s+/g, ""))).size < 2) return;
      const first = list.slice().sort((a, b) => a.title.length - b.title.length)[0];
      const name = first.title.replace(/\s*(?:\d+|[IVX]+)\s*$/, "").replace(/[:.]\s.*$/, "").trim();
      for (const t of list) add(CatLinks.slug(name), name, t);
   });
   return Array.from(groups.values())
      .filter((g) => g.titles.length >= 2)
      .map((g) => {
         const sorted = g.titles.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999) || a.title.localeCompare(b.title, "ru"));
         const videos = new Set(sorted.flatMap((t) => (titleInfo.get(t.key) || { streams: [] }).streams.map((s) => s.id)));
         return {
            ...g,
            titles: sorted,
            videos: videos.size,
            posters: Array.from(new Set(sorted.map((t) => t.poster).filter(Boolean))).slice(0, 4),
            lastDate: sorted.reduce((d, t) => (String(t.lastDate || "") > d ? t.lastDate : d), ""),
            years: [sorted[0].year, sorted[sorted.length - 1].year].filter(Boolean),
         };
      })
      .sort((a, b) => String(b.lastDate).localeCompare(String(a.lastDate)));
}

// ---------------- хронологии ----------------

/*
 * Хронология — видео по порядку: { id, name, kind, note, items: [{ stream, start, end, date, label, note, part }] }
 *   kind: site (data/chronologies.js), cycle («Волков у Дудя 1/4…4/4» из названий записей),
 *         playlist (плейлист «по порядку»), mine (свой, из браузера)
 */
const CYCLE = /^(.*?)\s*(?:ч\.?\s*)?(\d{1,2})\s*\/\s*(\d{1,2})\b/;
const LEAD = /^(жмиль\s+)?(смотрит|смторит|смотрим|реакт на|общение|общается с|обсуждение)\s+/i;

function findCycles(streams) {
   const groups = new Map();
   for (const stream of streams) {
      const title = String(stream.title || "").replace(/\s*[([]\d{1,2}\.\d{1,2}\.\d{2,4}[)\]]\s*\.?$/, "");
      for (const segment of CatLinks.splitTitle(title)) {
         const m = segment.trim().match(CYCLE);
         if (!m) continue;
         const part = Number(m[2]);
         const total = Number(m[3]);
         if (!part || part > total || total > 20) continue;
         const name = m[1].replace(/^жмиль\s+/i, "").replace(LEAD, "").replace(/^["«\s-—]+|["»\s-—]+$/g, "").trim();
         const key = simplify(name);
         if (key.length < 3) continue;
         if (!groups.has(key)) groups.set(key, { name, total, items: [] });
         const g = groups.get(key);
         g.total = Math.max(g.total, total);
         if (!g.items.some((x) => x.part === part)) g.items.push({ stream, part, date: stream.date || "", start: 0, end: 0, label: `Часть ${part} из ${total}` });
      }
   }
   return Array.from(groups.values())
      .filter((g) => g.items.length >= 2)
      .map((g) => ({
         id: "cycle-" + CatLinks.slug(g.name),
         kind: "cycle",
         name: g.name.charAt(0).toUpperCase() + g.name.slice(1),
         note: `${g.items.length} из ${g.total} частей`,
         items: g.items.sort((a, b) => a.part - b.part),
      }))
      .sort((a, b) => String(last(b).date).localeCompare(String(last(a).date)));
}

// Плейлисты с order: "old" (lite/data/playlists.js) — тоже хронологии: записи от старых к новым
function playlistChronologies(data, playlists) {
   return playlists
      .filter((p) => p.order === "old")
      .map((p) => {
         const items = data.streams
            .filter((s) => CatLinks.chainHas([p], { tags: s.tags, text: s.text }))
            .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")))
            .map((stream) => ({ stream, date: stream.date || "", start: 0, end: 0, label: "" }));
         return { id: "pl-" + p.slug, kind: "playlist", name: p.name, cover: p.cover, note: "плейлист по порядку", items };
      })
      .filter((c) => c.items.length >= 2);
}

// Видео из data/chronologies.js: id записи VK целиком (-170567511_456247357), только номер (456247357) или yt:…
function findStream(data, id) {
   const text = String(id || "").trim();
   if (!text) return null;
   return data.streamById.get(text) || data.streams.find((s) => String(s.id).endsWith("_" + text)) || null;
}

const toSec = (value) => (typeof value === "number" ? value : SheetCatalog && SheetCatalog.parseTime ? SheetCatalog.parseTime(value) || 0 : 0);

function toItems(data, list) {
   return (list || [])
      .map((item, index) => {
         const stream = findStream(data, item.video || item.s);
         if (!stream) return null;
         return { index, stream, start: toSec(item.t || item.start), end: toSec(item.e || item.end), date: item.date || stream.date || "", ownDate: Boolean(item.date), label: item.label || "", note: item.note || "" };
      })
      .filter(Boolean);
}

function siteChronologies(data) {
   return (SITE_CHRONOLOGIES || [])
      .map((c) => ({ id: CatLinks.slug(c.id || c.name), kind: "site", name: c.name, note: c.note || "", cover: c.cover || "", items: sortByDate(toItems(data, c.items), c.order) }))
      .filter((c) => c.items.length);
}

function myChronologies(data, all) {
   return Object.entries(all || {})
      .map(([id, c]) => ({ id: "my-" + id, ownId: id, kind: "mine", name: c.name || "Моя хронология", note: c.note || "", items: sortByDate(toItems(data, c.items), c.order), raw: c }))
      .sort((a, b) => (b.raw.createdAt || 0) - (a.raw.createdAt || 0));
}

// По дате события (у кого её нет — по дате записи); order: "manual" — как расставили руками
function sortByDate(items, order) {
   if (order === "manual") return items;
   return items.slice().sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
}

const last = (c) => c.items[c.items.length - 1] || {};

export function chronologySpan(c) {
   const dates = c.items.map((i) => i.date).filter(Boolean).sort();
   if (!dates.length) return "";
   const a = dates[0].slice(0, 4);
   const b = dates[dates.length - 1].slice(0, 4);
   return a === b ? a : `${a}–${b}`;
}

// ---------------- рекомендации («лента сбоку» как на YouTube) ----------------

/*
 * Что посмотреть после этого видео. Очки: тот же тайтл (другие серии) +6, та же франшиза +5,
 * тот же цикл/хронология +6, общие теги +1 за каждый, общие жанры тайтлов +0.5, соседние по дате записи +1.5,
 * ещё не открывал +0.5. filter: all | title | franchise | tags | fresh
 */
export function recommend(data, cat, stream, { history = {}, filter = "all", limit = 40 } = {}) {
   if (!data || !cat || !stream) return [];
   const mine = cat.piecesOf(stream);
   const titleKeys = new Set(mine.map((p) => p.title.key));
   const franchiseKeys = new Set(mine.map((p) => cat.franchiseOf(p.title)).filter(Boolean).map((f) => f.key));
   const genres = new Set(mine.flatMap((p) => p.title.genres || []));
   const tags = new Set(stream.tags || []);
   const cycleMates = new Set(
      cat.autoChronologies.filter((c) => c.items.some((i) => i.stream.id === stream.id)).flatMap((c) => c.items.map((i) => i.stream.id))
   );
   const index = data.streams.indexOf(stream);
   const near = new Set([data.streams[index - 1], data.streams[index + 1], data.streams[index - 2], data.streams[index + 2]].filter(Boolean).map((s) => s.id));

   const scored = [];
   for (const s of data.streams) {
      if (s.id === stream.id) continue;
      const pieces = cat.piecesOf(s);
      let score = 0;
      const why = [];
      const sameTitle = pieces.find((p) => titleKeys.has(p.title.key));
      if (sameTitle) {
         score += 6;
         why.push(sameTitle.title.title);
      }
      const sameFranchise = !sameTitle && pieces.find((p) => {
         const f = cat.franchiseOf(p.title);
         return f && franchiseKeys.has(f.key);
      });
      if (sameFranchise) {
         score += 5;
         why.push("франшиза «" + cat.franchiseOf(sameFranchise.title).name + "»");
      }
      if (cycleMates.has(s.id)) {
         score += 6;
         why.push("следующая часть");
      }
      const commonTags = (s.tags || []).filter((t) => tags.has(t));
      score += commonTags.length;
      if (commonTags.length && !why.length) why.push(commonTags.slice(0, 2).join(", "));
      if (pieces.some((p) => (p.title.genres || []).some((g) => genres.has(g)))) score += 0.5;
      if (near.has(s.id)) {
         score += 1.5;
         if (!why.length) why.push("соседний стрим");
      }
      if (!history[s.id]) score += 0.5;
      if (filter === "title" && !sameTitle) continue;
      if (filter === "franchise" && !sameTitle && !sameFranchise && !cycleMates.has(s.id)) continue;
      if (filter === "tags" && !commonTags.length) continue;
      if (filter === "fresh") score = toTime(s.date) || 0;
      if (score > 0.5 || filter === "fresh") scored.push({ stream: s, score, why: why[0] || "" });
   }
   scored.sort((a, b) => b.score - a.score || String(b.stream.date || "").localeCompare(String(a.stream.date || "")));
   return scored.slice(0, limit);
}

// Очередь из хронологии/франшизы: ?list=chrono:<id> → { name, items, index }
// at — секунда из адреса: если видео в очереди дважды (два куска), выбираем кусок с этим началом
export function queueOf(chronologies, listId, stream, at = null) {
   if (!listId) return null;
   const id = String(listId).replace(/^chrono:/, "");
   const c = chronologies.find((x) => x.id === id);
   if (!c) return null;
   const exact = at != null ? c.items.findIndex((i) => i.stream.id === stream.id && (i.start || 0) === at) : -1;
   const index = exact >= 0 ? exact : c.items.findIndex((i) => i.stream.id === stream.id);
   return { ...c, index };
}
