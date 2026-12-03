/*
 * Маршруты через # — работают на любом статическом хостинге без настройки сервера.
 *
 *   #/zhmil                       главная стримера
 *   #/zhmil/catalog?tag=Аниме      каталог (q — поиск, tag — тег, type — тип)
 *   #/zhmil/records               все записи
 *   #/zhmil/watch/-123_456?at=90  запись с 90-й секунды
 *   …?t=<ключ тайтла>             поверх любой страницы открыта карточка тайтла
 */
import { useSyncExternalStore } from "react";

function subscribe(callback) {
   window.addEventListener("hashchange", callback);
   return () => window.removeEventListener("hashchange", callback);
}

const getHash = () => window.location.hash;

let lastHash = null;
let lastRoute = null;

export function parseRoute(hash) {
   const [pathPart, query = ""] = String(hash || "").replace(/^#\/?/, "").split("?");
   const parts = pathPart.split("/").filter(Boolean).map(safeDecode);
   return {
      streamer: parts[0] || "",
      page: parts[1] || "home",
      param: parts.slice(2).join("/"),
      query: new URLSearchParams(query),
   };
}

export function useRoute() {
   const hash = useSyncExternalStore(subscribe, getHash, () => "");
   if (hash !== lastHash) {
      lastHash = hash;
      lastRoute = parseRoute(hash);
   }
   return lastRoute;
}

// href("zhmil", "watch", id, { at: 90 }) → "#/zhmil/watch/id?at=90"
export function href(streamer, page = "", param = "", query = {}) {
   const parts = [streamer, page === "home" ? "" : page, param].filter(Boolean).map(encodeURIComponent);
   const search = new URLSearchParams();
   for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== "") search.set(key, value);
   }
   const text = search.toString();
   return "#/" + parts.join("/") + (text ? "?" + text : "");
}

export function navigate(to, { replace = false } = {}) {
   if (to === window.location.hash) return;
   if (replace) window.location.replace(to);
   else window.location.hash = to.replace(/^#/, "");
}

// Поменять только параметры запроса текущей страницы: setQuery({ t: "казино" })
export function setQuery(changes, options) {
   const route = parseRoute(window.location.hash);
   const query = Object.fromEntries(route.query.entries());
   for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === null || value === "") delete query[key];
      else query[key] = value;
   }
   navigate(href(route.streamer, route.page, route.param, query), options);
}

function safeDecode(part) {
   try {
      return decodeURIComponent(part);
   } catch {
      return part;
   }
}

/*
 * Карточка тайтла поверх страницы. Если открыли кликом на сайте — «Закрыть» = шаг назад
 * в истории (кнопка «Назад» в браузере тоже закрывает карточку). Если пришли по ссылке — просто убираем ?t.
 */
let titleOpenedHere = false;

export function openTitle(key) {
   titleOpenedHere = true;
   setQuery({ t: key });
}

export function closeTitle() {
   if (titleOpenedHere) {
      titleOpenedHere = false;
      window.history.back();
   } else {
      setQuery({ t: "" }, { replace: true });
   }
}

window.addEventListener("hashchange", () => {
   if (!/[?&]t=/.test(window.location.hash)) titleOpenedHere = false;
});
