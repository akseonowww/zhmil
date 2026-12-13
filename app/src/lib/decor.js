/*
 * Оформление из Telegram: лого и узор (фон из 2–5 эмодзи, стикеров или гифок вокруг лого, как в профиле Telegram).
 *
 *   Сайт (для всех) — public/data/decor.json, правится в менеджере /app/decor (только при разработке, npm start):
 *      { genres: { <жанр строчными>: Decor }, sections: { <ряд каталога>: Decor }, playlists: { <slug/slug>: Decor }, auction: Decor }
 *   Свои подборки в «Моё» — list.decor (этот браузер), фон аукциона — тоже свой (pages/Auction.jsx).
 *
 *   Decor = { logo: "tg:<id>", bg: ["tg:<id>", …до 5], tint: "color" }  — tint нет — узор ЧБ (силуэты), как весь сайт
 *   items = { "tg:<id>": { id, kind, type, src, thumb, emoji } } — сами штуки из оформления (пишет менеджер), чтобы
 *   сайту не грузить всю библиотеку public/tg/emoji.json (kit/decor.jsx → useTgMap)
 *
 *   useDecor() → весь файл ({} пока грузится); decorOf(decor, group, key);
 *   setDecorLocal(next) — сразу на странице, saveDecor(next) — и в файл (только в разработке, npm start).
 *   SECTIONS — ряды каталога, которым можно дать оформление (ключ, подпись, ?type= страницы раздела).
 */
import { useEffect, useSyncExternalStore } from "react";
import { href } from "./router.js";
import { publicUrl } from "./shared.js";

export const SECTIONS = [
   { key: "history", label: "Продолжить просмотр" },
   { key: "top", label: "Топ-10" },
   { key: "fresh", label: "Новинки на стримах" },
   { key: "franchises", label: "Франшизы" },
   { key: "films", label: "Кино", type: "film" },
   { key: "chronologies", label: "Хронологии" },
   { key: "anime", label: "Аниме", type: "anime" },
   { key: "genres", label: "Жанры" },
   { key: "other", label: "Сериалы и мульты" },
   { key: "games", label: "Игры", type: "game" },
   { key: "playlists", label: "Плейлисты" },
   { key: "streams", label: "Записи стримов" },
];
export const sectionByType = (type) => SECTIONS.find((s) => s.type === type) || null;

const EMPTY = {};
let decor = null;
let loading = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

function load() {
   if (!loading) {
      loading = fetch((import.meta.env.BASE_URL || "/") + "data/decor.json", { cache: "no-cache" })
         .then((response) => (response.ok ? response.json() : {}))
         .catch(() => ({}))
         .then((file) => {
            decor = file && typeof file === "object" ? { ...file, items: withUrls(file.items), listed: file.items ? listedIds(file) : null } : {};
            emit();
            return decor;
         });
   }
   return loading;
}

// Пути файлов в items — от public/ → полные адреса
function withUrls(items) {
   const out = {};
   for (const [id, item] of Object.entries(items || {})) out[id] = { ...item, src: item.src ? publicUrl(item.src) : "", thumb: item.thumb ? publicUrl(item.thumb) : "" };
   return out;
}

// Все tg:<id> оформления сайта. Если в decor.json есть items, то чего там нет — нет и в библиотеке (не ищем)
function listedIds(file) {
   const ids = new Set();
   for (const [key, group] of Object.entries(file)) {
      if (!group || typeof group !== "object" || key === "items") continue;
      for (const one of key === "auction" ? [group] : Object.values(group)) decorIds(one).forEach((id) => ids.add(id));
   }
   return ids;
}

// Загружен ли decor.json (пока нет — useDecor() отдаёт пустой объект)
export const decorLoaded = (value) => value !== EMPTY;

export function useDecor() {
   const value = useSyncExternalStore(
      (listener) => {
         listeners.add(listener);
         return () => listeners.delete(listener);
      },
      () => decor,
      () => null
   );
   useEffect(() => {
      if (!decor) load();
   }, []);
   return value || EMPTY;
}

export const genreKey = (name) => String(name || "").trim().toLowerCase();

// Оформление одной штуки или null (жанр — без регистра, плейлист — путь slug/slug)
export function decorOf(all, group, key) {
   if (!all) return null;
   const one = group === "auction" ? all.auction : all[group] && all[group][group === "genres" ? genreKey(key) : key];
   return hasDecor(one) ? one : null;
}

export const hasDecor = (one) => Boolean(one && (one.logo || (one.bg && one.bg.length)));

// Все tg:<id> в оформлении
export const decorIds = (one) => (one ? [one.logo, ...(one.bg || [])].filter(Boolean) : []);

/*
 * Сохранить оформление сайта: сразу на странице, файл — через сервер разработки (scripts/lib/tg-dev-api.mjs),
 * он же докачивает целиком файлы поставленных штук. → { ok, downloaded, warning } или ошибка.
 */
export function setDecorLocal(next) {
   decor = { ...next };
   emit();
}

// Сервер прислал штуки из сохранённого оформления — дописать к своим (само оформление на странице не трогаем)
function mergeItems(items) {
   if (!items || !decor) return;
   decor = { ...decor, items: { ...(decor.items || {}), ...withUrls(items) } };
   emit();
}

export async function saveDecor(next) {
   setDecorLocal(next);
   const { items, updatedAt, listed, ...body } = next; // eslint-disable-line no-unused-vars
   const response = await fetch((import.meta.env.BASE_URL || "/") + "api/decor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decor: body }) });
   const result = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
   if (!response.ok || result.error) throw new Error(result.error || `HTTP ${response.status}`);
   mergeItems(result.items);
   return result;
}

// Менеджер оформления на нужной штуке: /app/decor?g=genres&k=комедии
export const decorHref = (group, key) => href("", "decor") + "?" + new URLSearchParams(key ? { g: group, k: key } : { g: group }).toString();

// Запросы к API менеджера (только при разработке)
export async function tgApi(path, body) {
   const response = await fetch((import.meta.env.BASE_URL || "/") + "api/tg/" + path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
   const result = await response.json().catch(() => ({ error: response.status === 404 ? "API менеджера нет — открой сайт через npm start" : `HTTP ${response.status}` }));
   if (!response.ok || result.error) throw new Error(result.error || `HTTP ${response.status}`);
   return result;
}
