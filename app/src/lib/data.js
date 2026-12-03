/*
 * Данные сайта — JSON-файлы из public/data (их собирает npm run sync).
 * Каждый файл грузится один раз за сессию; дальше — из памяти.
 */
import { useEffect, useState } from "react";
import { simplify, cleanStreamTitle } from "./format.js";

const cache = new Map();

export function loadJson(path) {
   if (!cache.has(path)) {
      const promise = fetch("./data/" + path).then((response) => {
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

/*
 * Записи и каталог стримера, уже разобранные для интерфейса:
 *   streams, streamById, titles, titleByKey, tags
 */
const prepared = new Map();

export function loadStreamerData(id) {
   if (!prepared.has(id)) {
      const promise = Promise.all([loadJson(`${id}/streams.json`), loadJson(`${id}/catalog.json`)]).then(
         ([rawStreams, catalog]) => prepare(rawStreams, catalog)
      );
      promise.catch(() => prepared.delete(id));
      prepared.set(id, promise);
   }
   return prepared.get(id);
}

export function useStreamerData(id) {
   const [state, setState] = useState({ id: null, data: null, error: null });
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
   }, [id]);
   const fresh = state.id === id;
   return { data: fresh ? state.data : null, error: fresh ? state.error : null, loading: Boolean(id) && !fresh };
}

function prepare(rawStreams, catalog) {
   const showDrafts = /[?&]drafts/.test(window.location.search) || window.location.protocol === "file:";
   const streams = rawStreams.map((s) => ({
      ...s,
      platform: String(s.id).startsWith("yt:") ? "youtube" : "vk",
      shortTitle: cleanStreamTitle(s.title),
      tags: s.tags || [],
      search: simplify(s.title + " " + (s.date || "")),
   }));
   const streamById = new Map(streams.map((s) => [s.id, s]));

   const titles = (catalog.titles || [])
      .filter((t) => showDrafts || !t.draft)
      .map((t) => {
         const watch = (t.watch || [])
            .map((w) => ({ stream: streamById.get(w.s), season: w.season || null, episodes: w.ep || [] }))
            .filter((w) => w.stream);
         return {
            ...t,
            tags: t.tags || [],
            genres: t.genres || [],
            watch,
            search: simplify(t.title + " " + (t.original || "")),
         };
      });
   const titleByKey = new Map(titles.map((t) => [t.key, t]));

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
