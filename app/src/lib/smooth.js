/*
 * Мягкая прокрутка колёсиком: страница доезжает плавно (как Lenis, но без библиотеки).
 * Не трогает: тачпады с горизонталью, Shift/Ctrl+колесо, блоки со своей прокруткой (окна, списки),
 * открытые окна MUI (страница заблокирована), полный экран, телефоны и «уменьшить движение».
 * Выключается в настройках (prefs.smoothScroll = false).
 */
import { reducedMotion } from "./gsap.js";

// Есть ли под курсором блок, который сам прокрутится в эту сторону
function innerScroller(el, dy) {
   for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (!(el instanceof Element)) continue;
      const style = getComputedStyle(el);
      if (!/(auto|scroll|overlay)/.test(style.overflowY) || el.scrollHeight <= el.clientHeight + 1) continue;
      if (dy > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
   }
   return false;
}

export function startSmoothScroll({ ease = 0.1 } = {}) {
   if (typeof window === "undefined" || reducedMotion() || window.matchMedia("(pointer: coarse)").matches) return () => {};
   let target = window.scrollY;
   let current = window.scrollY;
   let raf = 0;
   const max = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

   const step = () => {
      current += (target - current) * ease;
      if (Math.abs(target - current) < 0.5) current = target;
      window.scrollTo({ top: current, behavior: "instant" });
      raf = current === target ? 0 : requestAnimationFrame(step);
   };

   const onWheel = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || e.metaKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (document.fullscreenElement || document.body.style.overflow === "hidden") return;
      if (innerScroller(e.target, e.deltaY)) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * window.innerHeight : e.deltaY;
      // Начали заново (страницу прокрутили клавишами, ползунком, кодом) — от текущего места
      if (!raf) target = current = window.scrollY;
      target = Math.max(0, Math.min(max(), target + dy));
      if (!raf) raf = requestAnimationFrame(step);
   };
   // Кто-то другой прокрутил страницу (раскрытие карточки, «наверх») — не спорим с ним
   const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
   };
   const onKey = (e) => {
      if (/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key)) stop();
   };

   window.addEventListener("wheel", onWheel, { passive: false });
   window.addEventListener("keydown", onKey);
   window.addEventListener("zhmil:scroll-take", stop);
   return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("zhmil:scroll-take", stop);
   };
}
