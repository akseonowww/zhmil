/*
 * Записи стримов: карточка, история, плеер VK и дополнительные окна просмотра.
 */
window.StreamPlayer = (function () {
   const { escapeHtml, formatTime, formatDate, parseTimestampLines, readStore, writeStore } = window.Zhmil;

   const VK = "https://vk.ru";
   const WATCH_KEY = "zhmil.watch";
   const HISTORY_KEY = "zhmil.history";
   const FAVORITE_KEY = "zhmil.favorites";

   const root = document.getElementById("streams");
   let history = readStore(HISTORY_KEY);
   let windows = [];
   let nextZ = 100;
   let apiPromise = null;

   const container = document.createElement("div");
   container.className = "stream-windows";
   container.setAttribute("aria-label", "Открытые записи стримов");
   document.body.appendChild(container);

   window.addEventListener("storage", (event) => {
      if (event.key === HISTORY_KEY) history = readStore(HISTORY_KEY);
      if (event.key === FAVORITE_KEY) windows.forEach(renderFavorite);
   });

   function formatStreamTitle(title) {
      return String(title || "")
         .replace(/\s*\(\d{1,2}\.\d{1,2}\.\d{2,4}\)\s*$/, "")
         .replace(/\s*[(\[]\d{1,2}\.\d{1,2}\.\d{2,4}[)\]]\s*$/, "")
         .trim();
   }

   function categoryTitle(title, category) {
      const clean = formatStreamTitle(title);
      if (!category) return coloredTitleHtml(clean);

      const segments = clean
         .split(/,(?![^()]*\))/)
         .map((segment) => segment.trim())
         .filter(Boolean);

      for (const segment of segments) {
         if (segment.toLowerCase().includes(category.toLowerCase())) return escapeHtml(
            segment
               .replace(/\bЖмиль (Подкаст|Докаст)\b\s*(?:\(.*?\))?\s*(?:[-–—]\s*)?/gi, "")
               .replace(/\bЖмуз[- ]?ТВ\b/gi, "")
               .replace(/\s*(?:\(.*?\)|\[.*?\])\s*/g, "")
               .replace(/\s*[-–—]\s*$/, "")
               .trim()
         );
      }
      return escapeHtml(clean
         .replace(/\bЖмуз[- ]?ТВ\b/gi, "")
         .replace(/\s*[-–—]\s*$/, "")
         .trim());
   }

   function coloredTitleHtml(title) {
      const clean = formatStreamTitle(title);
      const themePatterns = [
         [/^(Жмиль Подкаст|Жмиль Докаст)/i, "theme theme--podcast"],
         [/(^|[\s(,])(х\/ф|д\/ф|к\/ф|кино|фильм)/i, "theme theme--film"],
         [/(^|[\s(,])(аниме|аниме\s)/i, "theme theme--anime"],
         [/(^|[\s(,])(сериал|т\/с)/i, "theme theme--series"],
         [/(^|[\s(,])(м\/ф|мультсериал|мультфильм|мульт)/i, "theme theme--cartoon"],
         [/(^|[\s(,])(игра|gta|майн|starcraft)/i, "theme theme--game"],
         [/(^|[\s(,])(интервью)/i, "theme theme--interview"],
         [/(^|[\s(,])(видосы|видос)/i, "theme theme--videos"],
      ];

      let html = escapeHtml(clean);
      themePatterns.forEach(([pattern, className]) => {
         if (pattern.test(clean)) html = html.replace(/(Жмиль Подкаст|Жмиль Докаст|х\/ф|д\/ф|к\/ф|кино|фильм|аниме|сериал|т\/с|м\/ф|мультсериал|мультфильм|мульт|игра|gta|майн|starcraft|интервью|видосы|видос)/gi,
            '<span class="' + className + '">$1</span>');
      });

      return html.replace(/([,|])/g, '<span class="stream-card__comma">$1</span>');
   }

   function cardHtml(stream, options = {}) {
      const position = readStore(WATCH_KEY)[stream.id];
      const progress = position && stream.duration
         ? Math.min(100, Math.round((position / stream.duration) * 100))
         : 0;
      const titleHtml = options.titleHtml || coloredTitleHtml(stream.title);
      const openedAt = options.openedAt
         ? '<span class="stream-card__opened">Открывали ' +
           escapeHtml(new Date(options.openedAt).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) +
           "</span>"
         : "";
      const rowKey = options.rowKey || "address";

      const tags = options.hideTags ? "" : tagsHtml(stream.tags);
      return (
         '<a class="stream-card" href="' + escapeHtml(streamHref(stream.id)) + '"' +
         ' aria-expanded="false"' +
         ' data-stream-id="' + escapeHtml(stream.id) + '"' +
         ' data-row-key="' + escapeHtml(rowKey) + '">' +
         '<span class="stream-card__thumb">' +
         (stream.image
            ? '<img src="' + escapeHtml(stream.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer" />'
            : '<span class="cover-placeholder">' + escapeHtml(formatStreamTitle(stream.title)) + "</span>") +
         (stream.duration ? '<span class="stream-card__duration">' + formatCardDuration(stream.duration) + "</span>" : "") +
         (progress ? '<span class="stream-card__progress-label" aria-label="Просмотрено ' + progress + '%">' + progress + "%</span>" : "") +
         "</span>" +
         '<span class="stream-card__title">' + titleHtml + "</span>" +
         '<span class="stream-card__meta">' + escapeHtml(formatCatalogYear(stream.date)) + "</span>" +
         openedAt +
         tags +
         "</a>"
      );
   }

   // Адрес записи: /cat/@Жмиль/s/<id> (js/streamer.js), без него — старый #streams/<id>
   function streamHref(id, seconds) {
      return window.LiteLinks ? window.LiteLinks.stream(id, seconds) : "#streams/" + id + (seconds ? "@" + seconds : "");
   }

   function formatShortDate(date) {
      const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (!m) return "";
      const months = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
      return Number(m[3]) + " " + months[Number(m[2]) - 1] + " " + m[1];
   }

   function formatCatalogYear(date) {
      const match = String(date || "").match(/^(\d{4})/);
      return match ? match[1] : "";
   }

   function formatCardDuration(seconds) {
      const settings = readStore("zhmil.catalog.settings");
      const format = settings.durationFormat || "human";
      if (format === "full") return formatTime(seconds);
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      if (format === "hours") return hours + " ч";
      return (hours ? hours + " ч " : "") + minutes + " мин";
   }

   function tagsHtml(tags) {
      if (!tags || !tags.length) return "";
      return '<span class="tags">' +
         tags.slice(0, 4).map((tag) => '<span class="tag">' + escapeHtml(tag) + "</span>").join("") +
         "</span>";
   }

   function getHistory() {
      return Object.entries(history)
         .map(([id, value]) => ({ id, openedAt: Number(value && value.openedAt) || 0 }))
         .sort((a, b) => b.openedAt - a.openedAt);
   }

   function open(stream, startAt, rowKey, related, anchor) {
      if (!stream) return;
      rowKey = rowKey || "address:" + stream.id;
      const sameRow = windows.find((state) => state.rowKey === rowKey);
      if (sameRow) close(sameRow);

      history[stream.id] = { openedAt: Date.now() };
      writeStore(HISTORY_KEY, history);

      const state = {
         id: "stream-window-" + String(Date.now()) + "-" + Math.random().toString(36).slice(2, 7),
         rowKey,
         stream,
         anchor,
         related: uniqueStreams(related && related.length ? related : (window.CATALOG_STREAMS || window.STREAMS || [stream])),
         activeTab: "about",
         z: ++nextZ,
         player: null,
         playerReady: false,
         lastSaved: 0,
         endedHandled: false,
      };

      const element = document.createElement("section");
      element.className = "stream-window stream-inline";
      element.id = state.id;
      element.setAttribute("role", "dialog");
      element.setAttribute("aria-modal", "false");
      element.innerHTML = windowTemplate(state);
      if (anchor && anchor.matches(".stream-card")) {
         anchor.classList.add("is-open");
         anchor.setAttribute("aria-expanded", "true");
      }
      // Открыто по адресу — вверху каталога; иначе под строкой с обложкой (в сетке) или под рядом — см. Zhmil.placeInline
      if (anchor && anchor.matches("[data-route-slot]")) {
         windows.filter((other) => other.anchor === anchor).forEach(close);
         anchor.appendChild(element);
      } else if (!anchor || !window.Zhmil.placeInline(anchor, element)) container.appendChild(element);
      state.element = element;
      windows.push(state);
      element.classList.add("is-visible");

      cascade(state);
      activate(state);
      bind(state);
      loadStream(state, stream, startAt);
      renderFavorite(state);
      element.scrollIntoView({ behavior: "smooth", block: "start" });
   }

   function uniqueStreams(list) {
      const map = new Map();
      (list || []).forEach((stream) => {
         if (stream && stream.id && !map.has(stream.id)) map.set(stream.id, stream);
      });
      return [...map.values()];
   }

   function windowTemplate(state) {
      const stream = state.stream;
      return (
         '<div class="stream-window__top">' +
            '<nav class="stream-window__tabs" role="tablist" aria-label="Разделы записи">' +
               tabButton("about", "О стриме", true) +
               tabButton("details", "Подробнее", false) +
            "</nav>" +
            '<button class="stream-window__close" type="button" data-action="close" aria-label="Закрыть окно">×</button>' +
         "</div>" +
         '<div class="stream-window__body">' +
            '<div class="stream-window__panel is-active" data-tab="about">' +
               '<div class="stream-window__main">' +
                  '<div class="stream-window__player" data-player>' +
                     '<div class="stream-window__loading" data-loading><span></span><b>Загрузка плеера VK…</b></div>' +
                     '<div class="stream-window__error" data-error hidden>Видео недоступно для встроенного просмотра. <a data-vk target="_blank" rel="noopener">Открыть запись в VK</a></div>' +
                     '<div class="stream-window__player-controls">' +
                        '<button type="button" data-player-mute aria-label="Включить звук" aria-pressed="true">' +
                           '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a3.5 3.5 0 0 0-2-3.16v6.32a3.5 3.5 0 0 0 2-3.16zM14.5 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>' +
                        "</button>" +
                        '<button type="button" data-player-fullscreen aria-label="На весь экран">' +
                           '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4V4zm10 0h6v6h-2V6h-4V4zM4 14h2v4h4v2H4v-6zm14 0h2v6h-6v-2h4v-4z"/></svg>' +
                        "</button>" +
                     '</div>' +
                  "</div>" +
                  '<h1 class="stream-window__title" data-window-title>' + coloredTitleHtml(formatStreamTitle(stream.title)) + "</h1>" +
                  '<div class="stream-window__meta" data-window-meta></div>' +
                  '<div class="stream-window__actions">' +
                     '<button class="stream-window__favorite" type="button" data-action="favorite"></button>' +
                     mediaStatusSelect("stream:" + stream.id) +
                     '<a class="stream-window__vk" data-vk target="_blank" rel="noopener">VK Видео ↗</a>' +
                  "</div>" +
                  '<div class="stream-window__chapter-line" data-chapters></div>' +
               "</div>" +
               '<aside class="stream-window__summary">' +
                  '<div class="stream-window__tags" data-window-tags></div>' +
                  '<div class="stream-parts" data-parts hidden></div>' +
                  '<p class="stream-window__description" data-description hidden></p>' +
               "</aside>" +
            "</div>" +
            '<div class="stream-window__panel" data-tab="details">' +
               '<div class="stream-details" data-details></div>' +
            "</div>" +
         "</div>"
      );
   }

   function tabButton(name, label, active) {
      return '<button class="stream-window__tab" type="button" role="tab" data-tab-button="' + name +
         '" aria-selected="' + active + '">' + escapeHtml(label) + "</button>";
   }

   function bind(state) {
      state.element.addEventListener("pointerdown", () => activate(state));
      state.element.querySelector('[data-action="close"]').addEventListener("click", () => close(state));
      state.element.querySelector('[data-action="favorite"]').addEventListener("click", () => toggleFavorite(state));
      state.element.querySelector("[data-media-status]").addEventListener("change", (event) => {
         window.Zhmil.setMediaStatus(event.currentTarget.dataset.mediaStatus, event.currentTarget.value);
      });

      state.element.querySelectorAll("[data-tab-button]").forEach((button) => {
         button.addEventListener("click", () => setTab(state, button.dataset.tabButton));
      });

      state.element.querySelectorAll("[data-player]").forEach((player) => {
         player.addEventListener("click", (event) => {
            const chapter = event.target.closest("[data-seek]");
            if (chapter) seek(state, Number(chapter.dataset.seek));
         });
      });

      state.element.querySelector("[data-chapters]").addEventListener("click", (event) => {
         const chapter = event.target.closest("[data-seek]");
         if (chapter) seek(state, Number(chapter.dataset.seek));
      });
      // Части стрима: время — перемотать, название — открыть фильм/игру/плейлист (ссылку ловит js/content.js)
      state.element.querySelector("[data-parts]").addEventListener("click", (event) => {
         const part = event.target.closest("[data-seek]");
         if (part) seek(state, Number(part.dataset.seek));
      });

      state.element.querySelector("[data-player-mute]").addEventListener("click", (event) => {
         const button = event.currentTarget;
         const muted = button.getAttribute("aria-pressed") !== "true";
         button.setAttribute("aria-pressed", String(muted));
         button.setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук");
         button.innerHTML = muted
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a3.5 3.5 0 0 0-2-3.16v6.32a3.5 3.5 0 0 0 2-3.16zM14.5 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a3.5 3.5 0 0 0-2-3.16v6.32a3.5 3.5 0 0 0 2-3.16z"/></svg>';
         if (state.player) {
            try {
               if (muted) state.player.mute();
               else state.player.unMute();
            } catch (e) {}
         }
      });
      state.element.querySelector("[data-player-fullscreen]").addEventListener("click", () => {
         const player = state.element.querySelector("[data-player]");
         if (player.requestFullscreen) player.requestFullscreen();
         else if (player.webkitRequestFullscreen) player.webkitRequestFullscreen();
      });

      renderFavorite(state);
   }

   function cascade(state) {
      const index = windows.indexOf(state);
      const offset = Math.min(index * 18, 72);
      state.element.style.setProperty("--window-offset", offset + "px");
   }

   function activate(state) {
      state.z = ++nextZ;
      state.element.style.zIndex = String(state.z);
      state.element.classList.add("is-active");
      windows.forEach((other) => {
         if (other !== state) other.element.classList.remove("is-active");
      });
      windows.forEach((other) => {
         if (other !== state) {
            const el = other.element;
            el.style.zIndex = String(Math.min(Number(el.style.zIndex) || 100, nextZ - 1));
         }
      });
   }

   function close(state) {
      if (state.player) {
         try { state.player.destroy(); } catch (e) {}
      }
      windows = windows.filter((item) => item !== state);
      state.element.classList.remove("is-visible");
      state.element.classList.add("is-closing");
      if (state.anchor && state.anchor.isConnected) {
         state.anchor.classList.remove("is-open");
         state.anchor.setAttribute("aria-expanded", "false");
      }
      setTimeout(() => state.element.remove(), 180);
      windows.forEach(cascade);
      // Адрес вернёт к списку js/content.js
      if (windows.length === 0) window.dispatchEvent(new CustomEvent("zhmil:stream-close", { detail: { id: state.stream.id } }));
   }

   function setTab(state, tab) {
      state.activeTab = tab;
      state.element.querySelectorAll("[data-tab-button]").forEach((button) =>
         button.setAttribute("aria-selected", String(button.dataset.tabButton === tab))
      );
      state.element.querySelectorAll("[data-tab]").forEach((panel) =>
         panel.classList.toggle("is-active", panel.dataset.tab === tab)
      );
   }

   function loadStream(state, stream, startAt) {
      state.stream = stream;
      try {
         const [oid, vid] = String(stream.id).split("_");
         if (!/^-?\d+$/.test(oid) || !/^\d+$/.test(vid)) {
            showError(state);
            return;
         }

         const saved = readStore(WATCH_KEY)[stream.id] || 0;
      const start = startAt !== null && startAt !== undefined ? startAt : saved > 30 ? saved : 0;
         const src = VK + "/video_ext.php?oid=" + oid + "&id=" + vid +
         (stream.hash ? "&hash=" + stream.hash : "") +
         "&hd=" + vkHd(stream.quality) + "&autoplay=1&muted=1&js_api=1" +
         (start ? "&t=" + vkTime(start) : "");

         const playerBox = state.element.querySelector("[data-player]");
         const oldFrame = playerBox.querySelector("iframe");
      if (oldFrame) oldFrame.remove();
      playerBox.querySelector("[data-loading]").hidden = false;
      playerBox.querySelector("[data-error]").hidden = true;
         const frame = document.createElement("iframe");
         frame.src = src;
      frame.title = formatStreamTitle(stream.title);
         frame.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock";
      frame.addEventListener("load", () => {
         playerBox.querySelector("[data-loading]").hidden = true;
      });
         playerBox.appendChild(frame);

      state.element.querySelector("[data-window-title]").innerHTML = coloredTitleHtml(formatStreamTitle(stream.title));
      const meta = [
         stream.date ? formatShortDate(stream.date) : "",
         stream.duration ? formatWindowDuration(stream.duration) : "",
         "ВК Видео",
      ].filter(Boolean);
      state.element.querySelector("[data-window-meta]").innerHTML =
         meta.map((text) => '<span>' + escapeHtml(text) + "</span>").join('<i aria-hidden="true">·</i>');
      state.element.querySelector("[data-window-tags]").innerHTML = tagsHtml(stream.tags);

      const description = String(stream.description || "").trim();
      const descriptionEl = state.element.querySelector("[data-description]");
      const plainDescription = parseTimestampLines(description)
         .filter((line) => line.text)
         .map((line) => line.text)
         .join("\n");
      descriptionEl.textContent = plainDescription;
      descriptionEl.hidden = !plainDescription;

      const chapterEl = state.element.querySelector("[data-chapters]");
      // Таймкоды из streams.js (там и свои, поправленные в «Базе» сборщика), иначе — из описания
      const chapters = (Array.isArray(stream.chapters) && stream.chapters.length
         ? stream.chapters.map((chapter) => ({ seconds: Number(chapter[0]) || 0, label: chapter[2] || "" }))
         : parseTimestampLines(description)
      ).filter((line) =>
         line.seconds !== undefined && (!stream.duration || line.seconds <= stream.duration)
      );
      chapterEl.innerHTML = chapters.length
         ? chapters.map((line) =>
            '<button type="button" data-seek="' + line.seconds + '">' +
            '<time>' + escapeHtml(formatTime(line.seconds)) + "</time>" +
            '<span>' + escapeHtml(line.label || "Перейти") + "</span></button>"
         ).join("")
         : "";

      state.element.querySelectorAll("[data-vk]").forEach((link) =>
         link.href = "https://vkvideo.ru/video" + stream.id
      );

      // Из чего стрим: подкаст, мультфильмы, игра — со ссылками и временем (собирает js/content.js)
      const partsEl = state.element.querySelector("[data-parts]");
      const partsHtml = window.LiteCatalog && window.LiteCatalog.partsHtml ? window.LiteCatalog.partsHtml(stream, chapters) : "";
      partsEl.innerHTML = partsHtml;
      partsEl.hidden = !partsHtml;

      renderRecordings(state);
      renderDetails(state);
      window.dispatchEvent(new CustomEvent("zhmil:stream-play", { detail: { id: stream.id, element: state.element } }));
      state.element.querySelector("[data-media-status]").value =
         window.Zhmil.getMediaStatus("stream:" + stream.id) ||
         (readStore(FAVORITE_KEY)[stream.id] ? "liked" : "");
      history[stream.id] = { openedAt: Date.now() };
      writeStore(HISTORY_KEY, history);
      connectApi(state, frame);
      } catch (e) {
         console.error("[zhmil] Не удалось обновить окно записи:", e);
         state.element.dataset.loadError = e.message || String(e);
         showError(state);
      }
   }

   function showError(state) {
      const loading = state.element.querySelector("[data-loading]");
      const error = state.element.querySelector("[data-error]");
      if (loading) loading.hidden = true;
      if (error) error.hidden = false;
   }

   function connectApi(state, frame) {
      ensureApi().then(() => {
         if (!frame.isConnected || !windows.includes(state)) return;
         try {
            state.player = window.VK.VideoPlayer(frame);
            try { state.player.mute(); } catch (e) {}
            state.player.on("inited", () => { state.playerReady = true; });
            state.player.on("timeupdate", (payload) => savePosition(state, payload.time));
            try {
               state.player.on("ended", () => playNext(state));
            } catch (error) {
               console.error("[zhmil] VK VideoPlayer не поддерживает автопереход:", error);
            }
            state.playerReady = true;
         } catch (e) {
            showError(state);
         }
      }).catch(() => showError(state));
   }

   function ensureApi() {
      if (!apiPromise) {
         apiPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = VK + "/js/api/videoplayer.js";
            script.onload = resolve;
            script.onerror = () => reject(new Error("Не удалось загрузить VK VideoPlayer API"));
            document.head.appendChild(script);
         });
      }
      return apiPromise;
   }

   function attachEnded(frame, callback) {
      ensureApi().then(() => {
         if (!frame.isConnected) return;
         try {
            const player = window.VK.VideoPlayer(frame);
            player.on("ended", callback);
         } catch (error) {
            console.error("[zhmil] Не удалось включить автопереход:", error);
         }
      }).catch((error) => console.error("[zhmil] Не удалось подключить VK VideoPlayer API:", error));
   }

   function playNext(state) {
      if (state.endedHandled) return;
      state.endedHandled = true;
      window.Zhmil.setMediaStatus("stream:" + state.stream.id, "finished");
      const currentIndex = state.related.findIndex((item) => item.id === state.stream.id);
      const next = currentIndex >= 0 ? state.related[currentIndex + 1] : null;
      if (!next) return;
      const section = state.anchor && state.anchor.closest(".catalog-section");
      const nextAnchor = section && [...section.querySelectorAll(".stream-card")]
         .find((card) => card.dataset.streamId === next.id);
      open(next, null, state.rowKey, state.related, nextAnchor || null);
   }

   function mediaStatusSelect(key) {
      const current = window.Zhmil.getMediaStatus(key) ||
         (key.startsWith("stream:") && readStore(FAVORITE_KEY)[key.slice(7)] ? "liked" : "");
      return '<label class="media-status media-status--stream"><span>Мой статус</span><select data-media-status="' +
         escapeHtml(key) + '"><option value="">Не выбрано</option>' +
         window.Zhmil.MEDIA_STATUSES.map((status) =>
            '<option value="' + status.id + '"' + (current === status.id ? " selected" : "") + '>' +
               escapeHtml(status.label) + "</option>"
         ).join("") + "</select></label>";
   }

   function savePosition(state, seconds) {
      if (!seconds) return;
      const now = Date.now();
      if (now - state.lastSaved < 5000) return;
      state.lastSaved = now;
      const watched = readStore(WATCH_KEY);
      watched[state.stream.id] = Math.floor(seconds);
      writeStore(WATCH_KEY, watched);
   }

   function seek(state, seconds) {
      if (state.player) {
         try {
            state.player.seek(seconds);
            state.player.play();
            return;
         } catch (e) {}
      }
      loadStream(state, state.stream, seconds);
   }

   // Качество плеера VK по лучшему качеству записи (quality из сборщика): hd=4 — FullHD, 3 — 720p, 2 — 480p, 1 — 360p.
   // Неизвестно — FullHD
   function vkHd(quality) {
      const q = Number(quality);
      if (!q || q >= 1080) return 4;
      return q >= 720 ? 3 : q >= 480 ? 2 : 1;
   }

   function vkTime(seconds) {
      return Math.floor(seconds / 3600) + "h" +
         Math.floor((seconds % 3600) / 60) + "m" +
         (seconds % 60) + "s";
   }

   function formatWindowDuration(seconds) {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      return (h ? h + " ч " : "") + (m ? m + " мин" : (!h ? "0 мин" : ""));
   }

   function renderRecordings(state) {
      const box = state.element.querySelector("[data-recordings]");
      if (!box) return;
      const list = uniqueStreams(state.related);
      box.innerHTML =
         '<div class="stream-recordings__grid">' +
         list.map((stream) =>
            '<button class="stream-recording" type="button" data-recording-id="' + escapeHtml(stream.id) + '"' +
            ' aria-pressed="' + String(stream.id === state.stream.id) + '">' +
            '<span class="stream-recording__title">' + escapeHtml(formatStreamTitle(stream.title)) + "</span>" +
            '<span class="stream-recording__meta">' +
            [formatDate(stream.date), stream.duration ? formatTime(stream.duration) : ""].filter(Boolean).join(" · ") +
            "</span>" +
            "</button>"
         ).join("") +
         "</div>";
      box.querySelectorAll("[data-recording-id]").forEach((button) => {
         button.addEventListener("click", () => {
            const stream = list.find((item) => item.id === button.dataset.recordingId);
            if (stream) loadStream(state, stream, 0);
         });
      });
   }

   function renderDetails(state) {
      const stream = state.stream;
      const details = [
         ["Автор", window.LiteCatalog && window.LiteCatalog.streamerName ? window.LiteCatalog.streamerName(stream) : "Жмиль"],
         ["Дата", stream.date ? formatDate(stream.date) : ""],
         ["Категория", stream.tags && stream.tags.length ? stream.tags.join(", ") : ""],
         ["Платформа", "VK Видео"],
         ["Продолжительность", stream.duration ? formatTime(stream.duration) : ""],
      ].filter(([, value]) => value);
      state.element.querySelector("[data-details]").innerHTML =
         details.map(([label, value]) =>
            '<div class="stream-detail"><span>' + escapeHtml(label) + "</span><strong>" +
            escapeHtml(value) + "</strong></div>"
         ).join("");
   }

   function toggleFavorite(state) {
      const favorites = readStore(FAVORITE_KEY);
      if (favorites[state.stream.id]) delete favorites[state.stream.id];
      else favorites[state.stream.id] = true;
      writeStore(FAVORITE_KEY, favorites);
      renderFavorite(state);
   }

   function renderFavorite(state) {
      const button = state.element && state.element.querySelector('[data-action="favorite"]');
      if (!button) return;
      const active = Boolean(readStore(FAVORITE_KEY)[state.stream.id]);
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
      button.textContent = active ? "★ В избранном" : "☆ В избранное";
      const status = state.element.querySelector("[data-media-status]");
      if (status && !window.Zhmil.getMediaStatus("stream:" + state.stream.id)) {
         status.value = active ? "liked" : "";
      }
   }

   function closeAll() {
      [...windows].forEach(close);
   }

   function isOpen() {
      return windows.length > 0;
   }

   function pause() {
      windows.forEach((state) => {
         if (state.player) {
            try { state.player.pause(); } catch (e) {}
         }
      });
   }

   return {
      cardHtml, open, closeAll, close, pause, getHistory, isOpen, formatStreamTitle, coloredTitleHtml, attachEnded,
   };
})();
