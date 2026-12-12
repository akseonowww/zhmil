/*
 * Данные сайта — JSON-файлы из public/data (их собирает npm run sync).
 * Каждый файл грузится один раз за сессию; дальше — из памяти.
 */
import { useEffect, useMemo, useState } from "react";
import { simplify, cleanStreamTitle } from "./format.js";
import { shared, publicUrl } from "./shared.js";
import { registerTitles } from "./router.js";
import CatLinks from "./links.js";
import { applyEdits, peekEdits, useEdits } from "./edits.js";

// Картинки из папки lite ("./assets/posters/123.jpg" — постеры, скачанные npm run kp) → адрес /lite/assets/…
const asset = (src) => (src && /^(\.\/)?assets\//.test(src) ? shared(src) : src || "");

const cache = new Map();

export function loadJson(path) {
   if (!cache.has(path)) {
      // От base сборки (/app/), а не от текущей страницы: адреса бывают глубокие (/app/cat/@Жмиль/707636)
      const promise = fetch((import.meta.env.BASE_URL || "/") + "data/" + path).then((response) => {
         if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
         return response.json();
      });
      // Ошибку не кэшируем — при следующем заходе попробуем ещё раз
      promise.catch(() => cache.delete(path));
      cache.set(path, promise);
   }
   return cache.get(path);
}

// { data, error, loading } для любого JSON; path = null — ничего не грузить
export function useJson(path) {
   const [state, setState] = useState({ path: null, data: null, error: null });
   useEffect(() => {
      if (!path) return;
      let alive = true;
      loadJson(path).then(
         (data) => alive && setState({ path, data, error: null }),
         (error) => alive && setState({ path, data: null, error })
      );
      return () => {
         alive = false;
      };
   }, [path]);
   const fresh = state.path === path;
   return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(path) && !fresh };
}

export const useStreamers = () => useJson("streamers.json");

// Данные пересобраны (правки забраны из Google Таблицы) — перечитать каталог и записи без перезагрузки страницы
export function reloadData() {
   for (const key of Array.from(cache.keys())) if (/(catalog|streams)\.json$/.test(key)) cache.delete(key);
   prepared.clear();
   dataVersion++;
   window.dispatchEvent(new Event("zhmil:data"));
}
let dataVersion = 0;
function useDataVersion() {
   const [v, setV] = useState(dataVersion);
   useEffect(() => {
      const on = () => setV(dataVersion);
      window.addEventListener("zhmil:data", on);
      return () => window.removeEventListener("zhmil:data", on);
   }, []);
   return v;
}

/*
 * Записи и каталог стримера, уже разобранные для интерфейса:
 *   streams, streamById, titles, titleByKey, tags
 */
const prepared = new Map();
let preparedStamp = 0;

// Правки с сайта (lib/edits.js) накладываются при разборе; новая правка — разбор заново (сами JSON — из памяти)
function editsStamp() {
   const stamp = peekEdits().stamp || 0;
   if (stamp !== preparedStamp) {
      prepared.clear();
      preparedStamp = stamp;
   }
   return stamp;
}

export function loadStreamerData(id) {
   editsStamp();
   if (!prepared.has(id)) {
      const promise = Promise.all([loadJson(`${id}/streams.json`), loadJson(`${id}/catalog.json`)]).then(
         ([rawStreams, catalog]) => prepare(rawStreams, applyEdits(catalog, peekEdits()), id)
      );
      promise.catch(() => prepared.delete(id));
      prepared.set(id, promise);
   }
   return prepared.get(id);
}

export function useStreamerData(id) {
   const [state, setState] = useState({ id: null, data: null, error: null });
   const stamp = useEdits().stamp || 0;
   const version = useDataVersion();
   useEffect(() => {
      if (!id) return;
      let alive = true;
      loadStreamerData(id).then(
         (data) => alive && setState({ id, data, error: null }),
         (error) => alive && setState({ id, data: null, error })
      );
      return () => {
         alive = false;
      };
   }, [id, stamp, version]);
   const fresh = state.id === id;
   return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(id) && !fresh };
}

/*
 * Каталог нескольких стримеров сразу (/app/cat — все): записи вместе, одинаковые тайтлы склеены.
 * ids — список id; один id — то же, что useStreamerData.
 */
export function loadScopeData(ids) {
   if (ids.length === 1) return loadStreamerData(ids[0]);
   editsStamp();
   const key = "scope:" + ids.join(",");
   if (!prepared.has(key)) {
      const promise = Promise.all(ids.map(loadStreamerData)).then(mergeData);
      promise.catch(() => prepared.delete(key));
      prepared.set(key, promise);
   }
   return prepared.get(key);
}

export function useScopeData(ids) {
   const key = (ids || []).join(",");
   const [state, setState] = useState({ key: null, data: null, error: null });
   const stamp = useEdits().stamp || 0;
   const version = useDataVersion();
   useEffect(() => {
      if (!key) return;
      let alive = true;
      loadScopeData(key.split(",")).then(
         (data) => alive && setState({ key, data, error: null }),
         (error) => alive && setState({ key, data: null, error })
      );
      return () => {
         alive = false;
      };
   }, [key, stamp, version]);
   const fresh = state.key === key;
   return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(key) && !fresh };
}

function mergeData(parts) {
   const streams = parts.flatMap((p) => p.streams).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
   const titleByKey = new Map();
   for (const part of parts) {
      for (const title of part.titles) {
         const have = titleByKey.get(title.key);
         if (!have) titleByKey.set(title.key, { ...title, watch: title.watch.slice(), tags: title.tags.slice() });
         else {
            have.watch.push(...title.watch);
            have.tags = Array.from(new Set(have.tags.concat(title.tags)));
            if (String(title.lastDate || "") > String(have.lastDate || "")) have.lastDate = title.lastDate;
            if (!have.kp && title.kp) Object.assign(have, { kp: title.kp, poster: have.poster || title.poster });
         }
      }
   }
   const titles = Array.from(titleByKey.values());
   const titlesByStream = new Map();
   for (const part of parts) part.titlesByStream.forEach((list, id) => titlesByStream.set(id, list.map((t) => titleByKey.get(t.key) || t)));
   const tagCounts = new Map();
   for (const part of parts) {
      for (const tag of part.tags) {
         const have = tagCounts.get(tag.name);
         tagCounts.set(tag.name, have ? { ...have, count: (have.count || 0) + (tag.count || 0) } : { ...tag });
      }
   }
   return { streams, streamById: new Map(streams.map((s) => [s.id, s])), titles, titleByKey, titlesByStream, tags: Array.from(tagCounts.values()) };
}

/*
 * Плейлисты (lite/data/playlists.js + персоны из тегов) и правила тегов — из public/data/playlists.json.
 * { playlists, tagRules }; обложки уже с правильными адресами.
 */
export function usePlaylists() {
   const { data } = useJson("playlists.json");
   return useMemo(() => {
      if (!data) return { playlists: [], tagRules: [] };
      const fix = (list) => list.map((p) => ({ ...p, cover: publicUrl(p.cover), children: fix(p.children) }));
      return { playlists: fix(CatLinks.playlists(data.playlists || [], data.tags || [])), tagRules: data.tags || [] };
   }, [data]);
}

function prepare(rawStreams, catalog, streamerId) {
   const showDrafts = /[?&]drafts/.test(window.location.search) || window.location.protocol === "file:";
   const streams = rawStreams.map((s) => ({
      ...s,
      streamer: streamerId,
      platform: String(s.id).startsWith("yt:") ? "youtube" : "vk",
      shortTitle: cleanStreamTitle(s.title),
      tags: s.tags || [],
      search: simplify(s.title + " " + (s.date || "")),
      // Для плейлистов по словам («шизовар*»): название и описание
      text: s.title + " " + (s.description || ""),
   }));
   const streamById = new Map(streams.map((s) => [s.id, s]));

   const titles = (catalog.titles || [])
      .filter((t) => showDrafts || !t.draft)
      .map((t) => {
         const watch = (t.watch || [])
            // start / end — кусок записи из Google Таблицы (секунды), sources — ещё ссылки на этот кусок
            // row — строка Google Таблицы, warn — «мат, курение» для заставки, edited — есть правка с сайта
            // t0 — начало из таблицы как есть (по нему находятся правки), даже если start потом взят из таймкодов записи
            .map((w) => ({ stream: streamById.get(w.s), season: w.season || null, episodes: w.ep || [], start: w.t || 0, end: w.e || 0, t0: w.t || 0, sources: w.src || [], row: w.row || null, warn: w.warn || "", edited: Boolean(w.edited) }))
            .filter((w) => w.stream);
         fillFromChapters(t, watch);
         return {
            ...t,
            poster: asset(t.poster),
            streamer: streamerId,
            tags: t.tags || [],
            genres: t.genres || [],
            watch,
            search: simplify(t.title + " " + (t.original || "")),
         };
      });
   const titleByKey = new Map(titles.map((t) => [t.key, t]));
   registerTitles(titles); // красивые адреса: ключ → id Кинопоиска / имя игры

   // Обратная связь: какие тайтлы смотрели на записи
   const titlesByStream = new Map();
   for (const title of titles) {
      for (const w of title.watch) {
         if (!titlesByStream.has(w.stream.id)) titlesByStream.set(w.stream.id, []);
         titlesByStream.get(w.stream.id).push(title);
      }
   }

   return { streams, streamById, titles, titleByKey, titlesByStream, tags: catalog.tags || [] };
}

/*
 * С и По пустые в Google Таблице — берём из таймкодов записи (chapters сборщика VK: [начало, конец, «х/ф Сплит»]).
 * Глава подходит, если в её названии есть название тайтла (или оригинальное) целым словом.
 * У серий в главе бывает «(1: 5-8)» — сезон и серии: такой кусок берёт главу со своими сериями.
 * Остальные куски одного тайтла в записи разбирают главы по порядку. fromChapters — пометка «время из таймкодов».
 */
function chapterEpisodes(name) {
   const m = String(name).match(/\((\d+)\s*:\s*([^)]*)\)/);
   if (!m) return null;
   const episodes = new Set();
   for (const part of m[2].split(/[,\s]+/)) {
      const r = part.match(/^(\d+)(?:[-–](\d+))?$/);
      if (!r) continue;
      const a = Number(r[1]);
      const b = Number(r[2] || r[1]);
      for (let i = a; i <= b && i - a < 500; i++) episodes.add(i);
   }
   return { season: Number(m[1]), episodes };
}

function fillFromChapters(title, watch) {
   const names = [title.title, title.original].map(simplify).filter((n) => n.length >= 2);
   if (!names.length) return;
   const taken = new Map(); // id записи → Set(начало главы), уже отданных кускам
   for (const w of watch) {
      if (w.start || w.end || !Array.isArray(w.stream.chapters) || !w.stream.chapters.length) continue;
      const matches = w.stream.chapters.filter(([, , name]) => {
         const padded = " " + simplify(name) + " ";
         return names.some((n) => padded.includes(" " + n + " "));
      });
      if (!taken.has(w.stream.id)) taken.set(w.stream.id, new Set());
      const used = taken.get(w.stream.id);
      const free = matches.filter((c) => !used.has(c[0]));
      const first = w.episodes.length ? Math.min(...w.episodes) : null;
      const bySeries =
         first != null &&
         free.find((c) => {
            const info = chapterEpisodes(c[2]);
            return info && info.season === (w.season || 1) && info.episodes.has(first);
         });
      const chapter = bySeries || free[0];
      if (!chapter) continue;
      used.add(chapter[0]);
      w.start = Number(chapter[0]) || 0;
      w.end = Number(chapter[1]) || 0;
      w.fromChapters = true;
   }
}

// Сезоны → серии → запись, где их смотрели: Map(1 → Map(5 → { stream }))
export function watchedSeasons(title) {
   const seasons = new Map();
   for (const w of title.watch) {
      if (!w.episodes.length) continue;
      const number = w.season || 1;
      if (!seasons.has(number)) seasons.set(number, new Map());
      const episodes = seasons.get(number);
      for (const ep of w.episodes) if (!episodes.has(ep)) episodes.set(ep, w.stream);
   }
   return new Map([...seasons.entries()].sort((a, b) => a[0] - b[0]));
}

export function countWatchedEpisodes(title) {
   let n = 0;
   watchedSeasons(title).forEach((eps) => (n += eps.size));
   return n;
}

// Картинка для большой карточки: фон Кинопоиска → превью последней записи → постер
export function heroImage(title) {
   if (title.backdrop) return title.backdrop;
   const withImage = title.watch.find((w) => w.stream.image);
   return (withImage && withImage.stream.image) || title.poster || "";
}
