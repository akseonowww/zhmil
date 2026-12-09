/*
 * Каталог из Google Таблицы. Таблицу скачивает npm run sheet (lite/tools/sheet.mjs) в lite/data/sheet.js.
 *
 * Строка таблицы — кусок реакции: какая запись, что смотрели, с какого и по какое время.
 * Если у записи есть хоть одна строка с названием — каталог берёт строки таблицы, а не разбор названия записи
 * (js/titles.js). Записей, которых в таблице нет, это не касается — они разбираются как раньше.
 *
 *   Кто            — стример (пусто — Жмиль)
 *   Запись         — номер видео VK (456247361), ссылка на VK или YouTube
 *   Дата           — дата записи (нужна для записей, которых нет в списке)
 *   Что смотрели   — название на сайте
 *   КП / ссылка    — номер на Кинопоиске (поправит не тот фильм), ссылка на IMDb / Кинориум (если на Кинопоиске нет)
 *                    или ссылка на оригинал ролика
 *   Вручную        — для тайтлов не с Кинопоиска: «2019 · драма, комедия · 7.8 · ссылка на постер» — год, жанры,
 *                    рейтинг (IMDb / Кинориума) и постер в любом порядке; хватит одной строки тайтла
 *   Тип            — кино, сериал, аниме, мульт, мультсериал, игра, видео
 *   Серии          — «4: 1-3» (сезон: серии) или «1-3»
 *   С, По          — начало и конец куска в записи: 1:23:45 или 23:45
 *   Ещё источники  — ссылки через пробел или с новой строки: нарезки, перезаливы, реакции на YouTube.
 *                    Перед ссылкой можно написать ник: «Маркин https://youtu.be/…» — на сайте будет значок YouTube и «Маркин».
 *                    И метку: «чистая Маркин https://…» — чистая (без донатов и не по теме), полная, нарезка, перезалив
 *   Ж              — оценка Жмиля
 *   Предупреждения — для заставки перед просмотром: «мат, курение, эротика, иноагент» (через запятую)
 *   Скрыть         — галочка: кусок не показывать
 *   Заметка        — для себя, на сайт не идёт
 *
 * Здесь — то, что нужно и сайту, и скриптам: чтение времени, серий и ссылок, перевод типов.
 */
window.SheetCatalog = (function () {
   const sheet = window.SHEET || { rows: [] };
   const rows = Array.isArray(sheet.rows) ? sheet.rows : [];

   // Тип в таблице (по-русски) ↔ тип на сайте
   const TYPES = {
      кино: "film",
      фильм: "film",
      "х/ф": "film",
      сериал: "series",
      шоу: "series",
      дорама: "series",
      аниме: "anime",
      мульт: "cartoon",
      мультфильм: "cartoon",
      мультсериал: "animated",
      игра: "game",
      видео: "video",
      ролик: "video",
      стрим: "video",
   };
   const TYPE_NAMES = { film: "кино", series: "сериал", anime: "аниме", cartoon: "мульт", animated: "мультсериал", game: "игра", video: "видео" };

   function simplify(text) {
      return String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .trim();
   }

   // "1:23:45" → 5025, "23:45" → 1425 (минуты:секунды), "750" → 750, "1ч 2м 3с" / "1h2m3s" → 3723
   function parseTime(text) {
      const value = String(text == null ? "" : text).trim().toLowerCase();
      if (!value) return null;
      if (/^\d+(:\d{1,2}){1,2}$/.test(value)) return value.split(":").reduce((total, part) => total * 60 + Number(part), 0);
      if (/^\d+$/.test(value)) return Number(value);
      const units = value.match(/^(?:(\d+)\s*[чh])?\s*(?:(\d+)\s*[мm])?\s*(?:(\d+)\s*[сs])?$/);
      if (units && (units[1] || units[2] || units[3])) return Number(units[1] || 0) * 3600 + Number(units[2] || 0) * 60 + Number(units[3] || 0);
      return null;
   }

   // 5025 → "1:23:45", 1425 → "23:45"
   function formatTime(seconds) {
      if (seconds == null || seconds === "") return "";
      const s = Math.max(0, Math.round(Number(seconds)));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const pad = (n) => String(n).padStart(2, "0");
      return (h ? h + ":" + pad(m) : String(m)) + ":" + pad(s % 60);
   }

   // "4: 1-3, 7" → { season: 4, episodes: [1, 2, 3, 7] }; "1-3" → { season: null, episodes: [1, 2, 3] }
   function parseEpisodes(text) {
      const value = String(text == null ? "" : text).trim();
      if (!value) return { season: null, episodes: [] };
      const withSeason = value.match(/^(\d+)\s*[:сs]\s*(.*)$/i);
      const season = withSeason ? Number(withSeason[1]) : null;
      const list = [];
      String(withSeason ? withSeason[2] : value)
         .split(/[,;\s]+/)
         .forEach((part) => {
            const m = part.match(/^(\d+)(?:[-–—](\d+))?$/);
            if (!m) return;
            const from = Number(m[1]);
            const to = m[2] ? Number(m[2]) : from;
            if (to < from || to - from > 300) return;
            for (let n = from; n <= to; n++) list.push(n);
         });
      return { season, episodes: list };
   }

   // [1, 2, 3, 7] и сезон 4 → "4: 1-3, 7"
   function formatEpisodes(season, episodes) {
      const list = (episodes || []).slice().sort((a, b) => a - b);
      const parts = [];
      for (let i = 0; i < list.length; i++) {
         let j = i;
         while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++;
         parts.push(i === j ? String(list[i]) : list[i] + "-" + list[j]);
         i = j;
      }
      const eps = parts.join(", ");
      if (season) return season + ": " + (eps || "");
      return eps;
   }

   // Ссылка или номер → id записи, как в списках записей: "-170567511_456247361" (VK) или "yt:dQw4w9WgXcQ" (YouTube)
   function recordId(text, owner) {
      const value = String(text == null ? "" : text).trim();
      if (!value) return "";
      const vk = value.match(/video(-?\d+_\d+)/) || value.match(/^(-?\d+_\d+)$/);
      if (vk) return vk[1];
      const yt = value.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/) || value.match(/^yt:([\w-]{11})$/);
      if (yt) return "yt:" + yt[1];
      if (/^\d+$/.test(value) && owner) return owner + "_" + value;
      return "";
   }

   // Ссылки из ячейки: через пробел, запятую или с новой строки
   function links(text) {
      return String(text == null ? "" : text)
         .split(/[\s,;]+/)
         .map((s) => s.trim())
         .filter((s) => /^https?:\/\//i.test(s));
   }

   // «Маркин https://youtu.be/… https://rutube.ru/…» → [{ url, name: "Маркин" }, { url }]: слова перед ссылкой — её подпись
   // Метки источника: «чистая Маркин https://…» → { label: "чистая", name: "Маркин", url }
   const SOURCE_LABELS = ["чистая", "чистый", "полная", "полный", "нарезка", "перезалив", "монтаж", "оригинал"];
   function sources(text) {
      const result = [];
      let words = [];
      String(text == null ? "" : text)
         .split(/[\s,;]+/)
         .filter(Boolean)
         .forEach((part) => {
            if (/^https?:\/\//i.test(part)) {
               const item = { url: part };
               const label = words.filter((w) => SOURCE_LABELS.includes(w.toLowerCase().replace(/[()[\]:]/g, "")));
               const name = words.filter((w) => !label.includes(w));
               if (name.length) item.name = name.join(" ");
               if (label.length) item.label = label.map((w) => w.toLowerCase().replace(/[()[\]:]/g, "")).join(", ");
               result.push(item);
               words = [];
            } else if (!/^[|/—–-]+$/.test(part)) words.push(part);
         });
      return result;
   }

   // Площадка ссылки: значок (как в app/kit LinkIcon) и название
   function platform(url) {
      const host = String(url || "").replace(/^https?:\/\/(www\.|m\.)?/i, "").split("/")[0].toLowerCase();
      if (/youtu/.test(host)) return { icon: "yt", name: "YouTube" };
      if (/rutube/.test(host)) return { icon: "rt", name: "Rutube" };
      if (/twitch/.test(host)) return { icon: "tw", name: "Twitch" };
      if (/(^|\.)vk(video)?\.(com|ru)$/.test(host)) return { icon: "vk", name: "VK" };
      if (/^t\.me$|telegram/.test(host)) return { icon: "tg", name: "Telegram" };
      if (/boosty/.test(host)) return { icon: "bo", name: "Boosty" };
      return { icon: "", name: host };
   }

   // Ник из ссылки: youtube.com/@ник, twitch.tv/ник, vk.com/ник, t.me/ник, boosty.to/ник
   function nickOf(url) {
      const value = String(url || "");
      const m =
         value.match(/youtube\.com\/@([\w.-]+)/i) ||
         value.match(/twitch\.tv\/(?!videos\b)([\w]+)/i) ||
         value.match(/vk(?:video)?\.(?:com|ru)\/(?!video|clip|wall|\?)(@?[\w.]+)/i) ||
         value.match(/t\.me\/([\w]+)/i) ||
         value.match(/boosty\.to\/([\w-]+)/i);
      return m ? m[1].replace(/^@/, "") : "";
   }

   // «КП / ссылка»: номер или ссылка Кинопоиска → { kp }, IMDb → { imdb: "tt…" }, Кинориум → { kinorium }, другое → { url }
   function refOf(text) {
      const value = String(text == null ? "" : text).trim();
      if (!value) return {};
      const kp = value.match(/^\d+$/) || value.match(/kinopoisk\.ru\/(?:film|series)\/(\d+)/i);
      if (kp) return { kp: Number(kp[1] || kp[0]) };
      const imdb = value.match(/\b(tt\d{5,10})\b/i);
      if (imdb) return { imdb: imdb[1].toLowerCase() };
      const kinorium = value.match(/kinorium\.com\/(\d+)/i);
      if (kinorium) return { kinorium: Number(kinorium[1]) };
      if (/^https?:\/\//i.test(value)) return { url: value };
      return {};
   }

   // «Вручную»: «2019 · драма, комедия · 7.8 · https://…/poster.jpg» → { year, genres, rating, poster }
   function parseInfo(text) {
      let rest = String(text == null ? "" : text);
      const info = { year: null, genres: [], rating: null, poster: "" };
      rest = rest.replace(/https?:\/\/\S+/i, (url) => ((info.poster = url), " "));
      rest = rest.replace(/(^|[\s·,;|])((?:18|19|20)\d{2})(?=$|[\s·,;|])/, (_, pre, year) => ((info.year = Number(year)), pre + " "));
      rest = rest.replace(/(^|[\s·,;|])(\d{1,2}[.,]\d{1,2})(?=$|[\s·,;|])/, (_, pre, rating) => {
         const n = Number(rating.replace(",", "."));
         if (n > 0 && n <= 10) info.rating = n;
         return pre + " ";
      });
      // Жанры — через запятую или «·»; без них — каждое слово отдельно
      const parts = /[,·;|/]/.test(rest) ? rest.split(/[,·;|/]+/) : rest.split(/\s+/);
      info.genres = parts.map((g) => g.trim().toLowerCase()).filter((g) => g && !/^[-–—]+$/.test(g));
      return info;
   }

   // Картинка ролика YouTube — вместо постера у видео
   function youtubeImage(url) {
      const id = recordId(url);
      return id.startsWith("yt:") ? "https://i.ytimg.com/vi/" + id.slice(3) + "/hqdefault.jpg" : "";
   }

   // ---------- для сайта ----------

   // Строки по записям: "zhmil|-170567511_456247361" → [строки]
   const byStream = new Map();
   rows.forEach((row) => {
      if (!row || !row.s || !row.name) return;
      const id = (row.who || "zhmil") + "|" + row.s;
      if (!byStream.has(id)) byStream.set(id, []);
      byStream.get(id).push(row);
   });

   // Что смотрели на записи по таблице или null, если записи в таблице нет. keyOf — TitleParser.key
   function itemsFor(stream, who, keyOf) {
      const list = byStream.get((who || "zhmil") + "|" + stream.id);
      if (!list) return null;
      return list.filter((row) => !row.hide).map((row) => toItem(row, keyOf));
   }

   function toItem(row, keyOf) {
      const item = {
         type: row.type || "film",
         name: row.name,
         season: row.season || null,
         episodes: row.ep || [],
         year: row.year || null,
         key: keyOf ? keyOf(row.name) : simplify(row.name),
         sheet: true,
      };
      if (row.kp) item.kp = row.kp;
      if (row.url) item.url = row.url;
      if (row.t != null) item.start = row.t;
      if (row.e != null) item.end = row.e;
      if (row.src && row.src.length) item.sources = row.src.map((src) => (typeof src === "string" ? { url: src } : src));
      if (row.r != null) item.rating = row.r;
      if (row.warn) item.warn = row.warn; // «мат, курение» — для заставки перед просмотром
      if (row.row) item.row = row.row; // номер строки в таблице — для правок с сайта
      // Тайтл не с Кинопоиска: IMDb / Кинориум и то, что вписано вручную
      if (row.imdb) item.imdb = row.imdb;
      if (row.kin) item.kinorium = row.kin;
      if (row.y && !item.year) item.year = row.y;
      if (row.g && row.g.length) item.genres = row.g;
      if (row.xr != null) item.extRating = row.xr;
      if (row.img) item.poster = row.img;
      return item;
   }

   // Записи из таблицы, которых нет в списке стримера (YouTube, VK других каналов): { id, title, date, image }
   function extraStreams(who, knownIds) {
      const result = new Map();
      rows.forEach((row) => {
         if (!row || !row.s || (row.who || "zhmil") !== (who || "zhmil") || knownIds.has(row.s) || result.has(row.s)) return;
         const youtube = row.s.startsWith("yt:");
         result.set(row.s, {
            id: row.s,
            title: row.rec || row.name || "Запись",
            date: row.date || "",
            image: youtube ? "https://i.ytimg.com/vi/" + row.s.slice(3) + "/hqdefault.jpg" : "",
            fromSheet: true,
         });
      });
      return Array.from(result.values());
   }

   return {
      TYPES,
      TYPE_NAMES,
      simplify,
      parseTime,
      formatTime,
      parseEpisodes,
      formatEpisodes,
      recordId,
      links,
      sources,
      refOf,
      parseInfo,
      platform,
      nickOf,
      youtubeImage,
      itemsFor,
      extraStreams,
      rows,
      updated: sheet.updated || "",
   };
})();
