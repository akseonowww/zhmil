/*
 * Адреса app — обычные пути (без #), схема каталога общая с lite (lite/js/links.js):
 *
 *   /app/                                главная (первый стример), /app/@2txt — главная другого стримера
 *   /app/auction, /app/kit               помойный аукцион, UI-кит
 *   /app/chrono/<id>                     хронология (видео по порядку), /app/franchise/<slug> — франшиза
 *   /app/cat                             каталог всех стримеров, /app/cat/@Жмиль — одного (@zhmil → @Жмиль)
 *   /app/cat/@Жмиль/707636?e=s2e24       фильм/сериал (блок вверху каталога; по клику — под рядом)
 *   /app/cat/@Жмиль/g/мафия-2?e=7        игра, 7-я часть
 *   /app/cat/@Жмиль/p/дудь               плейлист
 *   /app/cat/@Жмиль/s                    все записи
 *   /app/cat/@Жмиль/s/<id>?t=23m40s      страница записи с 23:40 (открытая из каталога — блоком под рядом)
 *   ?tag=аниме ?q=… ?type=film ?mode=mine фильтры каталога
 *
 * Старые адреса #/zhmil/catalog?tag=… перекидывает App.jsx (CatLinks.fromAppHash).
 * Сервер отдаёт index.html на любой /app/… (lite/tools/server.mjs, на Vercel — rewrite в vercel.json).
 */
import { useSyncExternalStore } from "react";
import CatLinks from "./links.js";
import { DEV } from "./dev.js";

export const APP = String(import.meta.env.BASE_URL || "/app/").replace(/\/+$/, "") || "";
export const CAT = APP + "/cat";

// ---------------- стримеры и тайтлы (чтобы строить красивые адреса) ----------------

let streamerList = [];
let version = 0;
const titleIds = new Map(); // ключ тайтла → { id, kind }: 707636 или «мафия-2» (игра)

// Вызывается из App во время отрисовки — без оповещения: новый version и так попадёт в снимок адреса
export function setStreamers(list) {
   if (list === streamerList) return;
   streamerList = list || [];
   version++;
}

export function registerTitles(titles) {
   for (const title of titles || []) {
      const route = CatLinks.titleRoute("", title);
      titleIds.set(title.key, { id: route.id, kind: route.kind });
   }
}

const DEFAULT = () => streamerList[0] || null;
const byId = (id) => streamerList.find((s) => s.id === id) || null;
// id стримера → ник в адресе; "" и "all" — все стримеры
const nickFor = (id) => (!id || id === "all" ? "" : CatLinks.nickOf(byId(id) || { id }));

// ---------------- адрес → маршрут ----------------

function safeDecode(text) {
   try {
      return decodeURI(text);
   } catch {
      return text;
   }
}

/*
 * { page, streamer, all, nick, unknown, param, query, cat }
 *   page     — home | catalog | records | watch | auction | kit | base (база — таблица каталога, pages/Base.jsx)
 *   streamer — id стримера ("" — все стримеры в каталоге)
 *   cat      — маршрут каталога (CatLinks.parse) или null
 */
export function parseRoute(loc = window.location, state = window.history.state) {
   const path = safeDecode(loc.pathname);
   const query = new URLSearchParams(loc.search);
   const cat = CatLinks.parse(path, loc.search, CAT);
   if (cat) {
      const found = cat.nick ? CatLinks.findStreamer(cat.nick, streamerList) : null;
      // Запись, открытая кликом в каталоге, остаётся блоком в каталоге; по ссылке — страница записи
      const inCatalog = state && state.view === "catalog";
      // «Все записи» — только в разработке; на сайте этот адрес показывает каталог с тем же поиском и тегом
      const page = cat.kind === "records" ? (DEV ? "records" : "catalog") : cat.kind === "stream" && !inCatalog ? "watch" : "catalog";
      return {
         page,
         cat,
         nick: cat.nick,
         streamer: found ? found.id : "",
         all: !cat.nick,
         unknown: Boolean(cat.nick && streamerList.length && !found),
         param: cat.kind === "stream" ? cat.id : "",
         query,
      };
   }
   const rest = path.startsWith(APP) ? path.slice(APP.length) : path;
   const parts = rest.split("/").filter(Boolean);
   const nick = parts[0] && parts[0].charAt(0) === "@" ? parts.shift().slice(1) : "";
   const found = nick ? CatLinks.findStreamer(nick, streamerList) : DEFAULT();
   return {
      page: parts[0] || "home",
      cat: null,
      nick,
      streamer: found ? found.id : "",
      all: false,
      unknown: Boolean(nick && streamerList.length && !found),
      param: parts.slice(1).join("/"),
      query,
   };
}

const listeners = new Set();
function notify() {
   listeners.forEach((fn) => fn());
}
function subscribe(callback) {
   listeners.add(callback);
   window.addEventListener("popstate", callback);
   return () => {
      listeners.delete(callback);
      window.removeEventListener("popstate", callback);
   };
}

const snapshot = () => window.location.pathname + window.location.search + "|" + ((window.history.state && window.history.state.view) || "") + "|" + version;
let lastKey = null;
let lastRoute = null;

export function useRoute() {
   const key = useSyncExternalStore(subscribe, snapshot, () => "");
   if (key !== lastKey) {
      lastKey = key;
      lastRoute = parseRoute();
   }
   return lastRoute;
}

// ---------------- маршрут → адрес ----------------

const cleanQuery = (query) => {
   const result = {};
   for (const [key, value] of Object.entries(query || {})) if (value !== undefined && value !== null && value !== "") result[key] = value;
   return result;
};

/*
 * Старый вызов, новые адреса:
 *   href("zhmil")                                → /app/
 *   href("zhmil", "catalog", "", { tag: "Аниме" }) → /app/cat/@Жмиль?tag=аниме
 *   href("zhmil", "catalog", "", { t: "казино" })  → /app/cat/@Жмиль/<id Кинопоиска или казино>
 *   href("zhmil", "watch", id, { at: 90 })        → /app/cat/@Жмиль/s/<id>?t=1m30s
 *   href("zhmil", "records")                     → /app/cat/@Жмиль/s
 */
export function href(streamer, page = "home", param = "", query = {}) {
   const nick = nickFor(streamer);
   const { t, s, at, tag, q, ...rest } = cleanQuery(query);
   if (!page || page === "home") return APP + "/" + (!streamer || (DEFAULT() && DEFAULT().id === streamer) ? "" : "@" + nick);
   if (page === "auction" || page === "kit" || page === "history" || page === "base" || page === "settings" || page === "decor") return APP + "/" + page;
   if (page === "chrono" || page === "franchise") return APP + "/" + page + (param ? "/" + encodeURIComponent(param) : "");
   if (page === "watch") return catHref(streamer, { kind: "stream", id: param, time: CatLinks.parseTime(at) });
   if (page === "records") return catHref(streamer, { kind: "records", tag: tag ? String(tag).toLowerCase() : "", q, extra: rest });
   if (page === "catalog") {
      if (t) return titleHref(streamer, t);
      if (s) return streamHref(streamer, s);
      return catHref(streamer, { kind: "catalog", tag: tag ? String(tag).toLowerCase() : "", q, extra: rest });
   }
   return APP + "/" + page;
}

export function catHref(streamer, route) {
   return CatLinks.build(CAT, Object.assign({}, route, { nick: (route && route.nick) || nickFor(streamer) }));
}

// Тайтл (объект или ключ) → /cat/@ник/<id> или /cat/@ник/g/<игра>
export function titleHref(streamer, title, episode) {
   if (title && typeof title === "object") {
      const { kind, id } = CatLinks.titleRoute("", title);
      return catHref(streamer, { kind, id, episode });
   }
   const known = titleIds.get(title);
   return catHref(streamer, known ? { kind: known.kind, id: known.id, episode } : { kind: "title", id: CatLinks.slug(title), episode });
}

export const streamHref = (streamer, id, time) => catHref(streamer, { kind: "stream", id, time: time || null });

// Страница видео (кинотеатр + лента): list — очередь «chrono:<id>», которую лента играет по порядку
export function watchHref(streamer, id, { time = null, list = "" } = {}) {
   const url = streamHref(streamer, id, time);
   return list ? url + (url.includes("?") ? "&" : "?") + "list=" + encodeURIComponent(list) : url;
}
export const chronoHref = (id) => APP + "/chrono/" + encodeURIComponent(id);
export const franchiseHref = (key) => APP + "/franchise/" + encodeURIComponent(key);
export const playlistHref = (streamer, slugs) => catHref(streamer, { kind: "playlist", slugs: [].concat(slugs) });

// ---------------- переходы ----------------

// navigate(url) — новый адрес без перезагрузки; replace — без новой строки в истории; state — для parseRoute
export function navigate(to, { replace = false, state = null } = {}) {
   const target = new URL(to, window.location.href);
   const same = target.pathname + target.search === window.location.pathname + window.location.search;
   const sameState = JSON.stringify(state || null) === JSON.stringify(window.history.state || null);
   if (same && sameState) return;
   // Тот же адрес, другое состояние (блок записи → страница записи) — без новой строки в истории
   window.history[replace || same ? "replaceState" : "pushState"](state, "", target.pathname + target.search + target.hash);
   notify();
}

// Поменять только параметры текущего адреса: setQuery({ tag: "аниме" })
export function setQuery(changes, options) {
   const params = new URLSearchParams(window.location.search);
   for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === null || value === "") params.delete(key);
      else params.set(key, value);
   }
   const text = params.toString();
   navigate(window.location.pathname + (text ? "?" + text : ""), options);
}

// Открыть тайтл откуда угодно (поиск, аукцион): каталог текущего стримера, блок тайтла сверху
export function openTitle(title) {
   const route = parseRoute();
   navigate(titleHref(route.streamer || (DEFAULT() && DEFAULT().id), title));
}
