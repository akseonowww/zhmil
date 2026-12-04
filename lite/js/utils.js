/*
 * Общие помощники для страниц «Стримы» (js/streams.js, js/catalog.js, js/content.js).
 */
window.Zhmil = (function () {
   const MEDIA_STATUS_KEY = "zhmil.media-status";
   const MEDIA_STATUSES = [
      { id: "liked", label: "❤️Понравилось" },
      { id: "watchlist", label: "📍Буду смотреть" },
      { id: "finished", label: "✅Досмотрел" },
      { id: "dropped", label: "❌Бросил" },
      { id: "disliked", label: "💔Не понравилось" },
   ];

   // Для сравнения и поиска: "Жмиль Подкаст (х/ф Ёлки)" → "жмиль подкаст х ф елки"
   function simplify(text) {
      return String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .trim();
   }

   function escapeHtml(text) {
      return String(text)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;");
   }

   // 5025 → "1:23:45"
   function formatTime(seconds) {
      seconds = Math.max(0, Math.floor(seconds || 0));
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
   }

   // "1:23:45" → 5025
   function toSeconds(time) {
      if (!time) return 0;
      const parts = String(time).trim().split(":").map(Number);
      if (parts.some(isNaN)) return 0;
      return parts.reduce((total, part) => total * 60 + part, 0);
   }

   function parseTimestampLines(description) {
      return String(description || "")
         .split(/\r?\n/)
         .map((text) => {
            const match = text.match(/^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\s*(?:[-–—|]\s*)?(.+))?\s*$/);
            return match
               ? { seconds: toSeconds(match[1]), label: (match[2] || "").trim() }
               : { text: text.trim() };
         })
         .filter((line) => line.seconds !== undefined || line.text);
   }

   // "2026-11-19" → "19 ноября 2026"
   function formatDate(date) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(date || "")) return date || "";
      const d = new Date(date.slice(0, 10) + "T12:00:00");
      return d
         .toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
         .replace(" г.", "");
   }

   function plural(n, one, few, many) {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return one;
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
      return many;
   }

   function readStore(key) {
      try {
         return JSON.parse(localStorage.getItem(key)) || {};
      } catch (e) {
         return {};
      }
   }

   function writeStore(key, value) {
      try {
         localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
         // нет доступа к хранилищу — просто не запомним
      }
   }

   function getMediaStatuses() {
      return readStore(MEDIA_STATUS_KEY);
   }

   function getMediaStatus(key) {
      const status = getMediaStatuses()[key];
      return MEDIA_STATUSES.some((item) => item.id === status) ? status : "";
   }

   function setMediaStatus(key, status) {
      const statuses = getMediaStatuses();
      if (status && !MEDIA_STATUSES.some((item) => item.id === status)) {
         throw new TypeError("Неизвестный статус контента: " + status);
      }
      if (status) statuses[key] = status;
      else delete statuses[key];
      writeStore(MEDIA_STATUS_KEY, statuses);
      window.dispatchEvent(new CustomEvent("zhmil:media-status-change", { detail: { key, status: status || "" } }));
   }

   /*
    * Куда вставить блок фильма/записи после нажатия на обложку:
    *   в сетке — сразу под строкой, где стоит обложка (а не под всей сеткой);
    *   в ряду-карусели — под этим рядом.
    * Возвращает false, если обложка не в каталоге (тогда блок вставляет вызывающий код).
    */
   function placeInline(anchor, panel) {
      const grid = anchor && anchor.closest(".catalog__grid, .streams__grid");
      if (grid) {
         // Открытый блок фильма в этой сетке закрываем (записи закрывает сам плеер — js/streams.js)
         if (panel.classList.contains("title-inline")) {
            grid.querySelectorAll(":scope > .title-inline").forEach((old) => old !== panel && old.remove());
         }
         let card = anchor;
         while (card.parentElement && card.parentElement !== grid) card = card.parentElement;
         // Последняя карточка в той же строке сетки
         let last = card;
         for (let next = card.nextElementSibling; next && next.offsetTop === card.offsetTop; next = next.nextElementSibling) last = next;
         last.insertAdjacentElement("afterend", panel);
         return true;
      }
      const section = anchor && anchor.closest(".catalog-section");
      if (section) {
         const existing = section.nextElementSibling;
         if (existing && existing !== panel && existing.classList.contains("title-inline") && panel.classList.contains("title-inline")) existing.remove();
         section.insertAdjacentElement("afterend", panel);
         return true;
      }
      return false;
   }

   return {
      placeInline,
      simplify, escapeHtml, formatTime, toSeconds, parseTimestampLines, formatDate, plural, readStore, writeStore,
      MEDIA_STATUSES, getMediaStatuses, getMediaStatus, setMediaStatus,
   };
})();
