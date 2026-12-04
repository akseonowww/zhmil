/*
 * Помойный аукцион под стрим: таймер с миллисекундами, слоты, комментарий над таймером.
 * Слева и справа пустые зоны — туда в OBS ставятся чат, нейросеть и камера
 * (кнопка «Разметка» показывает, где они).
 * Всё сохраняется в браузере (localStorage) — после перезагрузки ничего не пропадёт.
 * Фон и текст по умолчанию — data/config.js → auction.
 */
(function () {
   const root = document.getElementById("auction");
   if (!root) return;

   const STORAGE_KEY = "zhmil.auction";
   const HISTORY_LIMIT = 100;
   const config = (window.SITE_CONFIG && window.SITE_CONFIG.auction) || {};
   const START_MS = (config.startMinutes || 10) * 60 * 1000;

   const els = {
      bg: root.querySelector("[data-bg]"),
      video: root.querySelector("[data-bg-video]"),
      comment: root.querySelector("[data-comment]"),
      time: root.querySelector("[data-time]"),
      playIcon: root.querySelector("[data-play-icon]"),
      form: root.querySelector("[data-add-form]"),
      list: root.querySelector("[data-lots]"),
      empty: root.querySelector("[data-empty]"),
      undo: root.querySelector('[data-action="undo"]'),
      redo: root.querySelector('[data-action="redo"]'),
      winner: root.querySelector("[data-winner]"),
      winnerName: root.querySelector("[data-winner-name]"),
      winnerSum: root.querySelector("[data-winner-sum]"),
      alreadyWatched: root.querySelector("[data-already-watched]"),
   };

   const ICON_PLAY = "M8 5v14l11-7z";
   const ICON_PAUSE = "M6 5h4v14H6zM14 5h4v14h-4z";

   /*
    * Состояние:
    *   lots    — [{ id, name, sum }]
    *   timer   — ms: сколько осталось на паузе; endsAt: когда закончится, если идёт
    *   history — снимки списка лотов для кнопок «Назад» / «Вперёд»
    *   comment — текст над таймером
    */
   const state = load();
   const timer = state.timer;

   // ================= Хранилище =================

   function load() {
      let saved = null;
      try {
         saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      } catch (e) {
         saved = null;
      }
      const fresh = {
         lots: [],
         nextId: 1,
         timer: { ms: START_MS, endsAt: null },
         history: [[]],
         historyIndex: 0,
         comment: config.comment || "",
      };
      if (!saved) return fresh;

      // Старая версия хранила секунды
      if (saved.timer && saved.timer.ms === undefined) {
         saved.timer.ms = (saved.timer.seconds || 0) * 1000;
         delete saved.timer.seconds;
      }
      return { ...fresh, ...saved };
   }

   function save() {
      try {
         localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
         // нет доступа к хранилищу — аукцион просто не переживёт перезагрузку
      }
   }

   // ================= Фон =================

   // Картинка видна сразу, видео грузим только когда открыли вкладку
   if (config.backgroundImage) {
      els.bg.style.backgroundImage = 'url("' + config.backgroundImage + '")';
   }
   // Видео-фона в разметке может не быть (фон отключён) — тогда и слушать нечего
   if (els.video) {
      els.video.addEventListener("error", () => (els.video.hidden = true));
      els.video.addEventListener("playing", () => els.bg && els.bg.classList.add("has-video"));
   }

   function startBackground() {
      // Фон аукциона отключён; пользователи выбирают разметку и фоновые обложки сами.
   }

   document.addEventListener("tabchange", (e) => {
      if (e.detail === "auction") startBackground();
   });
   if (root.closest(".tab-panel").getAttribute("aria-hidden") === "false") startBackground();

   // ================= Комментарий над таймером =================

   els.comment.textContent = state.comment || "";

   els.comment.addEventListener("input", () => {
      state.comment = els.comment.textContent.trim();
      if (!state.comment) els.comment.textContent = ""; // чтобы снова показалась подсказка
      save();
   });

   // Вставляем только текст, без чужого оформления; Enter — закончить
   els.comment.addEventListener("paste", (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData("text").replace(/\s+/g, " ");
      document.execCommand("insertText", false, text);
   });
   els.comment.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
         e.preventDefault();
         els.comment.blur();
      }
   });

   // ================= Лоты =================

   // Любое изменение лотов идёт через commit: запоминаем шаг для «Назад» и перерисовываем
   function commit(lots) {
      state.history = state.history.slice(0, state.historyIndex + 1);
      state.history.push(lots);
      if (state.history.length > HISTORY_LIMIT) state.history.shift();
      state.historyIndex = state.history.length - 1;
      state.lots = lots;
      save();
      renderLots();
   }

   function updateLot(id, changes) {
      commit(state.lots.map((lot) => (lot.id === id ? { ...lot, ...changes } : lot)));
   }

   function addLot(name, sum) {
      const key = simplify(name);
      const existing = state.lots.find((lot) => simplify(lot.name) === key);
      if (existing) return updateLot(existing.id, { sum: round(existing.sum + sum) });
      commit(state.lots.concat({ id: state.nextId++, name: name.trim(), sum }));
   }

   function moveHistory(step) {
      const index = state.historyIndex + step;
      if (index < 0 || index >= state.history.length) return;
      state.historyIndex = index;
      state.lots = state.history[index];
      save();
      renderLots();
   }

   function sortedLots() {
      return state.lots.slice().sort((a, b) => b.sum - a.sum || a.id - b.id);
   }

   function renderLots() {
      const places = ["lot--first", "lot--second", "lot--third"];
      const lots = sortedLots();

      els.list.innerHTML = lots
         .map(
            (lot, i) =>
               '<li class="lot ' + (places[i] || "") + '" data-id="' + lot.id + '">' +
               '<span class="lot__place">' + (i + 1) + "</span>" +
               '<textarea class="lot__name" rows="1" aria-label="Название лота" data-rename>' + escapeHtml(lot.name) + "</textarea>" +
               '<label class="lot__sum"><input value="' + formatSum(lot.sum) + '" inputmode="decimal" aria-label="Сумма лота" data-sum /><span>₽</span></label>' +
               '<form class="lot__add" data-add-sum>' +
               '<input class="field field--small" name="amount" inputmode="decimal" placeholder="+ ₽" aria-label="Добавить сумму" autocomplete="off" />' +
               '<button class="auction-btn auction-btn--square" title="Добавить сумму">+</button>' +
               "</form>" +
               '<button class="lot__remove" type="button" title="Удалить лот" data-remove>✕</button>' +
               "</li>"
         )
         .join("");

      els.empty.hidden = lots.length > 0;
      els.undo.disabled = state.historyIndex === 0;
      els.redo.disabled = state.historyIndex === state.history.length - 1;
   }

   els.form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = els.form.elements.name.value;
      const amount = els.form.elements.amount.value;
      const sum = amount.trim() ? parseSum(amount) : 0;
      if (!name.trim() || sum === null) return;
      addLot(name, sum);
      els.form.reset();
      els.form.elements.name.focus();
   });

   if (els.alreadyWatched) {
      const nameInput = els.form.elements.name;
      nameInput.addEventListener("input", () => {
         const query = nameInput.value.trim().toLowerCase();
         const match = (window.CATALOG || []).find((title) =>
            query && title.title && title.title.toLowerCase().includes(query)
         );
         els.alreadyWatched.hidden = !match;
         els.alreadyWatched.dataset.catalogTitle = match ? match.title : "";
      });
      els.alreadyWatched.addEventListener("click", () => {
         const title = (window.CATALOG || []).find((item) => item.title === els.alreadyWatched.dataset.catalogTitle);
         if (!title || !window.Reactions) return;
         const normalized = {
            ...title,
            id: "auction-" + title.title,
            key: window.TitleParser ? window.TitleParser.key(title.title) : title.title,
            type: title.type || "film",
            seasons: title.seasons || (title.episodes ? [{ name: "", episodes: title.episodes }] : []),
            watch: [],
         };
         window.Reactions.openInline(normalized, els.alreadyWatched);
      });
   }

   // «+ ₽» у лота — прибавить к сумме
   els.list.addEventListener("submit", (e) => {
      e.preventDefault();
      const sum = parseSum(e.target.elements.amount.value);
      const id = lotId(e.target);
      const lot = state.lots.find((l) => l.id === id);
      if (sum && lot) updateLot(id, { sum: round(lot.sum + sum) });
   });

   els.list.addEventListener("change", (e) => {
      const id = lotId(e.target);
      // Поменяли название
      if (e.target.matches("[data-rename]")) {
         const name = e.target.value.trim();
         if (name) updateLot(id, { name });
         else renderLots();
      }
      // Поменяли саму сумму руками
      if (e.target.matches("[data-sum]")) {
         const value = e.target.value.trim();
         const sum = value === "" || value === "0" ? 0 : parseSum(value);
         if (sum === null) renderLots();
         else updateLot(id, { sum });
      }
   });

   els.list.addEventListener("focusin", (e) => {
      if (e.target.matches("[data-sum]")) e.target.select();
   });

   els.list.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches("[data-sum], [data-rename]")) e.target.blur();
   });

   els.list.addEventListener("click", (e) => {
      if (e.target.matches("[data-remove]")) {
         const id = lotId(e.target);
         commit(state.lots.filter((lot) => lot.id !== id));
      }
   });

   function lotId(el) {
      return Number(el.closest("[data-id]").dataset.id);
   }

   // ================= Таймер =================

   function msLeft() {
      if (!timer.endsAt) return timer.ms;
      return Math.max(0, timer.endsAt - Date.now());
   }

   function isRunning() {
      return Boolean(timer.endsAt);
   }

   function start() {
      if (msLeft() <= 0) return;
      timer.endsAt = Date.now() + timer.ms;
      save();
      renderTimer();
      requestAnimationFrame(frame);
   }

   function pause() {
      timer.ms = msLeft();
      timer.endsAt = null;
      save();
      renderTimer();
   }

   function addTime(seconds) {
      const delta = seconds * 1000;
      if (isRunning()) timer.endsAt = Math.max(Date.now(), timer.endsAt + delta);
      else timer.ms = Math.max(0, timer.ms + delta);
      save();
      renderTimer();
   }

   function setTime(seconds) {
      if (isRunning()) timer.endsAt = Date.now() + seconds * 1000;
      else timer.ms = seconds * 1000;
      save();
      renderTimer();
   }

   function reset() {
      timer.endsAt = null;
      timer.ms = START_MS;
      save();
      renderTimer();
   }

   // 352271 → "05:52.271", больше часа → "1:05:52.271"
   function formatTimer(ms) {
      const h = Math.floor(ms / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      const s = Math.floor((ms % 60000) / 1000);
      const rest = Math.floor(ms % 1000);
      return (
         (h ? h + ":" : "") + pad(m, 2) + ":" + pad(s, 2) + "." + pad(rest, 3)
      );
   }

   function renderTimer() {
      const left = msLeft();
      els.time.textContent = formatTimer(left);
      els.time.classList.toggle("is-ending", isRunning() && left <= 60000);
      els.time.classList.toggle("is-long", left >= 3600000);
      els.playIcon.setAttribute("d", isRunning() ? ICON_PAUSE : ICON_PLAY);
   }

   function checkEnd() {
      if (isRunning() && msLeft() === 0) {
         timer.endsAt = null;
         timer.ms = 0;
         save();
         renderTimer();
         showWinner();
      }
   }

   // Плавные миллисекунды, пока таймер идёт
   function frame() {
      if (!isRunning()) return;
      checkEnd();
      renderTimer();
      if (isRunning()) requestAnimationFrame(frame);
   }

   // Запасная проверка: если вкладка в фоне, кадры не рисуются, а конец ловить надо
   setInterval(checkEnd, 250);

   // ================= Победитель =================

   function showWinner() {
      const top = sortedLots()[0];
      if (!top) return;
      els.winnerName.textContent = top.name;
      els.winnerSum.textContent = formatSum(top.sum) + " ₽";
      els.winner.hidden = false;
   }

   // ================= Кнопки =================

   root.addEventListener("click", (e) => {
      const button = e.target.closest("button");
      if (!button) return;

      if (button.dataset.addTime) addTime(Number(button.dataset.addTime));
      if (button.dataset.setTime) setTime(Number(button.dataset.setTime));

      switch (button.dataset.action) {
         case "toggle":
            isRunning() ? pause() : start();
            break;
         case "reset":
            reset();
            break;
         case "undo":
            moveHistory(-1);
            break;
         case "redo":
            moveHistory(1);
            break;
         case "clear":
            if (state.lots.length) commit([]); // можно вернуть кнопкой «Назад»
            break;
         case "zones":
            root.classList.toggle("show-zones");
            button.classList.toggle("is-active", root.classList.contains("show-zones"));
            break;
         case "close-winner":
            els.winner.hidden = true;
            break;
      }
   });

   // ================= Помощники =================

   // "1 500,50" → 1500.5; мусор → null
   function parseSum(text) {
      const number = parseFloat(String(text).replace(/\s/g, "").replace(",", "."));
      return number > 0 ? round(number) : null;
   }

   function round(n) {
      return Math.round(n * 100) / 100;
   }

   function formatSum(n) {
      return n.toLocaleString("ru-RU");
   }

   function pad(n, size) {
      return String(n).padStart(size, "0");
   }

   function simplify(text) {
      return String(text).toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
   }

   function escapeHtml(text) {
      return String(text)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;");
   }

   renderLots();
   renderTimer();
   if (isRunning()) requestAnimationFrame(frame);
})();
