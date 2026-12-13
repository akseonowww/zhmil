/*
 * Правки каталога прямо с сайта → Google Таблица.
 *
 *   Где правят: «✎ Править» в карточке фильма / записи и база /app/base (таблица как в Google).
 *   Что хранится (localStorage zhmil.edits): { stamp, items: { "<id>": edit } }
 *     edit = { row, s, key, t0, rec, name, values: { start: "1:23:45", rating: "8" }, base: {…}, at, sentAt }
 *       row    — номер строки в Google Таблице (нет — строка новая, допишется в конец)
 *       s, key, t0 — запись, ключ тайтла и начало куска на сайте: так правка находит свой кусок
 *       values — колонки по ключам COLUMNS (С, По, Серии…), base — что было до правки
 *   Пока правку не забрали из таблицы обратно, сайт показывает её поверх данных (applyEdits — в lib/data.js).
 *
 *   «Синхронизировать» (syncEdits):
 *     — сайт на своём компьютере (npm start): правки уходят на /api/sheet-push, сервер сам пишет их в таблицу
 *       (SHEET_SYNC_URL и SHEET_SYNC_SECRET в .env), забирает таблицу обратно и пересобирает данные;
 *     — сайт в интернете: правки уходят прямо в Apps Script (адрес и пароль — «Подключить таблицу» в базе).
 *   Скрипт для таблицы — lite/tools/sheet-sync.gs (там же — как подключить за 3 минуты).
 */
import { useEffect, useState } from "react";
import Sheet from "./sheet.js";
import TitleParser from "./parser.js";
import { shared } from "./shared.js";
import { useStore, peekStore, updateStore, KEYS } from "./store.js";
import { formatTime } from "./format.js";

// Колонки таблицы: ключ → название в первой строке (настоящие названия берутся из sheet-table.json)
export const COLUMNS = {
   who: "Кто",
   rec: "Запись",
   date: "Дата",
   name: "Что смотрели",
   kp: "КП / ссылка",
   info: "Вручную",
   type: "Тип",
   eps: "Серии",
   start: "С",
   end: "По",
   src: "Ещё источники",
   rating: "Ж",
   warn: "Предупреждения",
   hide: "Скрыть",
};

// Что правится из карточки (остальное — в базе)
export const CARD_FIELDS = ["start", "end", "eps", "rating", "kp", "src", "warn", "hide"];

const EMPTY = { stamp: 0, items: {} };

export function useEdits() {
   const all = useStore(KEYS.edits);
   return all && all.items ? all : EMPTY;
}
export const peekEdits = () => {
   const all = peekStore(KEYS.edits);
   return all && all.items ? all : EMPTY;
};

const change = (fn) =>
   updateStore(KEYS.edits, (all) => {
      const items = { ...((all && all.items) || {}) };
      fn(items);
      return { stamp: Date.now(), items };
   });

// id правки: строка таблицы или кусок на сайте
export const pieceKey = (s, key, t0) => `k:${s}|${key}|${t0 || 0}`;
export const editId = ({ row, s, key, t0 }) => (row ? "r" + row : pieceKey(s, key, t0));

/*
 * Сохранить правку. values — только изменённые колонки ({ start: "1:02:03" }), base — что было.
 * Значение, вернувшееся к исходному, из правки убирается; пустая правка удаляется целиком.
 */
export function saveEdit(target, values, base = {}) {
   const id = editId(target);
   change((items) => {
      const old = items[id] || {};
      const merged = { ...(old.values || {}), ...values };
      const bases = { ...base, ...(old.base || {}) };
      for (const k of Object.keys(merged)) if (String(merged[k] ?? "") === String(bases[k] ?? "")) delete merged[k];
      if (!Object.keys(merged).length && target.row) {
         delete items[id];
         return;
      }
      items[id] = { ...old, ...target, values: merged, base: bases, at: Date.now(), sentAt: null };
   });
}

export function dropEdit(id) {
   change((items) => delete items[id]);
}

export function dropSent() {
   change((items) => {
      for (const [id, e] of Object.entries(items)) if (e.sentAt) delete items[id];
   });
}

export const pendingCount = (edits) => Object.values(edits.items).filter((e) => !e.sentAt).length;

// Правка куска на сайте: по строке таблицы, по ключу куска или по «Записи» + названию из базы
export function editFor(items, w, titleKey) {
   if (w.row && items["r" + w.row]) return items["r" + w.row];
   const direct = items[pieceKey(w.s, titleKey, w.t)];
   if (direct) return direct;
   for (const e of Object.values(items)) {
      // Правка из карточки, когда у сайта ещё нет номера строки
      if (e.s) {
         if (e.s === w.s && e.key === titleKey && (e.t0 || 0) === (w.t || 0)) return e;
         continue;
      }
      // Правка из базы: «Запись» + «Что смотрели»
      if (e.name && e.rec && TitleParser.key(e.name) === titleKey && Sheet.recordId(e.rec, String(w.s).split("_")[0]) === w.s) return e;
   }
   return null;
}

/*
 * Правки поверх сырого catalog.json (до разбора в lib/data.js): меняем начало, конец, серии, источники,
 * предупреждения, оценку и «Скрыть». Название, тип и номер КП — после того, как таблица заберётся обратно.
 */
export function applyEdits(catalog, edits) {
   const items = edits && edits.items;
   if (!catalog || !items || !Object.keys(items).length) return catalog;
   const titles = (catalog.titles || []).map((t) => {
      let rating = t.zhmilRating;
      let changed = false;
      const watch = [];
      for (const w of t.watch || []) {
         const e = editFor(items, w, t.key);
         if (!e) {
            watch.push(w);
            continue;
         }
         changed = true;
         const v = e.values || {};
         if (v.hide && /^(true|истина|1|да|x|х|\+|yes)$/i.test(String(v.hide).trim())) continue;
         const next = { ...w, edited: true };
         if ("start" in v) next.t = Sheet.parseTime(v.start) || null;
         if ("end" in v) next.e = Sheet.parseTime(v.end) || null;
         if ("eps" in v) {
            const { season, episodes } = Sheet.parseEpisodes(v.eps);
            next.season = season;
            next.ep = episodes;
         }
         if ("src" in v) next.src = Sheet.sources(v.src);
         if ("warn" in v) next.warn = v.warn || null;
         if ("rating" in v) {
            const r = parseFloat(String(v.rating).replace(",", "."));
            rating = Number.isFinite(r) && r > 0 ? Math.min(10, r) : null;
         }
         watch.push(next);
      }
      return changed ? { ...t, watch, zhmilRating: rating } : t;
   });
   return { ...catalog, titles };
}

// ---------------- копия таблицы (lite/data/sheet-table.json, её кладёт npm run sheet) ----------------

let tablePromise = null;
export function loadTable(force = false) {
   if (!tablePromise || force) {
      tablePromise = fetch(shared("data/sheet-table.json") + (force ? "?" + Date.now() : ""), { cache: "no-store" })
         .then((r) => (r.ok ? r.json() : null))
         .catch(() => null);
   }
   return tablePromise;
}

// { table, loading } — null, если файла нет (npm run sheet ещё не запускали)
export function useTable() {
   const [state, setState] = useState({ table: undefined });
   useEffect(() => {
      let alive = true;
      loadTable().then((table) => alive && setState({ table }));
      return () => {
         alive = false;
      };
   }, []);
   return { table: state.table || null, loading: state.table === undefined };
}

// Колонка по ключу (start, end…) или по названию (колонки, которых сайт не знает, — по названию)
const columnIndex = (table, key) => {
   if (!table || !table.keys) return -1;
   const i = table.keys.indexOf(key);
   return i >= 0 ? i : table.columns.indexOf(key);
};
export const keyOfColumn = (table, i) => (table.keys && table.keys[i]) || table.columns[i];
export const titleOfColumn = (table, key) => {
   const i = columnIndex(table, key);
   return i >= 0 ? table.columns[i] : COLUMNS[key] || key;
};
export const cellOf = (table, row, key) => {
   const i = columnIndex(table, key);
   return i >= 0 && row ? row.cells[i] || "" : "";
};

// Строка таблицы для куска: по номеру строки, иначе по «Записи» и названию
export function findRow(table, { row, s, key }) {
   if (!table) return null;
   if (row) return table.rows.find((r) => r.row === row) || null;
   const owner = String(s).split("_")[0];
   return (
      table.rows.find((r) => {
         const rec = cellOf(table, r, "rec");
         const name = cellOf(table, r, "name");
         return name && Sheet.recordId(rec, owner) === s && TitleParser.key(name) === key;
      }) || null
   );
}

// Значения куска для формы: правка → строка таблицы → данные сайта
export function valuesOf({ table, row, piece, title, edit }) {
   const base = {};
   if (row) for (const k of Object.keys(COLUMNS)) base[k] = cellOf(table, row, k);
   else if (piece) {
      base.start = piece.start ? formatTime(piece.start) : "";
      base.end = piece.end ? formatTime(piece.end) : "";
      base.eps = piece.episodes && piece.episodes.length ? Sheet.formatEpisodes(piece.season, piece.episodes) : "";
      base.rating = title && title.zhmilRating != null ? String(title.zhmilRating) : "";
      base.kp = title && title.kp ? String(title.kp) : "";
      base.src = (piece.sources || []).map((x) => [x.label, x.name, x.url].filter(Boolean).join(" ")).join("\n");
      base.warn = piece.warn || "";
      base.hide = "";
   }
   return { base, values: { ...base, ...((edit && edit.values) || {}) } };
}

// ---------------- отправка в Google Таблицу ----------------

export const useSyncSettings = () => useStore(KEYS.sync);
export const saveSyncSettings = (settings) => updateStore(KEYS.sync, () => settings);

/*
 * Отправить неотправленные правки. Возвращает { ok, message, pulled }.
 * pulled — таблица уже забрана обратно и данные сайта пересобраны (локальный сервер): правки можно убрать.
 */
export async function syncEdits() {
   const { items } = peekEdits();
   const table = await loadTable();
   const list = Object.entries(items).filter(([, e]) => !e.sentAt);
   if (!list.length) return { ok: true, message: "Нечего отправлять — все правки уже в таблице." };

   const titled = (values) => Object.fromEntries(Object.entries(values).map(([k, v]) => [titleOfColumn(table, k), v]));
   const updates = [];
   const appends = [];
   for (const [id, e] of list) {
      if (e.row) updates.push({ row: e.row, values: titled(e.values) });
      else appends.push({ id, values: titled({ ...(e.identity || {}), ...e.values }) });
   }
   const body = { updates, appends };
   const settings = peekStore(KEYS.sync) || {};

   let result;
   try {
      if (settings.url) {
         // Прямо в Apps Script: text/plain — без предварительного запроса, ответ читается после редиректа Google
         const response = await fetch(settings.url, { method: "POST", redirect: "follow", body: JSON.stringify({ ...body, secret: settings.secret || "" }) });
         result = await readJsonAnswer(response);
      } else {
         const response = await fetch("/api/sheet-push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
         if (response.status === 404) return { ok: false, needSetup: true, message: "Таблица не подключена: нажми «Подключить таблицу» (или запусти сайт через npm start с SHEET_SYNC_URL в .env)." };
         result = await readJsonAnswer(response);
      }
   } catch (error) {
      // Google не пустил запрос из браузера (нет доступа «Все» или адрес не /exec) — fetch падает без подробностей
      const blocked = /failed to fetch|networkerror|load failed/i.test(error.message);
      return { ok: false, message: blocked ? "Apps Script не ответил: проверь, что развёртывание — «Веб-приложение» с доступом «Все» и адрес заканчивается на /exec." : "Не отправилось: " + error.message };
   }
   if (!result || !result.ok) return { ok: false, needSetup: Boolean(result && result.needSetup), message: (result && result.error) || "Таблица не приняла правки" };

   const rows = new Map((result.appended || []).map((a) => [a.id, a.row]));
   const now = Date.now();
   change((all) => {
      for (const [id] of list) {
         if (!all[id]) continue;
         const row = rows.get(id);
         all[id] = { ...all[id], sentAt: now, row: all[id].row || row || null };
      }
   });
   if (result.pulled) {
      await loadTable(true);
      dropSent();
   }
   const n = updates.length + appends.length;
   return {
      ok: true,
      pulled: Boolean(result.pulled),
      message: `В таблице: ${n} ${n === 1 ? "строка" : n < 5 ? "строки" : "строк"}` + (result.pulled ? " — данные сайта обновлены" : " — сайт обновится после npm run sheet / деплоя"),
   };
}

// Ответ сервера или Apps Script: JSON — как есть; HTML-страница (вход Google, ошибка скрипта) — понятная ошибка, а не «Unexpected token '<'»
async function readJsonAnswer(response) {
   const text = await response.text();
   if (/^\s*</.test(text)) {
      const title = (text.match(/<title>([^<]*)<\/title>/i) || [])[1] || "";
      return { ok: false, error: `Таблица ответила страницей вместо данных (HTTP ${response.status}${title ? ", «" + title.trim() + "»" : ""}). Проверь развёртывание Apps Script: доступ «Все», адрес на /exec.` };
   }
   try {
      return JSON.parse(text);
   } catch {
      return { ok: false, error: `Сервер ответил не JSON (HTTP ${response.status})` };
   }
}

// Таблица забрана заново (npm run sheet) — отправленные правки уже в ней
export function pruneSent(table) {
   if (!table || !table.updated) return;
   const at = Date.parse(table.updated);
   const { items } = peekEdits();
   if (Object.values(items).some((e) => e.sentAt && e.sentAt < at)) {
      change((all) => {
         for (const [id, e] of Object.entries(all)) if (e.sentAt && e.sentAt < at) delete all[id];
      });
   }
}
