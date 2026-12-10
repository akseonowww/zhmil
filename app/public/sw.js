/*
 * Сервис-воркер Жмилевский.РФ — чтобы сайт ставился приложением (src/lib/pwa.js).
 * Ничего не держит надолго: страницы, данные и картинки всегда свежие из сети. Нет сети — открываем
 * последнюю загруженную страницу приложения, чтобы вместо «Нет подключения» был хотя бы сайт.
 */
const CACHE = "zhmil-shell-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
   event.waitUntil(
      caches
         .keys()
         .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
         .then(() => self.clients.claim())
   );
});

self.addEventListener("fetch", (event) => {
   const request = event.request;
   if (request.mode !== "navigate") return; // всё остальное — как обычно, напрямую из сети
   event.respondWith(
      fetch(request)
         .then((response) => {
            if (response.ok) {
               const copy = response.clone();
               caches.open(CACHE).then((cache) => cache.put(self.registration.scope, copy));
            }
            return response;
         })
         .catch(() => caches.match(self.registration.scope).then((cached) => cached || Response.error()))
   );
});
