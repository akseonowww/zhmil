/*
 * Плеер поверх всего — как «картинка в картинке» на macOS. Один на весь сайт (рисует components/PipPlayer.jsx).
 *
 *   openPip({ stream, start, end, title, sub, onBack, alive })  — из нажатия (кнопка, клавиша P)
 *   closePip({ back })   — закрыть; back — вернуть видео на сайт и играть дальше там
 *   usePip()             — { item, mode, win } или item: null
 *
 * Режимы: "window" — отдельное окно поверх всех программ (Document Picture-in-Picture, Chrome / Edge / Яндекс
 * на компьютере): его можно двигать и тянуть за край, оно остаётся поверх, даже если свернуть браузер;
 * "float" — окно внутри сайта (там, где такого API нет: Firefox, Safari, телефоны, или выбрано в настройках):
 * тянется за верхнюю полосу, прилипает к ближайшему углу, меняет размер за уголок.
 * Внутри — оригинальный плеер VK / YouTube со всеми его кнопками; наш — только верхняя полоска.
 * Окно не зависит от страницы: можно ходить по сайту, видео играет дальше.
 *
 * Внутри сайта (float) плеер не перезагружается: источник (item.dock) переносит в окно свой же iframe
 * (MiniDock pinned, Element.moveBefore) — видео идёт дальше без паузы и без новой рекламы VK. Источник ушёл со
 * страницы (pipSourceGone) — окно ставит свой плеер с того же места. В отдельное окно iframe перенести нельзя
 * (другой документ), там всегда свой плеер, а источник на паузе.
 *
 * Тот, кто открыл (карточка, страница записи), ставит свой плеер на паузу и даёт onBack(секунда, играть):
 * «Вернуть на сайт» — его плеер перематывается на место из окна и играет; закрыли окно (✕ — свой или системный) —
 * перематывается и стоит, как на macOS. Системной кнопки «Назад во вкладку» у окна нет — возврат только нашей кнопкой.
 * Источника уже нет на странице (ушли на другую) — «Вернуть» открывает страницу записи с этого места.
 */
import { useSyncExternalStore } from "react";
import { peekStore, KEYS } from "./store.js";
import { navigate, watchHref } from "./router.js";

export const PIP_WINDOW = typeof window !== "undefined" && "documentPictureInPicture" in window && window.self === window.top;
// Перенос iframe без перезагрузки (Element.moveBefore). Нет — в окно внутри сайта ставим свой плеер, как в отдельное
const CAN_MOVE = typeof Element !== "undefined" && typeof Element.prototype.moveBefore === "function";

// docked — в окне внутри сайта стоит iframe источника; screen — куда его ставить (рисует PipPlayer)
// ended — источник дошёл до конца куска (его iframe в окне встал на паузу): окно показывает «Кусок закончился»
const EMPTY = { item: null, mode: null, win: null, time: 0, reported: false, openedAt: 0, docked: false, screen: null, ended: false };
let state = EMPTY;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
const set = (next) => {
   state = next;
   emit();
};
const subscribe = (fn) => {
   listeners.add(fn);
   return () => listeners.delete(fn);
};
export const usePip = () => useSyncExternalStore(subscribe, () => state, () => state);
export const pipState = () => state;

// Где окно: в настройках можно выбрать «внутри сайта», даже если браузер умеет отдельное
export function pipMode() {
   const prefs = peekStore(KEYS.prefs) || {};
   return PIP_WINDOW && prefs.pipWindow !== false ? "window" : "float";
}

// Сколько секунд сейчас в окне (плеер окна сообщает сам)
export const reportPipTime = (t) => {
   state.time = t;
   state.reported = true;
};

// Размер отдельного окна: 16:9, ширина как у мини-плеера на большом экране
const WINDOW_W = 480;

export async function openPip(item) {
   if (!item || !item.stream) return;
   const start = Math.max(0, Math.floor(item.start || 0));
   // Уже открыто — прежнее видео возвращаем на место (на паузе) и ставим новое в то же окно
   if (state.item) finish(state, { back: false });
   const mode = pipMode();
   let win = state.mode === "window" && state.win && !state.win.closed ? state.win : null;
   if (mode === "window" && !win) {
      try {
         // Окно разрешено открыть только сразу из нажатия — поэтому до всякого await
         win = await window.documentPictureInPicture.requestWindow({ width: WINDOW_W, height: Math.round((WINDOW_W * 9) / 16), disallowReturnToOpener: true });
      } catch (error) {
         console.warn("[zhmil] окно поверх не открылось — плеер внутри сайта", error);
         win = null;
      }
   }
   const docked = !win && CAN_MOVE && Boolean(item.dock) && (item.alive ? item.alive() : false);
   // Окно внутри сайта уже открыто — место под iframe то же (его рисует тот же PipPlayer)
   const screen = !win && state.mode === "float" ? state.screen : null;
   set({ ...EMPTY, item: { ...item, start }, mode: win ? "window" : "float", win, time: start, openedAt: Date.now(), docked, screen });
}

// Будет ли плеер источника переезжать в окно (внутри сайта) — тогда источник не ставит своё видео на паузу
export const willDock = () => CAN_MOVE && pipMode() === "float";

// Источник (его iframe в окне) дошёл до конца куска или поехал дальше
export function setPipEnded(source, ended) {
   if (!state.item || state.item.source !== source || state.ended === Boolean(ended)) return;
   set({ ...state, ended: Boolean(ended) });
}

// Окно внутри сайта нарисовало место под iframe источника
export function setPipScreen(el) {
   if (state.screen === el) return;
   set({ ...state, screen: el });
}

// Источник уходит со страницы (или меняет запись), а его iframe стоит в окне — окно ставит свой плеер с того же места
export function pipSourceGone(source) {
   if (!state.item || !state.docked || state.item.source !== source) return;
   const elapsed = (Date.now() - state.openedAt) / 1000;
   const start = Math.floor(state.reported ? state.time : (state.item.start || 0) + elapsed);
   set({ ...state, item: { ...state.item, start, alive: () => false, onContinue: null }, docked: false, screen: null, ended: false, time: start, reported: false, openedAt: Date.now() });
}

// back — «Вернуть на сайт»: источник играет с этого места; иначе — перемотан и на паузе
export function closePip({ back = false } = {}) {
   if (!state.item) return;
   const current = state;
   set(EMPTY);
   finish(current, { back });
   if (current.win && !current.win.closed) current.win.close();
}

// Источнику — где остановились; источника нет — страница записи с этого места
function finish(current, { back }) {
   const { item } = current;
   // Плеер окна не сообщил время (API площадки не загрузился) — считаем, что шло без пауз с момента открытия
   const elapsed = (Date.now() - current.openedAt) / 1000;
   const t = Math.floor(current.reported ? current.time : (item.start || 0) + (elapsed < 6 * 3600 ? elapsed : 0));
   const alive = item.alive ? item.alive() : false;
   if (alive && item.onBack) item.onBack(t, back, current.docked);
   else if (back) navigate(watchHref(item.stream.streamer, item.stream.id, { time: t }));
}

// Окно закрыли системным крестиком — видео на сайте перематывается на это место и стоит на паузе
export function pipWindowClosed(win) {
   if (!state.item || state.win !== win) return;
   const current = state;
   set(EMPTY);
   finish(current, { back: false });
}

// Полоска с кнопками у окна поверх и у мини-плеера видна при наведении. Но мышь над iframe площадки не даёт
// странице ни событий, ни :hover — поэтому смотрим, где мышь была последний раз на странице: у окна (или на его
// полоске) — полоска видна и остаётся, пока мышь внутри видео; снова поехала по странице вдали — прячем.
// Сразу после появления окна полоска видна пару секунд, чтобы было понятно, что она есть.
export function trackNear(el, { margin = 24, first = 2500 } = {}) {
   if (!el) return () => {};
   const doc = el.ownerDocument;
   let timer = 0;
   const show = (on) => el.classList.toggle("near", on);
   const onMove = (e) => {
      const r = el.getBoundingClientRect();
      const near = e.clientX >= r.left - margin && e.clientX <= r.right + margin && e.clientY >= r.top - margin && e.clientY <= r.bottom + margin;
      clearTimeout(timer);
      if (near) show(true);
      else timer = setTimeout(() => show(false), 500);
   };
   show(true);
   timer = setTimeout(() => show(false), first);
   doc.addEventListener("pointermove", onMove, { passive: true });
   return () => {
      clearTimeout(timer);
      doc.removeEventListener("pointermove", onMove);
      el.classList.remove("near");
   };
}
