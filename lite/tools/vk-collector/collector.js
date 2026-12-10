/*
 * Жмилевский.РФ · сборщик VK Видео — часть расширения, работает внутри страниц vkvideo.ru.
 *
 * Сбор запускается из окна расширения: оно открывает канал с меткой #zhmil=update или #zhmil=full.
 * Скрипт сам ничего у VK не запрашивает: он листает вкладку «Все видео» и читает ответы,
 * которые VK и так присылает странице (по 20 видео, сразу с описанием и таймкодами).
 *
 * Если страница сбросится посреди сбора (перезагрузка, Chrome выгрузил вкладку), скрипт
 * загрузится снова вместе с ней и продолжит сам — до 5 раз подряд. Собранное не теряется:
 * оно сохраняется в IndexedDB браузера каждые несколько порций.
 *
 * Что попадает в streams.js про каждую запись:
 *   id, title, date (ГГГГ-ММ-ДД), duration (сек), image, hash (для плеера на сайте),
 *   description — как есть, с таймкодами;
 *   chapters    — [[начало, конец, "название"], …] в секундах: конец главы = начало следующей,
 *                 у последней — конец записи.
 * Клипы и эфир, который идёт прямо сейчас, пропускаются.
 */
(() => {
   if (window.__zhmilCollector) return;
   window.__zhmilCollector = true;

   const DB_NAME = "zhmil-collector"; // IndexedDB: localStorage VK стирает при каждой загрузке
   const JOB_KEY = "__job"; // текущий сбор — чтобы продолжить после сброса страницы
   const RESUME_WITHIN = 10 * 60 * 1000; // продолжаем, только если сбор шёл последние 10 минут
   const MAX_RESUMES = 5; // столько раз подряд продолжаем после сброса, потом сохраняем что есть
   const SCROLL_PAUSE = 1500; // мс между прокрутками
   const FIRST_PAGE_TIMEOUT = 15000; // мс ждём первую порцию видео после перехода на «Все видео»
   const IDLE_SECONDS_TO_STOP = 60; // столько секунд без новых видео на открытой вкладке — застряли
   const NUDGE_AFTER_SECONDS = 6; // VK медлит — подталкиваем прокрутку
   const SAME_PAGES_TO_STOP = 2; // «Обновить»: столько порций подряд без изменений — дальше всё уже есть
   const SAVE_EVERY_PAGES = 5; // как часто сохранять собранное по ходу
   const MAX_DESCRIPTION = 3000;

   // ---------- Перехват ответов VK: ставим сразу, до кода самой страницы ----------
   let onResponse = null; // есть, только пока идёт сбор
   const originalFetch = window.fetch;
   window.fetch = function (input) {
      const promise = originalFetch.apply(this, arguments);
      if (onResponse) {
         const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
         if (/\/method\/catalog\.getSection\b/.test(url)) {
            promise
               .then((response) => response.clone().json())
               .then((json) => onResponse && onResponse(json))
               .catch(() => {});
         }
      }
      return promise;
   };

   // Метка запуска из окна расширения: #zhmil=update или #zhmil=full
   const trigger = (location.hash.match(/zhmil=(update|full)/) || [])[1];
   if (trigger) history.replaceState(history.state, "", location.pathname + location.search);

   whenReady(async () => {
      const handle = channelHandle();
      if (!handle) return;
      let job = await dbGet(JOB_KEY);
      if (trigger) {
         job = { handle, mode: trigger, resumes: 0, reached: 0, updatedAt: Date.now() };
      } else if (job && job.handle === handle && Date.now() - job.updatedAt < RESUME_WITHIN) {
         job.resumes = (job.resumes || 0) + 1; // страница сбросилась посреди сбора — продолжаем
      } else {
         return;
      }
      job.updatedAt = Date.now();
      await dbPut(JOB_KEY, job);
      run(job);
   });

   // ================= Сбор =================

   async function run(job) {
      const handle = job.handle;
      const mode = job.mode;
      const panel = createPanel(handle);
      const lightStyle = addLightStyle();

      const collected = new Map(); // id → запись
      const changedIds = new Set(); // новые или изменившиеся с прошлого сбора
      const withChapters = new Set();
      let saved = { complete: false, streams: {} };
      let total = 0;
      let lastError = null;
      let lastPageAt = Date.now();
      let listId = null;
      let owner = null;
      let pages = 0;
      let hasMore = true;
      let samePagesInRow = 0;
      let stopped = false;
      let saving = Promise.resolve();

      try {
         readTotal();
         saved = (await dbGet(handle)) || saved;
         if (!saved.streams) saved = { complete: false, streams: {} };
         const known = Object.keys(saved.streams).length;
         panel.onStop(() => (stopped = true));

         // Страница сбрасывается снова и снова — не мучаем её, отдаём то, что уже собрано
         const giveUp = job.resumes > MAX_RESUMES;
         panel.status(
            (job.resumes
               ? "Страница сбросилась — продолжаю (попытка " + job.resumes + " из " + MAX_RESUMES + ")."
               : mode === "full"
                  ? "Собираю всё заново."
                  : saved.complete
                     ? "Обновляю (уже знаю " + known + " видео)."
                     : known
                        ? "Обновляю — прошлый сбор не дошёл до конца, пройду весь канал."
                        : "Обновляю — в этом браузере ещё не собирал, пройду весь канал.") + "\nОткрываю «Все видео»…"
         );

         // ---------- Переходим на «Все видео» внутри сайта, чтобы VK заново прислал первую порцию ----------
         const homePath = "/" + handle;
         const allPath = homePath + "/all";
         if (!giveUp) {
            await waitFor(() => findLink(allPath), 15000); // ждём, пока VK нарисует страницу канала
            if (currentPath() !== homePath && findLink(homePath)) {
               findLink(homePath).click();
               await sleep(2500);
            }
            const all = await waitFor(() => findLink(allPath), 10000);
            if (!all) throw new Error("Не нашёл вкладку «Все видео» на странице канала. Обнови страницу и запусти сбор ещё раз.");
            onResponse = (json) => (json && json.error ? onApiError(json.error) : onSection(json));
            all.click();

            const waitUntil = Date.now() + FIRST_PAGE_TIMEOUT;
            while (!pages && Date.now() < waitUntil) await sleep(300);
            if (!pages) throw new Error("VK не прислал список видео. Обнови страницу и запусти сбор ещё раз.");
         }

         // ---------- Листаем, пока VK присылает новые порции ----------
         let lastPages = pages;
         let idleSince = Date.now();
         let hiddenWarned = false;
         let stalled = false;
         let caughtUp = false; // «Обновить» дошло до записей, которые уже есть и не менялись
         while (!giveUp && !stopped && hasMore) {
            if (mode === "update" && saved.complete && samePagesInRow >= SAME_PAGES_TO_STOP) {
               caughtUp = true;
               break;
            }
            if (pages !== lastPages) {
               lastPages = pages;
               idleSince = Date.now();
               hiddenWarned = false;
            }
            // Вкладка в фоне: VK может перестать подгружать видео — это не зависание, ждём возвращения
            const inBackground = document.hidden;
            if (inBackground) {
               idleSince = Date.now();
               if (!hiddenWarned && Date.now() - lastPageAt > 5000) {
                  console.warn("[zhmil] Вкладка VK в фоне — если сбор встал, вернись на неё, он продолжится.");
                  hiddenWarned = true;
               }
            }
            const idleSeconds = (Date.now() - idleSince) / 1000;
            if (idleSeconds >= IDLE_SECONDS_TO_STOP) {
               stalled = true;
               break;
            }
            if (idleSeconds >= NUDGE_AFTER_SECONDS) nudge();
            else scrollDown();
            await sleep(SCROLL_PAUSE);
            panel.status(
               progressText() +
                  (job.resumes && collected.size < job.reached
                     ? "\nДогоняю место, где страница сбросилась (" + job.reached + ")…"
                     : "") +
                  (inBackground ? "\nВкладка в фоне — если сбор встал, вернись на неё." : "") +
                  (idleSeconds >= NUDGE_AFTER_SECONDS
                     ? "\nVK медлит, жду ещё " + Math.round(IDLE_SECONDS_TO_STOP - idleSeconds) + " с" +
                       (lastError ? " (VK: " + lastError.error_msg + ")" : "")
                     : "") +
                  "\nМожно остановить — сохраню то, что есть."
            );
         }
         await sleep(800); // последний ответ мог ещё не дочитаться
         onResponse = null;
         await saving;

         // ---------- Собираем файл ----------
         const reachedEnd = !giveUp && !hasMore;
         const merged = reachedEnd && mode === "full" ? {} : Object.assign({}, saved.streams);
         collected.forEach((stream, id) => (merged[id] = stream));
         const streams = Object.values(merged).sort((a, b) => (b.ts || 0) - (a.ts || 0));
         const cacheSaved = await dbPut(handle, {
            complete: saved.complete || reachedEnd || caughtUp,
            streams: merged,
         });
         await dbDelete(JOB_KEY);

         const text = buildFile(handle, streams);
         download("streams.js", text);

         const chaptersCount = streams.filter((s) => s.chapters.length).length;
         const summary = "Готово: " + streams.length + (total ? " из " + total : "") + " видео, с таймкодами — " + chaptersCount + ".";
         console.log("[zhmil] " + summary);
         panel.done(
            summary + "\n" +
               (reachedEnd && total > streams.length ? "Разница со счётчиком канала — клипы и идущий эфир, их сборщик пропускает.\n" : "") +
               (Object.keys(saved.streams).length && !job.resumes ? "Новых или изменившихся с прошлого раза: " + changedIds.size + ".\n" : "") +
               (stalled
                  ? "VK перестал присылать видео" + (lastError ? " (ответ VK: " + lastError.error_msg + ")" : "") +
                    ". Если на странице проверка «Вы не робот» — пройди её. Собранное сохранено — нажми «Обновить» ещё раз.\n"
                  : "") +
               (stopped ? "Остановлено вручную, собранное сохранено.\n" : "") +
               (giveUp
                  ? "Страница сбрасывалась " + MAX_RESUMES + " раз подряд — отдаю то, что успел собрать. " +
                    "Нажми «Обновить» в окне расширения, чтобы докачать остальное.\n"
                  : "") +
               (cacheSaved ? "" : "Браузер не дал сохранить результат — в следующий раз сбор пройдёт весь канал.\n") +
               "Файл streams.js скачан — положи его в lite/data/ (или в lite/data/streamers/<id>/ для другого стримера).",
            text
         );
      } catch (error) {
         onResponse = null;
         await dbDelete(JOB_KEY);
         panel.done("Не получилось: " + (error.message || error));
         console.error("[zhmil]", error);
      } finally {
         onResponse = null;
         lightStyle.remove();
      }

      // ---------- Разбор ответов VK ----------

      function onSection(json) {
         const response = json && json.response;
         if (!response || !response.section) return;
         const videos = (response.videos || []).filter(isRecording);

         if (!listId) {
            if (!videos.length) return;
            listId = response.section.id;
            owner = mostCommonOwner(videos);
         }
         if (response.section.id !== listId) return;

         pages++;
         lastPageAt = Date.now();
         lastError = null;
         hasMore = Boolean(response.section.next_from);

         let changed = false;
         videos.forEach((video) => {
            if (String(video.owner_id) !== owner) return;
            const stream = toStream(video);
            if (!sameStream(saved.streams[stream.id], stream)) {
               changed = true;
               changedIds.add(stream.id);
            }
            collected.set(stream.id, stream);
            if (stream.chapters.length) withChapters.add(stream.id);
            else withChapters.delete(stream.id);
         });
         samePagesInRow = changed ? 0 : samePagesInRow + 1;
         readTotal();
         console.log("[zhmil] " + progressText());
         if (pages % SAVE_EVERY_PAGES === 0) saving = saving.then(saveProgress);
      }

      // Сохраняем по ходу: если страница сбросится, начнём не с нуля
      async function saveProgress() {
         const merged = Object.assign({}, saved.streams);
         collected.forEach((stream, id) => (merged[id] = stream));
         await dbPut(handle, { complete: saved.complete, streams: merged });
         job.reached = Math.max(job.reached || 0, collected.size);
         job.updatedAt = Date.now();
         await dbPut(JOB_KEY, job);
      }

      function onApiError(error) {
         lastError = { error_code: error.error_code, error_msg: error.error_msg || "ошибка " + error.error_code };
         console.warn("[zhmil] VK ответил ошибкой " + lastError.error_code + ": " + lastError.error_msg);
      }

      // Счётчик на странице канала: «2 262 видео»
      function readTotal() {
         const el = document.querySelector('[data-testid="community_video_count"]');
         const n = el ? Number(el.textContent.replace(/\D/g, "")) : 0;
         if (n > total) total = n;
      }

      function progressText() {
         const count = collected.size;
         return (
            "Собрано " + count +
            (total ? " из " + total + " (" + Math.min(100, Math.round((count / total) * 100)) + "%)" : "") +
            ", с таймкодами — " + withChapters.size
         );
      }
   }

   // ================= Записи =================

   // Записи эфиров и обычные видео; клипы и идущий эфир — нет
   function isRecording(video) {
      return video && video.type === "video" && video.id && video.owner_id;
   }

   function toStream(video) {
      const title = clean(video.title);
      const description = clean(video.description, true).slice(0, MAX_DESCRIPTION);
      const duration = Number(video.duration) || 0;
      const chapters = chaptersFromEpisodes(video.episodes, duration);
      return {
         id: video.owner_id + "_" + video.id,
         title,
         date: dateFromTitle(title) || dateFromUnix(video.date),
         duration,
         image: pickImage(video.image),
         hash: (String(video.player || "").match(/[?&]hash=(\w+)/) || [])[1] || "",
         description,
         chapters: chapters.length ? chapters : chaptersFromText(description, duration),
         ts: Number(video.date) || 0, // только для сортировки, в файл не попадает
      };
   }

   // VK присылает таймкоды уже разобранными: [{ time: 3826, text: "Аукцион" }, …]
   function chaptersFromEpisodes(episodes, duration) {
      return withEnds(
         (episodes || []).map((episode) => [Math.round(Number(episode.time) || 0), clean(episode.text)]),
         duration
      );
   }

   // Запасной вариант, если VK таймкоды не разобрал: строки вида «1:23:45 Название»
   function chaptersFromText(description, duration) {
      const list = [];
      String(description || "")
         .split("\n")
         .forEach((line) => {
            const m = line.match(/^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–—:]?\s*(.+)$/);
            if (m) list.push([(Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), clean(m[4])]);
         });
      return withEnds(list, duration);
   }

   // [[начало, "название"]] → [[начало, конец, "название"]], по порядку и без повторов
   function withEnds(list, duration) {
      const sorted = list
         .filter(([start, text]) => text && start >= 0 && (!duration || start < duration))
         .sort((a, b) => a[0] - b[0])
         .filter((item, i, arr) => i === 0 || item[0] !== arr[i - 1][0]);
      return sorted.map(([start, text], i) => [start, i + 1 < sorted.length ? sorted[i + 1][0] : duration, text]);
   }

   function pickImage(images) {
      const list = (images || []).filter((image) => image && image.url).sort((a, b) => a.width - b.width);
      const good = list.find((image) => image.width >= 480);
      return (good || list[list.length - 1] || {}).url || "";
   }

   function sameStream(a, b) {
      if (!a) return false;
      return ["title", "description", "duration", "hash"].every((key) => a[key] === b[key]) &&
         JSON.stringify(a.chapters) === JSON.stringify(b.chapters);
   }

   function mostCommonOwner(videos) {
      const counts = {};
      videos.forEach((v) => (counts[v.owner_id] = (counts[v.owner_id] || 0) + 1));
      return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
   }

   function buildFile(handle, streams) {
      const now = new Date().toLocaleDateString("ru-RU");
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/" + handle + "\n" +
         " * Собрано: " + now + ", видео: " + streams.length + "\n" +
         " * Файл создаёт расширение lite/tools/vk-collector — руками не правь, просто собери ещё раз.\n" +
         " * chapters: [начало, конец, название] в секундах.\n" +
         " */\n" +
         "window.STREAMS = [\n" +
         streams
            .map((s) => {
               const copy = Object.assign({}, s);
               delete copy.ts;
               return "   " + JSON.stringify(copy);
            })
            .join(",\n") +
         "\n];\n"
      );
   }

   function clean(text, keepLines) {
      const value = String(text || "").replace(/\s*\|\s*VK Видео.*$/i, "").trim();
      return keepLines ? value.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n") : value.replace(/\s+/g, " ");
   }

   // "Стрим (20.11.2025)" → "2025-11-20"
   function dateFromTitle(title) {
      const m = String(title).match(/(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/);
      if (!m) return "";
      const year = m[3].length === 2 ? "20" + m[3] : m[3];
      return year + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
   }

   // Дата загрузки по Москве
   function dateFromUnix(seconds) {
      if (!seconds) return "";
      return new Date((Number(seconds) + 3 * 3600) * 1000).toISOString().slice(0, 10);
   }

   // ================= Страница =================

   function channelHandle() {
      const first = decodeURIComponent(location.pathname.split("/")[1] || "");
      return first.startsWith("@") ? first : "";
   }

   function currentPath() {
      return decodeURIComponent(location.pathname).replace(/\/$/, "");
   }

   function findLink(path) {
      return [...document.querySelectorAll("a[href]")].find((link) => {
         try {
            return decodeURIComponent(new URL(link.href, location.href).pathname).replace(/\/$/, "") === path;
         } catch (e) {
            return false;
         }
      });
   }

   function scrollDown() {
      window.scrollTo(0, document.documentElement.scrollHeight);
   }

   // VK не подгружает: чуть вверх и снова вниз; если есть кнопка «Показать ещё» — жмём
   function nudge() {
      window.scrollBy(0, -1500);
      setTimeout(scrollDown, 400);
      const more = [...document.querySelectorAll("button, [role='button']")].find((el) =>
         /^показать (ещё|больше)$/i.test(el.textContent.trim())
      );
      if (more) more.click();
   }

   // Лёгкий режим на время сбора: без картинок, видео и анимаций — вкладка ест меньше памяти
   function addLightStyle() {
      const style = document.createElement("style");
      style.textContent =
         "img,picture,video,canvas,iframe{display:none!important}" +
         "*,*::before,*::after{animation:none!important;transition:none!important}";
      (document.head || document.documentElement).appendChild(style);
      return style;
   }

   function download(name, text) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
   }

   function whenReady(fn) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true });
      else fn();
   }

   async function waitFor(check, timeout) {
      const until = Date.now() + timeout;
      while (Date.now() < until) {
         const value = check();
         if (value) return value;
         await sleep(300);
      }
      return null;
   }

   function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
   }

   // ================= Хранилище (IndexedDB страницы vkvideo.ru) =================

   function openDb() {
      return new Promise((resolve, reject) => {
         const request = indexedDB.open(DB_NAME, 1);
         request.onupgradeneeded = () => request.result.createObjectStore("cache");
         request.onsuccess = () => resolve(request.result);
         request.onerror = () => reject(request.error);
      });
   }

   async function dbRequest(mode, action) {
      try {
         const db = await openDb();
         const result = await new Promise((resolve, reject) => {
            const tx = db.transaction("cache", mode);
            const request = action(tx.objectStore("cache"));
            let value;
            request.onsuccess = () => (value = request.result);
            tx.oncomplete = () => resolve(mode === "readonly" ? value : true);
            tx.onerror = tx.onabort = () => reject(tx.error);
         });
         db.close();
         return result;
      } catch (e) {
         console.warn("[zhmil] Хранилище недоступно:", e);
         return mode === "readonly" ? undefined : false;
      }
   }

   function dbGet(key) {
      return dbRequest("readonly", (store) => store.get(key));
   }

   function dbPut(key, value) {
      return dbRequest("readwrite", (store) => store.put(value, key));
   }

   function dbDelete(key) {
      return dbRequest("readwrite", (store) => store.delete(key));
   }

   // ================= Панель =================

   function createPanel(channel) {
      const box = document.createElement("div");
      box.style.cssText =
         "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:16px;" +
         "background:#000;color:#fff;border:1px solid #272727;border-radius:8px;" +
         "font:15px/1.4 Arial,sans-serif;box-shadow:0 10px 40px #0008;white-space:pre-line";
      box.innerHTML =
         '<div style="font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:8px"></div>' +
         "<div data-status></div>" +
         '<div data-buttons style="display:flex;gap:6px;margin-top:12px"></div>';
      box.firstChild.textContent = "Жмилевский.РФ · " + channel;
      document.body.appendChild(box);

      const statusEl = box.querySelector("[data-status]");
      const buttons = box.querySelector("[data-buttons]");

      function button(label, onClick, accent, name) {
         const b = document.createElement("button");
         b.textContent = label;
         if (name) b.dataset.zhmil = name;
         b.style.cssText =
            "flex:1;height:36px;border:none;border-radius:6px;cursor:pointer;font:600 14px Arial,sans-serif;" +
            (accent ? "background:#fe0000;color:#fff" : "background:#212223;color:#eee");
         b.onclick = onClick;
         buttons.appendChild(b);
         return b;
      }

      return {
         status(text) {
            statusEl.textContent = text;
         },
         onStop(handler) {
            button("Стоп, сохранить", handler, false, "stop");
         },
         done(text, fileText) {
            statusEl.textContent = text;
            buttons.innerHTML = "";
            if (fileText) button("Скачать ещё раз", () => download("streams.js", fileText), true, "again");
            button("Закрыть", () => box.remove(), false, "close");
         },
      };
   }
})();
