/*
 * GSAP: регистрируем плагины один раз.
 * Анимации включены всегда, даже если в Windows/macOS выключены «эффекты анимации» (иначе сайт выглядит
 * «деревянным»). Выключить их можно на самом сайте — «Анимации» в подвале (запоминается в браузере).
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger, Flip);
gsap.defaults({ ease: "power3.out", duration: 0.6 });

const MOTION_KEY = "zhmil.motion";
export const reducedMotion = () => {
   try {
      return localStorage.getItem(MOTION_KEY) === "off";
   } catch {
      return false;
   }
};
// Включить/выключить анимации сайта (класс reduce-motion на <html> выключает и CSS-анимации)
export function setMotion(on) {
   try {
      if (on) localStorage.removeItem(MOTION_KEY);
      else localStorage.setItem(MOTION_KEY, "off");
   } catch {
      // без localStorage — только до перезагрузки
   }
   document.documentElement.classList.toggle("reduce-motion", !on);
   gsap.globalTimeline.timeScale(on ? 1 : 1000);
}
if (reducedMotion()) document.documentElement.classList.add("reduce-motion");

/*
 * Появление элементов с [data-reveal] внутри scope: снизу вверх, по очереди.
 * Вызывать внутри useGSAP(() => reveal(), { scope }).
 */
export function reveal(selector = "[data-reveal]", { y = 24, stagger = 0.06, delay = 0 } = {}) {
   if (reducedMotion()) return;
   const items = gsap.utils.toArray(selector);
   if (!items.length) return;
   gsap.from(items, { autoAlpha: 0, y, stagger, delay, duration: 0.7, clearProps: "transform,opacity,visibility" });
}

// Карточки в рядах появляются, когда доскроллили (пачками — дёшево даже на 300 карточках).
// Уже показанные (data-revealed) не прячутся снова: сохранили правку, данные пересобрались — экран не мигает
export function revealOnScroll(selector) {
   if (reducedMotion()) return;
   const items = gsap.utils.toArray(selector).filter((el) => !el.hasAttribute("data-revealed"));
   if (!items.length) return;
   gsap.set(items, { autoAlpha: 0, y: 18 });
   ScrollTrigger.batch(items, {
      start: "top 95%",
      once: true,
      onEnter: (batch) => {
         batch.forEach((el) => el.setAttribute("data-revealed", ""));
         gsap.to(batch, { autoAlpha: 1, y: 0, stagger: 0.04, duration: 0.5, overwrite: true });
      },
   });
}

export { gsap, ScrollTrigger, Flip, useGSAP };
