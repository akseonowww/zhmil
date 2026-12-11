/*
 * Жмилевский.РФ · мост между сборщиком на странице vkvideo.ru и хранилищем расширения.
 *
 * collector.js работает в мире страницы (чтобы ловить ответы VK) и не видит chrome.storage.
 * Этот скрипт работает рядом, в мире расширения: принимает от сборщика «прочитай / запиши»
 * через window.postMessage и хранит базу в chrome.storage.local — её же видят окно расширения
 * и страница «База». Ещё он передаёт сборщику команды из окна расширения (статус видео, обновить).
 *
 * Раньше база лежала в IndexedDB сайта vkvideo.ru — при первом запуске переносим её сюда.
 */
(() => {
   const MIGRATED = "__migratedIdb";

   const ready = migrateFromIndexedDb().catch((error) => console.warn("[zhmil] Не удалось перенести старую базу:", error));

   // ---------- Сборщик → хранилище ----------
   window.addEventListener("message", async (event) => {
      const data = event.data;
      if (event.source !== window || !data || data.zhmil !== "main") return;
      if (data.op === "answer") return answerPopup(data);
      let result;
      try {
         await ready;
         if (data.op === "get") result = (await chrome.storage.local.get(data.key))[data.key];
         else if (data.op === "put") {
            await chrome.storage.local.set({ [data.key]: data.value });
            result = true;
         } else if (data.op === "delete") {
            await chrome.storage.local.remove(data.key);
            result = true;
         }
      } catch (error) {
         // Чаще всего — расширение перезагрузили, а вкладку VK нет
         console.warn("[zhmil] Хранилище расширения недоступно — обнови вкладку (F5):", error);
         result = data.op === "get" ? undefined : false;
      }
      window.postMessage({ zhmil: "bridge", reply: data.id, result }, location.origin);
   });

   // ---------- Окно расширения → сборщик: { command: "status" | "sync" } ----------
   const waiting = new Map();
   let seq = 0;

   chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || message.zhmil !== "popup") return;
      const id = "p" + ++seq;
      const timer = setTimeout(() => {
         waiting.delete(id);
         sendResponse(null);
      }, 8000);
      waiting.set(id, (result) => {
         clearTimeout(timer);
         sendResponse(result);
      });
      window.postMessage({ zhmil: "bridge", command: message.command, id }, location.origin);
      return true; // ответ придёт позже
   });

   function answerPopup(data) {
      const done = waiting.get(data.id);
      if (!done) return;
      waiting.delete(data.id);
      done(data.result);
   }

   // ---------- Перенос старой базы из IndexedDB vkvideo.ru ----------
   async function migrateFromIndexedDb() {
      if ((await chrome.storage.local.get(MIGRATED))[MIGRATED]) return;
      const old = await readOldDb();
      const keys = Object.keys(old).filter((key) => key.startsWith("@") && old[key] && old[key].streams);
      const now = keys.length ? await chrome.storage.local.get(keys) : {};
      const patch = { [MIGRATED]: Date.now() };
      keys.forEach((key) => {
         const before = old[key];
         const current = now[key];
         // Если что-то уже есть в расширении — оно новее, старое только дополняет
         patch[key] = current
            ? Object.assign({}, current, { complete: current.complete || before.complete, streams: Object.assign({}, before.streams, current.streams) })
            : before;
      });
      await chrome.storage.local.set(patch);
      if (keys.length) console.log("[zhmil] Перенёс базу в расширение: " + keys.map((key) => key + " — " + Object.keys(old[key].streams).length).join(", "));
   }

   function readOldDb() {
      return new Promise((resolve) => {
         let request;
         try {
            request = indexedDB.open("zhmil-collector");
         } catch (error) {
            return resolve({});
         }
         request.onupgradeneeded = () => {
            // Базы не было — не создаём пустую
            request.transaction.abort();
         };
         request.onerror = () => resolve({});
         request.onsuccess = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains("cache")) {
               db.close();
               return resolve({});
            }
            const out = {};
            const tx = db.transaction("cache", "readonly");
            const cursor = tx.objectStore("cache").openCursor();
            cursor.onsuccess = () => {
               const c = cursor.result;
               if (!c) return;
               out[c.key] = c.value;
               c.continue();
            };
            tx.oncomplete = () => {
               db.close();
               resolve(out);
            };
            tx.onerror = tx.onabort = () => {
               db.close();
               resolve(out);
            };
         };
      });
   }
})();
