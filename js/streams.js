/*
 * Записи стримов: карточка и плеер VK прямо на сайте.
 * Свои таймкоды и «где остановился» хранятся в браузере зрителя.
 * Саму страницу (фильтры, поиск, адреса) собирает js/content.js.
 */
window.StreamPlayer = (function () {
   const { escapeHtml, formatTime, formatDate, readStore, writeStore } = window.Zhmil;

   const VK = "https://vk.ru";
   const WATCH_KEY = "zhmil.watch"; // { id: секунда, где остановился }
   const MARKS_KEY = "zhmil.marks"; // { id: [{ t, label }] }

   const root = document.getElementById("streams");
   const view = {
      box: root.querySelector("[data-view]"),
      player: root.querySelector("[data-player]"),
      resume: root.querySelector("[data-resume]"),
      title: root.querySelector("[data-title]"),
      meta: root.querySelector("[data-meta]"),
      tags: root.querySelector("[data-tags]"),
      desc: root.querySelector("[data-desc]"),
      vkLink: root.querySelector("[data-vk-link]"),
      markBtn: root.querySelector("[data-mark]"),
      shareBtn: root.querySelector("[data-share]"),
      marks: root.querySelector("[data-marks]"),
      noApi: root.querySelector("[data-no-api]"),
   };

   let current = null; // открытая запись
   let player = null; // VK.VideoPlayer
   let apiPromise = null;
   let lastSaved = 0;

   // ---------- Карточка ----------

   function cardHtml(stream) {
      const position = readStore(WATCH_KEY)[stream.id];
      const progress =
         position && stream.duration ? Math.min(100, Math.round((position / stream.duration) * 100)) : 0;
      return (
         '<a class="stream-card" href="#streams/' + stream.id + '">' +
         '<span class="stream-card__thumb">' +
         (stream.image
            ? '<img src="' + escapeHtml(stream.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer" />'
            : '<span class="cover-placeholder">' + escapeHtml(stream.title) + "</span>") +
         (stream.duration ? '<span class="stream-card__duration">' + formatTime(stream.duration) + "</span>" : "") +
         (progress ? '<span class="stream-card__progress" style="width:' + progress + '%"></span>' : "") +
         "</span>" +
         '<span class="stream-card__title">' + escapeHtml(stream.title) + "</span>" +
         '<span class="stream-card__meta">' + escapeHtml(formatDate(stream.date)) + "</span>" +
         tagsHtml(stream.tags) +
         "</a>"
      );
   }

   function tagsHtml(tags) {
      if (!tags || !tags.length) return "";
      return (
         '<span class="tags">' +
         tags.map((t) => '<span class="tag">' + escapeHtml(t) + "</span>").join("") +
         "</span>"
      );
   }

   // ---------- Плеер ----------

   // stream — запись из списка (или { id } для видео, которого в списке нет)
   function open(stream, startAt) {
      if (current && current.id === stream.id) {
         if (startAt !== null && startAt !== undefined) seek(startAt);
         return;
      }
      close();

      const [oid, vid] = stream.id.split("_");
      current = stream;

      const saved = readStore(WATCH_KEY)[stream.id] || 0;
      const fromAddress = startAt !== null && startAt !== undefined;
      const start = fromAddress ? startAt : saved > 30 ? saved : 0;

      const src =
         VK + "/video_ext.php?oid=" + oid + "&id=" + vid +
         (stream.hash ? "&hash=" + stream.hash : "") +
         "&hd=3&autoplay=1&js_api=1" +
         (start ? "&t=" + vkTime(start) : "");

      view.player.innerHTML =
         '<iframe src="' + src + '" title="' + escapeHtml(stream.title || "Запись стрима") + '"' +
         ' allow="autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock"></iframe>';

      view.resume.hidden = fromAddress || !start;
      view.resume.innerHTML =
         "Продолжаем с " + formatTime(start) +
         ' · <button type="button" data-seek="0">смотреть сначала</button>';

      view.title.textContent = stream.title || "Запись стрима";
      view.meta.textContent = [formatDate(stream.date), stream.duration ? formatTime(stream.duration) : ""]
         .filter(Boolean)
         .join(" · ");
      view.tags.innerHTML = tagsHtml(stream.tags);
      view.desc.textContent = stream.description || "";
      view.desc.hidden = !stream.description;
      view.vkLink.href = "https://vkvideo.ru/video" + stream.id;

      renderMarks();
      setApiReady(false);
      view.box.hidden = false;
      root.scrollTop = 0;

      connectApi(view.player.querySelector("iframe"));
   }

   function close() {
      if (player) {
         try {
            player.destroy();
         } catch (e) {
            // плеер уже закрыт
         }
      }
      player = null;
      current = null;
      view.player.innerHTML = "";
      view.box.hidden = true;
   }

   function pause() {
      try {
         if (player) player.pause();
      } catch (e) {
         // ничего
      }
   }

   // Официальный JS API плеера VK: перемотка, текущее время, события
   function connectApi(iframe) {
      if (!apiPromise) {
         apiPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = VK + "/js/api/videoplayer.js";
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
         });
      }

      apiPromise
         .then(() => {
            if (!current || !iframe.isConnected) return;
            player = window.VK.VideoPlayer(iframe);
            player.on("inited", () => setApiReady(true));
            player.on("timeupdate", (state) => savePosition(state.time));
            setApiReady(true);
         })
         .catch(() => setApiReady(false, true));
   }

   function setApiReady(ready, failed) {
      view.markBtn.disabled = !ready;
      view.shareBtn.disabled = !ready;
      view.noApi.hidden = !failed;
   }

   function currentTime() {
      try {
         return Math.floor(player.getCurrentTime()) || 0;
      } catch (e) {
         return 0;
      }
   }

   function seek(seconds) {
      if (player) {
         try {
            player.seek(seconds);
            player.play();
            return;
         } catch (e) {
            // API не ответило — перезагрузим плеер с нужного места
         }
      }
      if (current) {
         const stream = current;
         current = null;
         open(stream, seconds);
      }
   }

   function savePosition(seconds) {
      if (!current || !seconds) return;
      const now = Date.now();
      if (now - lastSaved < 5000) return;
      lastSaved = now;
      const watched = readStore(WATCH_KEY);
      watched[current.id] = Math.floor(seconds);
      writeStore(WATCH_KEY, watched);
   }

   // ---------- Свои таймкоды ----------

   function getMarks() {
      return (current && readStore(MARKS_KEY)[current.id]) || [];
   }

   function setMarks(marks) {
      const all = readStore(MARKS_KEY);
      if (marks.length) all[current.id] = marks;
      else delete all[current.id];
      writeStore(MARKS_KEY, all);
      renderMarks();
   }

   function renderMarks() {
      const marks = getMarks();
      view.marks.innerHTML = marks.length
         ? marks
              .map(
                 (mark, i) =>
                    '<li class="mark" data-index="' + i + '">' +
                    '<button class="mark__time" type="button" data-seek="' + mark.t + '">' + formatTime(mark.t) + "</button>" +
                    '<input class="mark__label" value="' + escapeHtml(mark.label || "") + '" placeholder="Подпись" aria-label="Подпись к таймкоду" />' +
                    '<button class="lot__remove" type="button" title="Удалить" data-remove-mark>✕</button>' +
                    "</li>"
              )
              .join("")
         : '<li class="marks__empty">Пока пусто</li>';
   }

   view.markBtn.addEventListener("click", () => {
      const t = currentTime();
      const marks = getMarks().filter((m) => m.t !== t);
      marks.push({ t, label: "" });
      marks.sort((a, b) => a.t - b.t);
      setMarks(marks);
      const input = view.marks.querySelector('[data-seek="' + t + '"] + .mark__label');
      if (input) input.focus();
   });

   view.shareBtn.addEventListener("click", () => {
      const url = location.href.split("#")[0] + "#streams/" + current.id + "@" + currentTime();
      const copy =
         navigator.clipboard && window.isSecureContext
            ? navigator.clipboard.writeText(url)
            : Promise.reject();
      copy.then(
         () => {
            const old = view.shareBtn.textContent;
            view.shareBtn.textContent = "Скопировано";
            setTimeout(() => (view.shareBtn.textContent = old), 1500);
         },
         () => prompt("Ссылка на момент:", url)
      );
   });

   view.marks.addEventListener("change", (e) => {
      if (!e.target.matches(".mark__label")) return;
      const marks = getMarks();
      const index = Number(e.target.closest("[data-index]").dataset.index);
      marks[index].label = e.target.value.trim();
      setMarks(marks);
   });

   view.marks.addEventListener("click", (e) => {
      if (!e.target.matches("[data-remove-mark]")) return;
      const index = Number(e.target.closest("[data-index]").dataset.index);
      setMarks(getMarks().filter((_, i) => i !== index));
   });

   view.box.addEventListener("click", (e) => {
      const button = e.target.closest("[data-seek]");
      if (!button) return;
      seek(Number(button.dataset.seek));
      if (button.closest("[data-resume]")) view.resume.hidden = true;
   });

   // 5025 → "1h23m45s" — так VK понимает время старта
   function vkTime(seconds) {
      return Math.floor(seconds / 3600) + "h" + Math.floor((seconds % 3600) / 60) + "m" + (seconds % 60) + "s";
   }

   return { cardHtml, open, close, pause, isOpen: () => Boolean(current) };
})();
