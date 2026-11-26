/*
 * Сборщик записей стримов с VK Видео для сайта Жмилевский.РФ
 *
 * Как запустить:
 *   1. Открой https://vkvideo.ru/@karelian_balsam (лучше, когда ты залогинен).
 *   2. Нажми F12 → вкладка Console.
 *      Если Chrome не даёт вставить код — напечатай  allow pasting  и нажми Enter.
 *   3. Вставь весь этот файл и нажми Enter.
 *   4. В правом нижнем углу появится панель. Скрипт сам пролистает канал,
 *      потом зайдёт в каждое видео за описанием, датой и обложкой.
 *   5. В конце скачается streams.js — положи его в папку сайта вместо data/streams.js.
 *
 * Повторный запуск быстрее: описания уже собранных видео запоминаются в браузере,
 * докачиваются только новые.
 *
 * Если VK покажет проверку «Вы не робот» — пройди её сам и запусти скрипт ещё раз,
 * всё уже собранное сохранится.
 */
(async function collectStreams() {
   const CACHE_KEY = "zhmil.collector.v1";
   const SCROLL_PAUSE = 1200; // мс между прокрутками
   const DETAILS_PAUSE = 700; // мс между заходами в видео, чтобы VK не ругался
   const EMPTY_SCROLLS_TO_STOP = 6; // столько прокруток подряд без новых видео — конец канала
   const MAX_DESCRIPTION = 3000;

   if (!/(^|\.)vk(video)?\.(ru|com)$/.test(location.hostname)) {
      alert("Запусти скрипт на странице канала: https://vkvideo.ru/@karelian_balsam");
      return;
   }

   const panel = createPanel();
   let stopped = false;
   panel.onStop(() => (stopped = true));

   // ---------- 1. Листаем канал ----------
   const found = new Map(); // id → { id, title, duration, image }
   let emptyScrolls = 0;

   while (!stopped && emptyScrolls < EMPTY_SCROLLS_TO_STOP) {
      const before = found.size;
      collectCards(found);
      panel.status("Листаю канал… найдено видео: " + found.size);
      scrollDown();
      await sleep(SCROLL_PAUSE);
      emptyScrolls = found.size === before ? emptyScrolls + 1 : 0;
   }
   collectCards(found);

   // На странице бывают чужие видео (рекомендации) — оставляем только видео канала
   const owner = mostCommonOwner(found);
   const list = [...found.values()].filter((v) => v.id.split("_")[0] === owner);

   if (!list.length) {
      panel.status("Не нашёл ни одного видео. Точно открыт канал с видео?");
      return;
   }

   // ---------- 2. Заходим в каждое видео ----------
   const cache = loadCache();
   let checked = 0;
   let captcha = false;
   stopped = false;

   for (const video of list) {
      if (stopped) break;
      if (!cache[video.id]) {
         const details = await fetchDetails(video.id);
         if (details === "captcha") {
            captcha = true;
            break;
         }
         if (details && details.title) {
            cache[video.id] = details;
            saveCache(cache);
         }
         await sleep(DETAILS_PAUSE);
      }
      checked++;
      panel.status("Собираю описания: " + checked + " из " + list.length);
   }

   // ---------- 3. Собираем файл ----------
   const streams = list.map((video) => toStream(video, cache[video.id]));
   if (streams.every((s) => s.date)) {
      streams.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
   }

   const text = buildFile(streams);
   download("streams.js", text);

   const withDescription = streams.filter((s) => s.description).length;
   panel.done(
      "Готово: " + streams.length + " видео, с описанием — " + withDescription + ".\n" +
         (captcha
            ? "VK попросил проверку на робота — пройди её и запусти скрипт ещё раз, докачаются остальные.\n"
            : "") +
         "Файл streams.js скачан — положи его в data/ на сайте.",
      text
   );
   console.log("[zhmil] Готово:", streams);

   // ================= Помощники =================

   function videoId(href) {
      const match = String(href || "").match(/video(-?\d+_\d+)/);
      return match ? match[1] : null;
   }

   // Карточка видео: поднимаемся от ссылки, пока внутри нет ссылок на другие видео
   function cardOf(link, id) {
      let el = link;
      while (el.parentElement && el.parentElement !== document.body) {
         const ids = new Set();
         el.parentElement.querySelectorAll('a[href*="video"]').forEach((a) => {
            const other = videoId(a.getAttribute("href"));
            if (other) ids.add(other);
         });
         if (ids.size > 1 || !ids.has(id)) break;
         el = el.parentElement;
      }
      return el;
   }

   function collectCards(store) {
      document.querySelectorAll('a[href*="video"]').forEach((link) => {
         const id = videoId(link.getAttribute("href"));
         if (!id) return;
         const known = store.get(id);
         if (known && known.title && known.duration && known.image) return;

         const card = cardOf(link, id);
         store.set(id, {
            id,
            title: (known && known.title) || findTitle(card, link),
            duration: (known && known.duration) || findDuration(card),
            image: (known && known.image) || findImage(card),
         });
      });
   }

   function findTitle(card, link) {
      const candidates = [
         link.getAttribute("title"),
         link.getAttribute("aria-label"),
         ...[...card.querySelectorAll("[title]")].map((el) => el.getAttribute("title")),
         ...[...card.querySelectorAll("img[alt]")].map((el) => el.getAttribute("alt")),
         ...[...card.querySelectorAll("a")].map((el) => el.textContent),
      ];
      return (
         candidates
            .map((text) => String(text || "").replace(/\s+/g, " ").trim())
            .find((text) => text.length > 3 && !isDuration(text)) || ""
      );
   }

   function findDuration(card) {
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
         const text = walker.currentNode.textContent.trim();
         if (isDuration(text)) return toSeconds(text);
      }
      return 0;
   }

   function findImage(card) {
      const img = [...card.querySelectorAll("img")].find((el) => {
         const src = el.currentSrc || el.src || "";
         return src.startsWith("http") && el.getBoundingClientRect().width >= 120;
      });
      if (img) return img.currentSrc || img.src;

      const withBackground = [...card.querySelectorAll("*")].find((el) =>
         /url\(/.test(el.style.backgroundImage)
      );
      const match = withBackground && withBackground.style.backgroundImage.match(/url\(["']?(.*?)["']?\)/);
      return match ? match[1] : "";
   }

   function scrollDown() {
      const links = document.querySelectorAll('a[href*="video"]');
      if (links.length) links[links.length - 1].scrollIntoView({ block: "end" });
      window.scrollTo(0, document.documentElement.scrollHeight);
   }

   function mostCommonOwner(store) {
      const counts = {};
      store.forEach((v) => {
         const owner = v.id.split("_")[0];
         counts[owner] = (counts[owner] || 0) + 1;
      });
      return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
   }

   // Открываем страницу видео как текст и читаем мета-теги (их VK отдаёт для превью ссылок)
   async function fetchDetails(id) {
      try {
         const response = await fetch("/video" + id, { credentials: "include" });
         if (/challenge/.test(response.url)) return "captcha";
         if (!response.ok) return null;

         const html = await response.text();
         const doc = new DOMParser().parseFromString(html, "text/html");
         const meta = (name) => {
            const el = doc.querySelector('meta[property="' + name + '"], meta[name="' + name + '"]');
            return el ? el.getAttribute("content") || "" : "";
         };
         const ld = readJsonLd(doc);

         const title = ld.name || meta("og:title");
         if (!title && /не робот|challenge/i.test(html)) return "captcha";

         const embed = ld.embedUrl || meta("og:video") || meta("og:video:url") || meta("og:video:secure_url");
         const thumb = Array.isArray(ld.thumbnailUrl) ? ld.thumbnailUrl[0] : ld.thumbnailUrl;

         return {
            title,
            description: ld.description || meta("og:description") || meta("description"),
            date: String(ld.uploadDate || meta("ya:ovs:upload_date") || meta("video:release_date") || "").slice(0, 10),
            duration: isoToSeconds(ld.duration) || Number(meta("video:duration")) || Number(meta("og:video:duration")) || 0,
            image: thumb || meta("og:image"),
            hash: (String(embed).match(/[?&]hash=(\w+)/) || [])[1] || "",
         };
      } catch (e) {
         return null;
      }
   }

   function readJsonLd(doc) {
      for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
         try {
            const data = JSON.parse(script.textContent);
            const items = Array.isArray(data) ? data : data["@graph"] || [data];
            const video = items.find((item) => item && item["@type"] === "VideoObject");
            if (video) return video;
         } catch (e) {
            // битый JSON — пропускаем
         }
      }
      return {};
   }

   function toStream(video, details) {
      details = details || {};
      const title = clean(details.title || video.title);
      return {
         id: video.id,
         title,
         date: details.date || dateFromTitle(title),
         duration: details.duration || video.duration || 0,
         image: details.image || video.image || "",
         hash: details.hash || "",
         description: clean(details.description || "", true).slice(0, MAX_DESCRIPTION),
      };
   }

   function buildFile(streams) {
      const now = new Date().toLocaleDateString("ru-RU");
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/@karelian_balsam\n" +
         " * Собрано: " + now + ", видео: " + streams.length + "\n" +
         " * Файл создаёт tools/script.js — руками не правь, просто запусти скрипт ещё раз.\n" +
         " */\n" +
         "window.STREAMS = [\n" +
         streams.map((s) => "   " + JSON.stringify(s)).join(",\n") +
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

   // "Стрим 20.11.2025" → "2025-11-20"
   function dateFromTitle(title) {
      const m = String(title).match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
      if (!m) return "";
      const year = m[3].length === 2 ? "20" + m[3] : m[3];
      return year + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
   }

   function isDuration(text) {
      return /^\d{1,2}:\d{2}(:\d{2})?$/.test(text);
   }

   function toSeconds(text) {
      return text.split(":").reduce((total, part) => total * 60 + Number(part), 0);
   }

   // "PT12H3M5S" → 43385
   function isoToSeconds(value) {
      const m = String(value || "").match(/P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      if (!m) return 0;
      return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
   }

   function loadCache() {
      try {
         return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
      } catch (e) {
         return {};
      }
   }

   function saveCache(data) {
      try {
         localStorage.setItem(CACHE_KEY, JSON.stringify(data));
      } catch (e) {
         // хранилище переполнено — просто не запомним
      }
   }

   function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
   }

   function createPanel() {
      const box = document.createElement("div");
      box.style.cssText =
         "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:16px;" +
         "background:#000;color:#fff;border:1px solid #272727;border-radius:8px;" +
         "font:15px/1.4 Arial,sans-serif;box-shadow:0 10px 40px #0008;white-space:pre-line";
      box.innerHTML =
         '<div style="font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:8px">Жмилевский.РФ · сбор стримов</div>' +
         '<div data-status>Начинаю…</div>' +
         '<div data-buttons style="display:flex;gap:6px;margin-top:12px"></div>';
      document.body.appendChild(box);

      const statusEl = box.querySelector("[data-status]");
      const buttons = box.querySelector("[data-buttons]");

      function button(label, onClick, accent) {
         const b = document.createElement("button");
         b.textContent = label;
         b.style.cssText =
            "flex:1;height:36px;border:none;border-radius:6px;cursor:pointer;font:600 14px Arial,sans-serif;" +
            (accent ? "background:#fe0000;color:#fff" : "background:#212223;color:#eee");
         b.onclick = onClick;
         buttons.appendChild(b);
         return b;
      }

      let stopButton;
      return {
         status(text) {
            statusEl.textContent = text;
         },
         onStop(handler) {
            stopButton = button("Хватит, дальше", handler);
         },
         done(text, fileText) {
            statusEl.textContent = text;
            buttons.innerHTML = "";
            button("Скачать ещё раз", () => download("streams.js", fileText), true);
            button("Закрыть", () => box.remove());
            if (stopButton) stopButton.remove();
         },
      };
   }
})();
