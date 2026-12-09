/*
 * Мелкое общее состояние интерфейса, которое не хранится в адресе:
 *   hero — на странице есть большой слайдер: шапка над ним прозрачная, а не чёрная
 *   tabs — на телефоне под шапкой строка «Всё · Моё · Другие» (меняет --header-h)
 */
import { useEffect, useSyncExternalStore } from "react";

const state = { hero: false };
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => {
   listeners.add(fn);
   return () => listeners.delete(fn);
};

export const useHero = () => useSyncExternalStore(subscribe, () => state.hero, () => false);

// Слайдер вызывает useHeroMode() — пока он на странице, шапка прозрачная
export function useHeroMode(on = true) {
   useEffect(() => {
      if (!on) return;
      state.hero = true;
      emit();
      return () => {
         state.hero = false;
         emit();
      };
   }, [on]);
}

// Телефон: строка вкладок под шапкой — шапка выше на 44px (CSS: html.with-tabs)
export function useTabsRow(on) {
   useEffect(() => {
      document.documentElement.classList.toggle("with-tabs", Boolean(on));
   }, [on]);
}
