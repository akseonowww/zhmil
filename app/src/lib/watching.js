/*
 * Слайд заставки «Вы смотрите это на ЖМИЛЕВСКИЙ.РФ» (components/WatchingSlide.jsx): что на нём и цифры сайта.
 *
 *   watchingConfig(prefs) → { on, lead, brand, blocks: [{ id, stat, icon, emoji, label, value }] }
 *      Настраивается в /app/settings → «Заставка», хранится в prefs.watching (этот браузер).
 *      icon — ключ иконки (WatchingSlide.ICONS), emoji — «😎» или «tg:<id>» (эмодзи Telegram, скачанные к себе),
 *      label — своя подпись вместо «фильмов», value — текст блока «Свой текст».
 *   STATS — что может показать блок: записи, часы эфира, кино, аниме, игры…
 *   setSiteData(data) — App кладёт сюда загруженный каталог; useSiteNumbers() — цифры для блоков.
 *   useTgEmoji() — эмодзи Telegram из public/tg/emoji.json (скачивает скрипт npm run emoji).
 */
import { useEffect, useSyncExternalStore } from "react";
import { publicUrl } from "./shared.js";

const byType = (...types) => (data) => data.titles.filter((t) => types.includes(t.type)).length;

function yearsOf(data) {
   const years = data.streams.map((s) => Number(String(s.date || "").slice(0, 4))).filter(Boolean);
   return years.length ? new Date().getFullYear() - Math.min(...years) + 1 : 0;
}

// forms — склонение подписи: 1 фильм, 2 фильма, 5 фильмов
export const STATS = [
   { id: "streams", label: "Записи", forms: ["запись", "записи", "записей"], icon: "live", count: (d) => d.streams.length },
   { id: "hours", label: "Часы эфира", forms: ["час эфира", "часа эфира", "часов эфира"], icon: "time", count: (d) => Math.round(d.streams.reduce((n, s) => n + (s.duration || 0), 0) / 3600) },
   { id: "titles", label: "Всё подряд", forms: ["тайтл", "тайтла", "тайтлов"], icon: "play", count: (d) => d.titles.length },
   { id: "films", label: "Кино", forms: ["фильм", "фильма", "фильмов"], icon: "film", count: byType("film") },
   { id: "series", label: "Сериалы", forms: ["сериал", "сериала", "сериалов"], icon: "tv", count: byType("series") },
   { id: "anime", label: "Аниме", forms: ["аниме", "аниме", "аниме"], icon: "sword", count: byType("anime") },
   { id: "cartoons", label: "Мульты", forms: ["мультфильм", "мультфильма", "мультфильмов"], icon: "bear", count: byType("cartoon", "animated") },
   { id: "games", label: "Игры", forms: ["игра", "игры", "игр"], icon: "gamepad", count: byType("game") },
   { id: "videos", label: "Видео", forms: ["видео", "видео", "видео"], icon: "video", count: byType("video") },
   { id: "years", label: "Годы", forms: ["год стримов", "года стримов", "лет стримов"], icon: "calendar", count: yearsOf },
   { id: "custom", label: "Свой текст", forms: null, icon: "sparkle" },
];
export const statOf = (id) => STATS.find((s) => s.id === id) || STATS[0];

export const DEFAULT_WATCHING = {
   on: true,
   lead: "Вы смотрите это на",
   brand: "",
   blocks: [
      { id: "b1", stat: "streams" },
      { id: "b2", stat: "films" },
      { id: "b3", stat: "anime" },
      { id: "b4", stat: "games" },
   ],
};

export function watchingConfig(prefs) {
   const saved = (prefs && prefs.watching) || {};
   return { ...DEFAULT_WATCHING, ...saved, blocks: Array.isArray(saved.blocks) ? saved.blocks : DEFAULT_WATCHING.blocks };
}

export function plural(n, [one, few, many]) {
   const m10 = n % 10;
   const m100 = n % 100;
   return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}

/*
 * Что написано в блоке: { value: "2 262", number: 2262 (для отсчёта в заставке) или null, label: "записей", icon }
 * numbers — из useSiteNumbers() (пока каталог не загрузился — null, вместо цифры «—»)
 */
export function blockText(block, numbers) {
   const stat = statOf(block.stat);
   const icon = block.icon || stat.icon;
   if (stat.id === "custom") {
      const value = String(block.value || "").trim();
      const number = /^\d+$/.test(value) ? Number(value) : null;
      return { value: number != null ? number.toLocaleString("ru-RU") : value, number, label: block.label || "", icon };
   }
   const number = numbers && Number.isFinite(numbers[stat.id]) ? numbers[stat.id] : null;
   return {
      value: number != null ? number.toLocaleString("ru-RU") : "—",
      number,
      label: block.label || (number != null ? plural(number, stat.forms) : stat.forms[2]),
      icon,
   };
}

// ---------- цифры сайта ----------

let siteData = null;
const listeners = new Set();
const cache = new WeakMap();

export function setSiteData(data) {
   if (!data || data === siteData) return;
   siteData = data;
   listeners.forEach((listener) => listener());
}

export function numbersOf(data) {
   if (!data) return null;
   if (!cache.has(data)) {
      const numbers = {};
      STATS.forEach((stat) => stat.count && (numbers[stat.id] = stat.count(data)));
      cache.set(data, numbers);
   }
   return cache.get(data);
}

export function useSiteNumbers() {
   const data = useSyncExternalStore(
      (listener) => {
         listeners.add(listener);
         return () => listeners.delete(listener);
      },
      () => siteData,
      () => null
   );
   return numbersOf(data);
}

// ---------- эмодзи Telegram, скачанные к себе ----------

/*
 * Библиотека public/tg/emoji.json (формат — app/scripts/lib/tg-library.mjs): эмодзи, стикеры, гифки, картинки.
 * У наборов из менеджера оформления сначала есть только превью (thumb) — src появляется, когда штуку поставили
 * в оформление. reloadTgEmoji() — перечитать (менеджер /app/decor после «Забрать из бота» и наборов).
 */
let tgLoad = null;
let tgItems = null;
const tgListeners = new Set();
export function loadTgEmoji() {
   if (!tgLoad) {
      tgLoad = fetch(publicUrl("tg/emoji.json"), { cache: "no-cache" })
         .then((response) => (response.ok ? response.json() : { items: [] }))
         .then((file) => {
            const sets = (file.sets && !Array.isArray(file.sets) && file.sets) || {};
            return (file.items || []).map((item) => ({ ...item, kind: item.kind || "emoji", src: item.src ? publicUrl(item.src) : "", thumb: item.thumb ? publicUrl(item.thumb) : "", setTitle: item.set ? sets[item.set] || item.set : "" }));
         })
         .catch(() => [])
         .then((list) => {
            tgItems = list;
            tgListeners.forEach((fn) => fn());
            return list;
         });
   }
   return tgLoad;
}

export function reloadTgEmoji() {
   tgLoad = null;
   return loadTgEmoji();
}

// [{ id, kind: emoji|sticker|gif|image, emoji, type: webp|webm|tgs|mp4|gif|jpg|png, src, thumb, set, setTitle, from, via }] — пока грузится — null
// enabled: false — не грузить (оформлению хватает штук из decor.json, lib/decor.js)
export function useTgEmoji(enabled = true) {
   const items = useSyncExternalStore(
      (listener) => {
         tgListeners.add(listener);
         return () => tgListeners.delete(listener);
      },
      () => tgItems,
      () => null
   );
   useEffect(() => {
      if (enabled && !tgItems) loadTgEmoji();
   }, [enabled]);
   return items;
}
