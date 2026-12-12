/*
 * Личное зрителя — в localStorage браузера. Ключи те же, что у lite-версии,
 * поэтому история, позиции и статусы видны в обеих версиях.
 *
 *   zhmil.watch         { id записи: секунда, где остановился }
 *   zhmil.history       { id записи: { openedAt } }
 *   zhmil.media-status  { "title:<ключ>" | "stream:<id>": статус }
 *   zhmil.marks         { id записи: [{ t, label }] } — свои таймкоды
 *   zhmil.seen          { "<ключ тайтла>": ["1:5", "1:6"] } — серии, отмеченные как просмотренные
 *   zhmil.lists         { "<id>": { name, items: ["s:<id записи>" | "t:<ключ тайтла>"], createdAt, kind?: "playlist" | "franchise",
 *                         cover?, banner? (ссылка или картинка с компьютера) } } —
 *                       свои плейлисты как на YouTube; «Смотреть позже» (id later) есть всегда
 *   zhmil.chrono        { "<id>": { name, note, order, items: [{ s, t, e, date, label, note }], createdAt } } —
 *                       свои хронологии (конструктор во «Моё»; s — id записи, t/e — секунды, date — дата события)
 *   zhmil.edits         { stamp, items: { … } } — правки каталога для Google Таблицы (lib/edits.js)
 *   zhmil.sync          { url, secret } — куда отправлять правки (Apps Script), если сайт не на своём компьютере
 *   zhmil.prefs         настройки (/app/settings): { seed: "#6750a4", palette: "tonal", contrast: 0, surface: "black",
 *                       shape: "android", slides, autoplay, intro, hideHeader, overlayScroll (false — выключено), details: "cards" }
 */
import { useSyncExternalStore } from "react";

const listeners = new Map(); // ключ → Set(callback)
const snapshots = new Map(); // ключ → { raw, value }

function read(key) {
   let raw = null;
   try {
      raw = localStorage.getItem(key);
   } catch {
      // приватный режим / запрет — живём без сохранения
   }
   const cached = snapshots.get(key);
   if (cached && cached.raw === raw) return cached.value;
   let value = {};
   try {
      value = JSON.parse(raw) || {};
   } catch {
      value = {};
   }
   snapshots.set(key, { raw, value });
   return value;
}

function write(key, value) {
   try {
      localStorage.setItem(key, JSON.stringify(value));
   } catch {
      snapshots.set(key, { raw: JSON.stringify(value), value });
   }
   (listeners.get(key) || []).forEach((callback) => callback());
}

// Изменения из другой вкладки (или из lite, открытой рядом)
window.addEventListener("storage", (event) => {
   if (event.key && listeners.has(event.key)) listeners.get(event.key).forEach((callback) => callback());
});

// Прочитать без подписки (вне компонентов)
export const peekStore = (key) => read(key);

export function useStore(key) {
   return useSyncExternalStore(
      (callback) => {
         if (!listeners.has(key)) listeners.set(key, new Set());
         listeners.get(key).add(callback);
         return () => listeners.get(key).delete(callback);
      },
      () => read(key),
      () => ({})
   );
}

export function updateStore(key, change) {
   const next = change({ ...read(key) });
   write(key, next);
}

export const KEYS = {
   watch: "zhmil.watch",
   history: "zhmil.history",
   status: "zhmil.media-status",
   marks: "zhmil.marks",
   seen: "zhmil.seen",
   lists: "zhmil.lists",
   chrono: "zhmil.chrono",
   edits: "zhmil.edits",
   sync: "zhmil.sync",
   prefs: "zhmil.prefs",
};

export const setPref = (name, value) => updateStore(KEYS.prefs, (all) => ({ ...all, [name]: value }));

// ---------------- свои плейлисты ----------------

export const LATER = "later";

// Плейлист идёт с начала: первое добавленное — первым, новое — в конец. Раньше новое вставлялось в начало, и плейлист
// открывался «с конца»; такие старые списки (без ordered) читаются задом наперёд и при первой правке переворачиваются
const inOrder = (list) => (list.ordered ? list.items || [] : (list.items || []).slice().reverse());

// [{ id, name, items }] — «Смотреть позже» первым, остальные по времени создания
export function listsOf(all) {
   const later = all[LATER] || { name: "Смотреть позже", items: [], ordered: true };
   const rest = Object.entries(all)
      .filter(([id]) => id !== LATER)
      .map(([id, l]) => ({ id, ...l, items: inOrder(l) }))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
   return [{ id: LATER, ...later, items: inOrder(later), name: "Смотреть позже" }, ...rest];
}

export function toggleInList(listId, item) {
   updateStore(KEYS.lists, (all) => {
      const list = all[listId] || { name: listId === LATER ? "Смотреть позже" : "Плейлист", items: [], createdAt: Date.now(), ordered: true };
      const current = inOrder(list);
      const items = current.includes(item) ? current.filter((x) => x !== item) : [...current, item];
      return { ...all, [listId]: { ...list, items, ordered: true } };
   });
}

// Новый плейлист (сразу с первым элементом, если есть) — возвращает id
export function createList(name, item = null) {
   const id = "l" + Date.now().toString(36);
   updateStore(KEYS.lists, (all) => ({ ...all, [id]: { name: name.trim() || "Плейлист", items: item ? [item] : [], createdAt: Date.now(), ordered: true } }));
   return id;
}

// Поменять плейлист: имя, вид (плейлист / франшиза), обложку, шапку
export function updateList(listId, change) {
   updateStore(KEYS.lists, (all) => {
      const list = all[listId] || { name: "Смотреть позже", items: [], createdAt: Date.now() };
      return { ...all, [listId]: change({ ...list }) };
   });
}

export function removeList(listId) {
   updateStore(KEYS.lists, (all) => {
      delete all[listId];
      return all;
   });
}

// Два плейлиста тайтла — и всё: «Буду смотреть» и «Смотреть сейчас» (кнопки в карточке, ряды во «Моё»).
// Старые статусы (понравилось, бросил…) в браузере остаются, но больше нигде не показываются
export const MEDIA_STATUSES = [
   { id: "watchlist", label: "Буду смотреть" },
   { id: "watching", label: "Смотреть сейчас" },
];

// Плеер сообщает время по несколько раз в секунду — пишем не чаще раза в 5 секунд
const lastSaved = new Map();
export function savePosition(streamId, seconds) {
   const now = Date.now();
   if (now - (lastSaved.get(streamId) || 0) < 5000) return;
   lastSaved.set(streamId, now);
   updateStore(KEYS.watch, (all) => ({ ...all, [streamId]: Math.floor(seconds) }));
}

export function rememberOpened(streamId) {
   updateStore(KEYS.history, (all) => ({ ...all, [streamId]: { openedAt: Date.now() } }));
}

export function setStatus(key, status) {
   updateStore(KEYS.status, (all) => {
      if (status) all[key] = status;
      else delete all[key];
      return all;
   });
}

export function toggleSeen(titleKey, season, episode) {
   updateStore(KEYS.seen, (all) => {
      const id = `${season}:${episode}`;
      const list = new Set(all[titleKey] || []);
      if (list.has(id)) list.delete(id);
      else list.add(id);
      all[titleKey] = Array.from(list);
      return all;
   });
}

// ---------------- свои хронологии ----------------

export function createChrono(name, item = null) {
   const id = "c" + Date.now().toString(36);
   updateStore(KEYS.chrono, (all) => ({ ...all, [id]: { name: name.trim() || "Моя хронология", note: "", order: "date", items: item ? [item] : [], createdAt: Date.now() } }));
   return id;
}

export function updateChrono(id, change) {
   updateStore(KEYS.chrono, (all) => {
      if (!all[id]) return all;
      return { ...all, [id]: change({ ...all[id], items: (all[id].items || []).slice() }) };
   });
}

// Добавить видео (или убрать, если оно уже есть с тем же началом)
export function toggleInChrono(id, item) {
   updateChrono(id, (c) => {
      const at = c.items.findIndex((x) => x.s === item.s && (x.t || 0) === (item.t || 0));
      if (at >= 0) c.items.splice(at, 1);
      else c.items.push(item);
      return c;
   });
}

export function removeChrono(id) {
   updateStore(KEYS.chrono, (all) => {
      delete all[id];
      return all;
   });
}
