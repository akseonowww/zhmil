/*
 * GSAP: регистрируем плагины один раз. Анимации уважают «уменьшить движение» в системе.
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger, Flip);
gsap.defaults({ ease: "power3.out", duration: 0.6 });

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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

// Карточки в рядах появляются, когда доскроллили (пачками — дёшево даже на 300 карточках)
export function revealOnScroll(selector) {
   if (reducedMotion()) return;
   const items = gsap.utils.toArray(selector);
   if (!items.length) return;
   gsap.set(items, { autoAlpha: 0, y: 18 });
   ScrollTrigger.batch(items, {
      start: "top 95%",
      once: true,
      onEnter: (batch) => gsap.to(batch, { autoAlpha: 1, y: 0, stagger: 0.04, duration: 0.5, overwrite: true }),
   });
}

export { gsap, ScrollTrigger, Flip, useGSAP };
