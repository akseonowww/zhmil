(function () {
   const root = document.getElementById("streamCalendar");
   if (!root) return;

   const dates = root.querySelector("[data-date-list]");
   const selected = root.querySelector("[data-selected-day]");
   const selectedDate = root.querySelector("[data-selected-date]");
   const selectedEntries = root.querySelector("[data-selected-entries]");
   const archive = root.querySelector("[data-archive]");
   const toggle = root.querySelector("[data-archive-toggle]");
   const status = root.querySelector("[data-calendar-status]");
   const schedule = root.querySelector("[data-schedule]");
   const monthNames = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
   const monthTitles = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
   const shortMonths = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
   let archiveGroups = new Map();
   let archiveMonths = new Map();
   let undatedStreams = [];
   let archiveReady = false;

   toggle.addEventListener("click", () => {
      const isOpen = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!isOpen));
      toggle.textContent = isOpen ? "Карта архива" : "Свернуть карту";
      archive.hidden = isOpen;
      if (!isOpen && archiveReady && archive.dataset.loaded !== "true") renderArchive();
   });

   dates.addEventListener("click", (event) => {
      const button = event.target.closest("[data-date]");
      if (!button) return;
      renderDay(button.dataset.date);
   });

   loadStreams()
      .then(render)
      .catch(() => {
         status.hidden = false;
         status.textContent = "Не удалось загрузить архив стримов.";
      });

   function loadStreams() {
      if (Array.isArray(window.STREAMS)) return Promise.resolve(window.STREAMS);
      if (window.__zhmilStreamsPromise) return window.__zhmilStreamsPromise;

      window.__zhmilStreamsPromise = new Promise((resolve, reject) => {
         const existing = document.querySelector("script[data-streams-data]");
         const script = existing || document.createElement("script");
         script.addEventListener("load", () => {
            if (Array.isArray(window.STREAMS)) resolve(window.STREAMS);
            else reject(new Error("Stream archive did not initialize"));
         }, { once: true });
         script.addEventListener("error", () => reject(new Error("Stream archive request failed")), { once: true });
         if (!existing) {
            script.src = "/lite/data/streams.js";
            script.dataset.streamsData = "true";
            document.head.appendChild(script);
         }
      });

      return window.__zhmilStreamsPromise;
   }

   function render(rawStreams) {
      const groups = new Map();
      const undated = [];
      rawStreams.forEach((stream) => {
         const date = normalizeDate(stream);
         if (!date) {
            undated.push(stream);
            return;
         }
         if (!groups.has(date)) groups.set(date, []);
         groups.get(date).push(stream);
      });

      const sortedDates = Array.from(groups.keys()).sort((a, b) => b.localeCompare(a));
      const recentDates = sortedDates.slice(0, 18);
      dates.innerHTML = recentDates.length
         ? recentDates.map((date) => dateButton(date, groups.get(date))).join("")
         : '<p class="stream-calendar__empty">В архиве пока нет записей с датой.</p>';

      const months = new Map();
      sortedDates.forEach((date) => {
         const key = date.slice(0, 7);
         if (!months.has(key)) months.set(key, []);
         months.get(key).push(date);
      });
      archive.dataset.loaded = "false";
      archiveGroups = groups;
      archiveMonths = months;
      undatedStreams = undated;
      archiveReady = true;
      if (toggle.getAttribute("aria-expanded") === "true") renderArchive();

      if (!rawStreams.length) {
         status.hidden = false;
         status.textContent = "В архиве пока нет записей.";
      }

      renderSchedule();
   }

   function renderArchive() {
      archive.innerHTML = Array.from(archiveMonths.entries()).map(([month, monthDates]) => {
         const count = monthDates.reduce((total, date) => total + archiveGroups.get(date).length, 0);
         return '<details class="stream-calendar__month">' +
            '<summary>' + escapeHtml(formatMonth(month)) + '<span>' + count + " " + plural(count, "запись", "записи", "записей") + "</span></summary>" +
            '<div class="stream-calendar__month-days">' +
            monthDates.map((date) => '<section class="stream-calendar__archive-day">' +
               '<h4>' + escapeHtml(formatDate(date)) + "</h4>" +
               '<div class="stream-calendar__entries">' + entryLinks(archiveGroups.get(date)) + "</div>" +
            "</section>").join("") +
            "</div></details>";
      }).join("") + (undatedStreams.length
         ? '<details class="stream-calendar__month stream-calendar__month--undated">' +
           "<summary>Без даты<span>" + undatedStreams.length + " " + plural(undatedStreams.length, "запись", "записи", "записей") + "</span></summary>" +
           '<div class="stream-calendar__entries">' + entryLinks(undatedStreams) + "</div></details>"
         : "");
      archive.dataset.loaded = "true";
   }

   function renderDay(date) {
      const items = archiveGroups.get(date) || [];
      selected.hidden = false;
      selectedDate.textContent = formatDate(date);
      selectedEntries.innerHTML = entryLinks(items);
      dates.querySelectorAll("[data-date]").forEach((button) => {
         button.setAttribute("aria-pressed", String(button.dataset.date === date));
      });
   }

   function dateButton(date, items) {
      const [, month, day] = date.split("-");
      return '<button class="stream-calendar__date" type="button" data-date="' + date + '">' +
         '<span class="stream-calendar__date-day">' + Number(day) + "</span>" +
         '<span class="stream-calendar__date-month">' + shortMonths[Number(month) - 1] + "</span>" +
         '<span class="stream-calendar__date-count">' + items.length + " " + plural(items.length, "запись", "записи", "записей") + "</span>" +
         "</button>";
   }

   function entryLinks(items) {
      return items.map((stream) =>
         '<a class="stream-calendar__entry" href="' + (window.LiteLinks ? window.LiteLinks.stream(stream.id) : "#streams/" + encodeURIComponent(stream.id)) + '">' +
         '<span>' + escapeHtml(stream.title || "Без названия") + "</span>" +
         (stream.duration ? '<small>' + escapeHtml(formatDuration(stream.duration)) + "</small>" : "") +
         "</a>"
      ).join("");
   }

   function normalizeDate(stream) {
      const date = typeof stream.date === "string" ? stream.date : "";
      if (isValidDate(date)) return date;
      const match = String(stream.title || "").match(/\b(\d{2})\.(\d{2})\.(\d{4})\b/);
      if (!match) return "";
      const [, day, month, year] = match;
      const parsed = year + "-" + month + "-" + day;
      return isValidDate(parsed) ? parsed : "";
   }

   function isValidDate(value) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split("-").map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
   }

   function formatDate(date) {
      const [year, month, day] = date.split("-").map(Number);
      return Number(day) + " " + monthNames[month - 1] + " " + year;
   }

   function formatMonth(month) {
      const [year, number] = month.split("-").map(Number);
      return monthTitles[number - 1] + " " + year;
   }

   function formatDuration(seconds) {
      const minutes = Math.floor(seconds / 60);
      const hours = Math.floor(minutes / 60);
      return hours ? hours + " ч " + (minutes % 60) + " мин" : minutes + " мин";
   }

   function plural(count, one, few, many) {
      const mod100 = count % 100;
      if (mod100 >= 11 && mod100 <= 19) return many;
      const mod10 = count % 10;
      return mod10 === 1 ? one : mod10 >= 2 && mod10 <= 4 ? few : many;
   }

   function renderSchedule() {
      const value = window.SITE_CONFIG && window.SITE_CONFIG.schedule;
      if (!value) return;
      const days = value.weekdays || [];
      const dayNames = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
      const weekdayText = [1, 2, 3, 4, 5].every((day) => days.includes(day)) && days.includes(0) && !days.includes(6)
         ? "пн–пт, вс"
         : days.map((day) => dayNames[day]).filter(Boolean).join(", ");
      const start = formatTime(value.startHour, value.startMinute);
      const end = formatTime(value.endHour, value.endMinute);
      schedule.textContent = [weekdayText, start + "–" + end, value.timezone === "Europe/Moscow" ? "МСК" : ""]
         .filter(Boolean)
         .join(" · ");
   }

   function formatTime(hour, minute) {
      return String(hour || 0).padStart(2, "0") + ":" + String(minute || 0).padStart(2, "0");
   }

   function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, (character) => ({
         "&": "&amp;",
         "<": "&lt;",
         ">": "&gt;",
         '"': "&quot;",
         "'": "&#39;",
      })[character]);
   }
})();
