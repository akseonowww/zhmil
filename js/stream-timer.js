/*
 * Таймер на главной: сколько осталось до стрима.
 * Время стрима (по Москве) — в data/config.js → stream.
 */
(function () {
   const root = document.getElementById("streamTimer");
   if (!root) return;

   const config = (window.SITE_CONFIG && window.SITE_CONFIG.stream) || {};
   const hour = config.hour ?? 18;
   const minute = config.minute ?? 0;
   const liveMinutes = config.liveMinutes ?? 0;
   const liveUrl = config.liveUrl || "";

   const timeEl = root.querySelector("[data-time]");
   const noteEl = root.querySelector("[data-note]");

   const MSK_OFFSET = 3 * 60 * 60 * 1000; // Москва всегда UTC+3, без перевода часов
   const DAY = 24 * 60 * 60 * 1000;
   const startLabel = pad(hour) + ":" + pad(minute);

   let lastHtml = "";

   function pad(n) {
      return String(n).padStart(2, "0");
   }

   // Когда сегодня (по московскому календарю) начинается стрим
   function todayStart(now) {
      const msk = new Date(now + MSK_OFFSET);
      return (
         Date.UTC(msk.getUTCFullYear(), msk.getUTCMonth(), msk.getUTCDate(), hour, minute) -
         MSK_OFFSET
      );
   }

   // Каждая цифра в своей ячейке: у шрифта цифры разной ширины, иначе таймер дёргается
   function digits(text) {
      return text
         .split("")
         .map((ch) =>
            ch === ":"
               ? '<span class="stream-timer__colon">:</span>'
               : '<span class="stream-timer__digit">' + ch + "</span>"
         )
         .join("");
   }

   function render() {
      const now = Date.now();
      let start = todayStart(now);
      let html;
      let note;

      if (now >= start && now < start + liveMinutes * 60 * 1000) {
         html = liveUrl
            ? '<a href="' + liveUrl + '" target="_blank" rel="noopener">Стрим идёт</a>'
            : "Стрим идёт";
         note = "начало в " + startLabel + " по МСК";
      } else {
         if (now >= start) start += DAY;
         const left = Math.floor((start - now) / 1000);
         const h = Math.floor(left / 3600);
         const m = Math.floor((left % 3600) / 60);
         const s = left % 60;
         html = digits(pad(h) + ":" + pad(m) + ":" + pad(s));
         note = "до стрима · " + startLabel + " по МСК";
      }

      if (html !== lastHtml) {
         timeEl.innerHTML = html;
         lastHtml = html;
      }
      noteEl.textContent = note;
   }

   render();
   setInterval(render, 1000);
})();
