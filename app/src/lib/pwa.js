/*
 * Сайт как приложение (PWA): манифест — public/manifest.webmanifest, сервис-воркер — public/sw.js.
 * Chrome, Edge, Яндекс Браузер и Android присылают событие beforeinstallprompt — держим его и показываем
 * пункт «Установить приложение» в меню «Другое» (на телефоне — в «Ещё»). На iPhone: «Поделиться → На экран „Домой“».
 */
import { useSyncExternalStore } from "react";

let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

if (typeof window !== "undefined") {
   window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault(); // своё окно браузер покажет по нашему пункту меню
      deferred = event;
      emit();
   });
   window.addEventListener("appinstalled", () => {
      deferred = null;
      emit();
   });
}

// Сервис-воркер — только в собранной версии (npm run build / сайт), в npm run dev не мешает
export function registerServiceWorker() {
   if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || !import.meta.env.PROD) return;
   const base = import.meta.env.BASE_URL || "/";
   window.addEventListener("load", () => {
      navigator.serviceWorker.register(base + "sw.js", { scope: base }).catch(() => {});
   });
}

const subscribe = (fn) => {
   listeners.add(fn);
   return () => listeners.delete(fn);
};

// Можно установить — функция «установить», нельзя (уже стоит, браузер не умеет) — null
export function useInstall() {
   const can = useSyncExternalStore(subscribe, () => Boolean(deferred), () => false);
   if (!can) return null;
   return async () => {
      const event = deferred;
      deferred = null;
      emit();
      event.prompt();
      try {
         await event.userChoice;
      } catch {
         // отказались — ничего страшного
      }
   };
}
