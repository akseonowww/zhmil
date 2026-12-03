/*
 * Личное зрителя — в localStorage браузера. Ключи те же, что у lite-версии,
 * поэтому история, позиции и статусы видны в обеих версиях.
 *
 *   zhmil.watch         { id записи: секунда, где остановился }
 *   zhmil.history       { id записи: { openedAt } }
 *   zhmil.media-status  { "title:<ключ>" | "stream:<id>": статус }
 *   zhmil.marks         { id записи: [{ t, label }] } — свои таймкоды
 *   zhmil.seen          { "<ключ тайтла>": ["1:5", "1:6"] } — серии, отмеченные как просмотренные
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
};

export const MEDIA_STATUSES = [
   { id: "watchlist", label: "Буду смотреть" },
   { id: "liked", label: "Понравилось" },
   { id: "finished", label: "Досмотрел" },
   { id: "dropped", label: "Бросил" },
   { id: "disliked", label: "Не понравилось" },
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
