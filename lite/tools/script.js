/*
 * Сборщик записей стримов с VK Видео для сайта Жмилевский.РФ (версия 3)
 *
 * Как запустить:
 *   1. Открой канал на vkvideo.ru:
 *        Жмиль — https://vkvideo.ru/@karelian_balsam, другие стримеры — их каналы (см. lite/data/streamers.js).
 *   2. Нажми F12 → вкладка Console.
 *      Если Chrome не даёт вставить код — напечатай  allow pasting  и нажми Enter.
 *   3. Вставь весь этот файл и нажми Enter. Справа внизу появится панель с двумя кнопками:
 *        «Обновить»     — докачать новые записи и свежие правки (быстро, если уже собирал в этом браузере);
 *        «Собрать всё»  — пройти весь канал заново (около 2 минут на 1000 видео).
 *      Пока идёт сбор, не уходи с вкладки VK: в фоне VK не подгружает видео (скрипт подождёт, пока вернёшься).
 *      Прогресс пишется и на панели, и в консоли: «Собрано 620 из 2262 (27%), с таймкодами — 210».
 *   4. В конце скачается streams.js — положи его в папку сайта:
 *        Жмиль → lite/data/streams.js, другой стример → lite/data/streamers/<id>/streams.js (путь — в lite/data/streamers.js).
 *
 * Как это работает: скрипт сам ничего у VK не запрашивает. Он листает вкладку «Все видео»
 * и читает ответы, которые VK и так присылает странице: по 20 видео за раз, сразу
 * с описанием, длительностью, обложкой, ссылкой на плеер и таймкодами (VK сам их разбирает).
 * Поэтому заходить в каждое видео не нужно и проверки «Вы не робот» почти не бывает.
 *
 * Что попадает в файл про каждую запись:
 *   id, title, date (ГГГГ-ММ-ДД), duration (сек), image, hash (для плеера на сайте),
 *   description — как есть, с таймкодами;
 *   chapters    — [[начало, конец, "название"], …] в секундах: конец главы = начало следующей,
 *                 у последней — конец записи.
 * Клипы и эфир, который идёт прямо сейчас, пропускаются — он попадёт в файл, когда станет записью.
 */
(async function collectStreams() {
   const DB_NAME = "zhmil-collector"; // кэш в IndexedDB: localStorage VK стирает при каждой загрузке
   const SCROLL_PAUSE = 1500; // мс между прокрутками
   const FIRST_PAGE_TIMEOUT = 12000; // мс ждём первую порцию видео после перехода на «Все видео»
   const IDLE_SECONDS_TO_STOP = 60; // столько секунд без новых видео на открытой вкладке — считаем, что застряли
   const NUDGE_AFTER_SECONDS = 6; // VK медлит — подталкиваем: прокрутка вверх-вниз, кнопка «Показать ещё»
   const SAME_PAGES_TO_STOP = 2; // «Обновить»: столько порций подряд без изменений — дальше всё уже есть
   const MAX_DESCRIPTION = 3000;

   if (window.__zhmilCollectorRunning) {
      alert("Сборщик уже запущен — посмотри на панель справа внизу.");
      return;
   }
   if (!/(^|\.)vkvideo\.ru$/.test(location.hostname)) {
      alert("Запусти скрипт на странице канала VK Видео, например https://vkvideo.ru/@karelian_balsam");
      return;
   }
   const handle = decodeURIComponent(location.pathname.split("/")[1] || "");
   if (!handle.startsWith("@")) {
      alert("Открой страницу канала (адрес вида vkvideo.ru/@имя_канала) и запусти скрипт ещё раз.");
      return;
   }
   window.__zhmilCollectorRunning = true;

   const panel = createPanel(handle);
   const mode = await panel.chooseMode(); // "update" | "full"

   // ---------- 1. Слушаем ответы VK ----------
   const collected = new Map(); // id → запись
   const changedIds = new Set(); // новые или изменившиеся с прошлого сбора
   const withChapters = new Set(); // id записей с таймкодами
   let total = 0; // сколько видео у канала, по счётчику на странице
   let lastError = null; // последняя ошибка VK (капча, слишком частые запросы)
   let lastPageAt = Date.now(); // когда пришла последняя порция
   let listening = false;
   let listId = null; // id раздела «Все видео», чтобы не путать с рекомендациями
   let owner = null;
   let pages = 0;
   let hasMore = true;
   let samePagesInRow = 0;
   let saved = { complete: false, streams: {} }; // complete — канал хоть раз пройден до конца
   let stopped = false;

   const originalFetch = window.fetch;
   window.fetch = function (input) {
      const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
      const promise = originalFetch.apply(this, arguments);
      if (listening && /\/method\/catalog\.getSection\b/.test(url)) {
         promise
            .then((response) => response.clone().json())
            .then((json) => (json && json.error ? onApiError(json.error) : onSection(json)))
            .catch(() => {});
      }
      return promise;
   };

   try {
      readTotal();
      saved = await loadCache();
      const known = Object.keys(saved.streams).length;
      panel.onStop(() => (stopped = true));
      panel.status(
         (mode === "full"
            ? "Собираю всё заново."
            : saved.complete
               ? "Обновляю (уже знаю " + known + " видео)."
               : known
                  ? "Обновляю — прошлый сбор не дошёл до конца, пройду весь канал."
                  : "Обновляю — в этом браузере ещё не собирал, пройду весь канал.") + "\nОткрываю «Все видео»…"
      );

      // ---------- 2. Переходим на «Все видео» внутри сайта, чтобы VK заново прислал первую порцию ----------
      const homePath = "/" + handle;
      const allPath = homePath + "/all";
      if (currentPath() !== homePath) {
         const home = findLink(homePath);
         if (home) {
            home.click();
            await sleep(2500);
         }
      }
      const all = findLink(allPath);
      if (!all) throw new Error("Не нашёл вкладку «Все видео» на странице канала.");
      listening = true;
      all.click();

      const waitUntil = Date.now() + FIRST_PAGE_TIMEOUT;
      while (!pages && Date.now() < waitUntil) await sleep(300);
      if (!pages) {
         throw new Error("VK не прислал список видео. Обнови страницу (F5) и запусти скрипт ещё раз.");
      }

      // ---------- 3. Листаем, пока VK присылает новые порции ----------
      let lastPages = pages;
      let idleSince = Date.now();
      let hiddenWarned = false;
      let stalled = false;
      let caughtUp = false; // «Обновить» дошло до записей, которые уже есть и не менялись
      while (!stopped && hasMore) {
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
               (inBackground ? "\nВкладка в фоне — если сбор встал, вернись на неё." : "") +
               (idleSeconds >= NUDGE_AFTER_SECONDS
                  ? "\nVK медлит, жду ещё " + Math.round(IDLE_SECONDS_TO_STOP - idleSeconds) + " с" +
                    (lastError ? " (VK: " + lastError.error_msg + ")" : "")
                  : "") +
               "\nМожно остановить — сохраню то, что есть."
         );
      }
      await sleep(800); // последний ответ мог ещё не дочитаться
      listening = false;

      // ---------- 4. Собираем файл ----------
      const reachedEnd = !hasMore;
      const merged = reachedEnd && mode === "full" ? {} : Object.assign({}, saved.streams);
      collected.forEach((stream, id) => (merged[id] = stream));
      const streams = Object.values(merged).sort((a, b) => (b.ts || 0) - (a.ts || 0));
      const cacheSaved = await saveCache({ complete: reachedEnd || caughtUp, streams: merged });

      const text = buildFile(streams);
      download("streams.js", text);
      window.ZHMIL_STREAMS = streams;

      const chaptersCount = streams.filter((s) => s.chapters.length).length;
      const summary = "Готово: " + streams.length + (total ? " из " + total : "") + " видео, с таймкодами — " + chaptersCount + ".";
      console.log("[zhmil] " + summary);
      panel.done(
         summary + "\n" +
            (reachedEnd && total > streams.length ? "Разница со счётчиком канала — клипы и идущий эфир, их скрипт пропускает.\n" : "") +
            (Object.keys(saved.streams).length ? "Новых или изменившихся с прошлого раза: " + changedIds.size + ".\n" : "") +
            (stalled
               ? "VK перестал присылать видео" + (lastError ? " (ответ VK: " + lastError.error_msg + ")" : "") +
                 ". Если на странице проверка «Вы не робот» — пройди её. Собранное сохранено — запусти скрипт ещё раз.\n"
               : "") +
            (stopped ? "Остановлено вручную, собранное сохранено.\n" : "") +
            (cacheSaved ? "" : "Браузер не дал запомнить результат — в следующий раз «Обновить» пройдёт весь канал.\n") +
            "Файл streams.js скачан — положи его в lite/data/ (или в lite/data/streamers/<id>/ для другого стримера).",
         text
      );
      console.log("[zhmil] Готово:", streams);
   } catch (error) {
      panel.done("Не получилось: " + (error.message || error));
      console.error("[zhmil]", error);
   } finally {
      listening = false;
      window.fetch = originalFetch;
      window.__zhmilCollectorRunning = false;
   }

   // ================= Разбор ответов VK =================

   function onSection(json) {
      const response = json && json.response;
      if (!listening || !response || !response.section) return;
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
   }

   function onApiError(error) {
      if (!listening) return;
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

   // ================= Помощники =================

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

   function buildFile(streams) {
      const now = new Date().toLocaleDateString("ru-RU");
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/" + handle + "\n" +
         " * Собрано: " + now + ", видео: " + streams.length + "\n" +
         " * Файл создаёт lite/tools/script.js — руками не правь, просто запусти скрипт ещё раз.\n" +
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

   function download(name, text) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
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

   // Кэш нужен и при «Собрать всё»: если сбор прервётся, старые записи не пропадут
   async function loadCache() {
      try {
         const db = await openDb();
         const value = await new Promise((resolve, reject) => {
            const request = db.transaction("cache").objectStore("cache").get(handle);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
         });
         db.close();
         if (value && value.streams) return value;
      } catch (e) {
         // нет доступа к хранилищу — соберём заново
      }
      return { complete: false, streams: {} };
   }

   async function saveCache(data) {
      try {
         const db = await openDb();
         await new Promise((resolve, reject) => {
            const tx = db.transaction("cache", "readwrite");
            tx.objectStore("cache").put(data, handle);
            tx.oncomplete = resolve;
            tx.onerror = tx.onabort = () => reject(tx.error);
         });
         db.close();
         return true;
      } catch (e) {
         return false; // не дали записать — просто не запомним
      }
   }

   function openDb() {
      return new Promise((resolve, reject) => {
         const request = indexedDB.open(DB_NAME, 1);
         request.onupgradeneeded = () => request.result.createObjectStore("cache");
         request.onsuccess = () => resolve(request.result);
         request.onerror = () => reject(request.error);
      });
   }

   function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
   }

   function createPanel(channel) {
      const box = document.createElement("div");
      box.style.cssText =
         "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:16px;" +
         "background:#000;color:#fff;border:1px solid #272727;border-radius:8px;" +
         "font:15px/1.4 Arial,sans-serif;box-shadow:0 10px 40px #0008;white-space:pre-line";
      box.innerHTML =
         '<div style="font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:8px">Жмилевский.РФ · сбор стримов</div>' +
         "<div data-status></div>" +
         '<div data-buttons style="display:flex;gap:6px;margin-top:12px"></div>';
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
         chooseMode() {
            statusEl.textContent = "Канал " + channel + ". Что делаем?";
            return new Promise((resolve) => {
               const pick = (value) => () => {
                  buttons.innerHTML = "";
                  resolve(value);
               };
               button("Обновить", pick("update"), true, "update");
               button("Собрать всё", pick("full"), false, "full");
            });
         },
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
