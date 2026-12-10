/*
 * Кто из стримеров реагировал на тайтл.
 * Каталоги всех стримеров грузятся один раз (они маленькие) и складываются в индекс
 * ключ тайтла → [{ streamer, hit, streams, year, rating }]. Обложки и карточки берут отсюда.
 *
 * В режиме разработки (npm start) реакций в данных почти нет — для примера подмешиваются
 * 4–5 стримеров (первыми Тоха и Братишкин). Такие строки помечены sample: true,
 * на собранном сайте их нет.
 */
import { useEffect, useSyncExternalStore } from "react";
import { loadJson } from "./data.js";

const DEV = Boolean(import.meta.env.DEV);
const EMPTY = [];
const SAMPLE_FIRST = ["2txt", "bratishkin"]; // Тоха, Братишкин

let index = new Map(); // key → реакции
let list = []; // стримеры, по которым собран индекс
let loadingFor = null;
let version = 0;
const listeners = new Set();
const sampleCache = new Map();

function emit() {
   version++;
   sampleCache.clear();
   listeners.forEach((fn) => fn());
}

// Собрать индекс по списку стримеров (повторный вызов с тем же списком ничего не делает)
export function loadReactions(streamers) {
   if (!streamers || !streamers.length || loadingFor === streamers) return;
   loadingFor = streamers;
   list = streamers;
   Promise.all(
      streamers.map((s) =>
         loadJson(`${s.id}/catalog.json`)
            .then((catalog) => [s, catalog.titles || []])
            .catch(() => [s, []])
      )
   ).then((parts) => {
      if (loadingFor !== streamers) return;
      const next = new Map();
      for (const [streamer, titles] of parts) {
         for (const hit of titles) {
            if (!hit.key || !(hit.watch || []).length) continue;
            const row = { streamer, hit, streams: hit.watch.length, year: String(hit.lastDate || "").slice(0, 4), rating: hit.zhmilRating ?? null };
            const prev = next.get(hit.key);
            if (prev) prev.push(row);
            else next.set(hit.key, [row]);
         }
      }
      index = next;
      emit();
   });
}

// Хук: подписаться на индекс и запустить загрузку
export function useReactionIndex(streamers) {
   useEffect(() => loadReactions(streamers), [streamers]);
   return useSyncExternalStore(subscribe, () => version);
}

function subscribe(fn) {
   listeners.add(fn);
   return () => listeners.delete(fn);
}

// Число из строки — чтобы примеры для одного тайтла были всегда одни и те же
function hash(text) {
   let h = 2166136261;
   for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
   return h >>> 0;
}

// Примеры реакций (только npm start): 4–5 стримеров, Тоха и Братишкин первыми.
// every = 1 — у каждого тайтла, every = 3 — примерно у трети (на обложках не везде)
function samples(key, ownerId, every) {
   const cacheKey = `${key}|${ownerId}|${every}`;
   if (sampleCache.has(cacheKey)) return sampleCache.get(cacheKey);
   const h = hash(key);
   let out = EMPTY;
   if (DEV && list.length > 1 && h % every === 0) {
      const pool = list.filter((s) => s.id !== ownerId);
      const first = SAMPLE_FIRST.map((id) => pool.find((s) => s.id === id)).filter(Boolean);
      const rest = pool.filter((s) => !SAMPLE_FIRST.includes(s.id)).sort((a, b) => hash(key + a.id) - hash(key + b.id));
      const size = 4 + (h % 2);
      out = [...first, ...rest].slice(0, size).map((streamer, i) => ({
         streamer,
         hit: null,
         streams: 1 + ((h >> (i + 2)) % 3),
         year: String(2021 + ((h >> i) % 5)),
         rating: (h >> (i + 3)) % 4 === 0 ? null : 5 + ((h >> (i + 5)) % 6),
         sample: true,
      }));
   }
   sampleCache.set(cacheKey, out);
   return out;
}

// Реакции на тайтл без самого стримера ownerId. В разработке, если настоящих мало, — с примерами
export function reactionsFor(key, ownerId, { every = 1 } = {}) {
   const real = (index.get(key) || EMPTY).filter((r) => r.streamer.id !== ownerId);
   if (!DEV || real.length >= 4) return real.length ? real : EMPTY;
   const extra = samples(key, ownerId, every).filter((r) => !real.some((x) => x.streamer.id === r.streamer.id));
   if (!extra.length) return real.length ? real : EMPTY;
   return [...real, ...extra].slice(0, Math.max(real.length, 5));
}

// Хук для обложек: реакции тайтла (перерисовка, когда индекс догрузился)
export function useReactors(key, ownerId, options) {
   useSyncExternalStore(subscribe, () => version);
   return reactionsFor(key, ownerId, options);
}

// Оценка стримера для примера на обложке (только npm start, примерно у половины тайтлов без оценки)
export function sampleRating(key) {
   if (!DEV) return null;
   const h = hash("rating:" + key);
   return h % 2 ? null : 5 + (h % 6);
}

// Ссылка «где смотреть реакцию» для примера — поиск на YouTube
export const sampleHref = (r, title) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${r.streamer.name} реакция ${title.title}`)}`;
