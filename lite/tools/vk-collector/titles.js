/*
 * Жмилевский.РФ · названия записей — общий код для сборщика (страницы vkvideo.ru) и окна «База».
 *
 *   ZhmilTitles.normalize(title, date) — привести название к одному стилю:
 *       «Жмиль Подкаст (Тема), х/ф Название, сериал Название (1: 1-6), Видосы (…) (29.11.2025)»
 *       — части через запятую, типы строчными (х/ф, м/ф, д/ф, сериал, аниме, игра), серии «(сезон: серии)»,
 *       «Видео от зрителей» → «Видосы», кавычки «ёлочки», дата в конце (ДД.ММ.ГГГГ).
 *   ZhmilTitles.split(title)         — { parts: ["Жмиль Подкаст (Тема)", "х/ф …"], date: "29.11.2025" }
 *   ZhmilTitles.hasTopics(title)     — false для пустых названий вроде «Live: Карельский бальзам»
 *   ZhmilTitles.matchChapters(parts, chapters) — для каждого таймкода номер части названия (или -1)
 */
(function (root) {
   const DATE = /(^|[^\d.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.])/g;
   const TYPES = ["х/ф", "м/ф", "д/ф", "сериал", "аниме", "игра"];

   // Буквы, которые одинаково выглядят в латинице и кириллице
   const LAT_TO_CYR = { a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", y: "у", k: "к", A: "А", B: "В", E: "Е", K: "К", M: "М", H: "Н", O: "О", P: "Р", C: "С", T: "Т", X: "Х" };
   const CYR_TO_LAT = {};
   Object.keys(LAT_TO_CYR).forEach((lat) => (CYR_TO_LAT[LAT_TO_CYR[lat]] = lat));

   // ---------- Разбор ----------

   // Название → части и дата. Части делятся «,» (в старых названиях ещё и «;»); внутри скобок и кавычек — не делятся
   function split(title) {
      let text = String(title || "").replace(/\s+/g, " ").trim();
      let date = "";
      const found = lastDate(text);
      if (found) {
         date = found.date;
         text = (text.slice(0, found.start) + " " + text.slice(found.end)).trim();
      }
      text = text
         .replace(/\s*\(\d{1,2}\.\d{1,2}\.?\d{0,3}$/, "") // VK обрезал длинное название посреди даты: «(28.11.»
         .replace(/\(\s*(от\s*)?\)/g, " ")
         .replace(/\s+/g, " ")
         .replace(/[\s,;.]+$/, "")
         .trim();
      const parts = [];
      topLevel(text, ";").forEach((chunk) => topLevel(chunk, ",").forEach((part) => parts.push(part)));
      return { parts: parts.map((part) => part.trim().replace(/^[,;.\s]+|[,;\s]+$/g, "")).filter(Boolean), date };
   }

   // Последняя дата в названии вместе со скобками или «от» вокруг неё
   function lastDate(text) {
      let match = null;
      DATE.lastIndex = 0;
      for (let m; (m = DATE.exec(text)); ) {
         const day = Number(m[2]);
         const month = Number(m[3]);
         if (day >= 1 && day <= 31 && month >= 1 && month <= 12) match = m;
      }
      if (!match) return null;
      let start = match.index + match[1].length;
      let end = start + match[0].length - match[1].length;
      const year = match[4].length === 2 ? "20" + match[4] : match[4];
      // «(…)», «от …», «.(…)» вокруг даты убираем вместе с ней
      const before = text.slice(0, start);
      const after = text.slice(end);
      const open = before.match(/\.?\s*\(\s*(от\s*)?$/i);
      const close = after.match(/^\s*\)/);
      if (open && close) {
         start -= open[0].length;
         end += close[0].length;
      } else if (open && /^\s*[,;]\s*/.test(after)) {
         end += after.match(/^\s*[,;]\s*/)[0].length; // «(19.02.23, 1 часть)» → «(1 часть)»
      } else if (close && /[,;]\s*$/.test(before)) {
         start -= before.match(/\s*[,;]\s*$/)[0].length; // «(1 часть, 19.02.23)» → «(1 часть)»
      } else {
         const from = before.match(/\s(от|за)\s*$/i);
         if (from) start -= from[0].length;
      }
      return { start, end, date: pad(match[2]) + "." + pad(match[3]) + "." + year };
   }

   // Делит строку по sep, кроме скобок, кавычек и чисел вроде «1,2,3/6»
   function topLevel(text, sep) {
      const out = [];
      let depth = 0;
      let quote = 0;
      let current = "";
      for (let i = 0; i < text.length; i++) {
         const ch = text[i];
         if (ch === "(" || ch === "[") depth++;
         else if ((ch === ")" || ch === "]") && depth) depth--;
         else if (ch === "«") quote++;
         else if (ch === "»" && quote) quote--;
         else if (ch === '"') quote = quote ? 0 : 1;
         const inNumber = sep === "," && /\d/.test(text[i - 1] || "") && /\d/.test(text[i + 1] || "");
         if (ch === sep && !depth && !quote && !inNumber) {
            out.push(current);
            current = "";
         } else current += ch;
      }
      out.push(current);
      return out;
   }

   // ---------- Один стиль ----------

   function normalize(title, fallbackDate) {
      const raw = String(title || "").replace(/\s+/g, " ").trim();
      if (!hasTopics(raw)) return raw; // «Live: …» — переименовывать нечего, такие подсвечиваются
      const { parts, date } = split(episodes(fixLetters(fixQuotes(raw))));
      const day = date || isoToRu(fallbackDate);
      const out = [];
      parts.forEach((part) => {
         const clean = normalizePart(part);
         if (clean) out.push(clean);
      });
      // Первая буква названия — заглавная (если это не «х/ф», «сериал» и т. п.)
      let text = out.join(", ");
      if (!TYPES.some((type) => text.startsWith(type + " "))) text = text.replace(/^([а-яё])/, (c) => c.toUpperCase());
      return text + (day ? " (" + day + ")" : "");
   }

   function normalizePart(part) {
      let p = part
         .replace(/\s+/g, " ")
         .replace(/\(\s*стрим Жмилевского\s*\)/i, "")
         .replace(/\s*\(\s*/g, " (")
         .replace(/\s*\)/g, ")")
         .replace(/\(\s+/g, "(")
         .replace(/\s+,/g, ",")
         .replace(/,(?=[^\s\d])/g, ", ")
         .replace(/^[\s,;.]+|[\s,;.]+$/g, "")
         .trim();
      if (!p) return "";

      p = p.replace(/(\S)\((\d)/g, "$1 ($2").replace(/\((\d+)\s*:\s*(\d)/g, "($1: $2"); // «(7:2-5)» → «(7: 2-5)»

      // Тип в конце: «Сайлент Хилл (фильм)» → «х/ф Сайлент Хилл»
      const suffix = p.match(/^(.+?)\s*\((фильм|мультфильм|мульт|сериал|аниме|игра)\)(\s*\([^()]*\))?$/i);
      if (suffix) p = typeWord(suffix[2]) + " " + suffix[1] + (suffix[3] ? " " + suffix[3].trim() : "");

      // Тип в начале — строчными и коротко
      p = p
         .replace(/^(?:х\s*\/\s*ф|х\.ф\.?|худ\.?\s*фильм|фильм)\s+/i, "х/ф ")
         .replace(/^(?:м\s*\/\s*ф|мультфильм|мульт)\s+/i, "м/ф ")
         .replace(/^(?:д\s*\/\s*ф|документальный фильм|док\.?\s*фильм)\s+/i, "д/ф ")
         .replace(/^(?:т\s*\/\s*с|сериал)\s+/i, "сериал ")
         .replace(/^аниме\s+/i, "аниме ")
         .replace(/^(?:(?:играем|поиграем|играю)\s+в|игра\s*:|игра(?=\s))\s*(?=\S)/i, "игра ");

      // Видео от зрителей → Видосы (и то, что после двоеточия, — в скобки)
      const videos = p.match(/^(?:видосы|видео)(?:\s+(?:от|по)\s+(?:заказам\s+|предложениям\s+)?(?:зрителей|зрилов|подписчиков))?(?:\s+от\s+(?:зрителей|зрилов))?\s*(?::\s*(.+)|\((.*)\)|)$/i);
      if (videos && /^(видосы|видео\s+(от|по))/i.test(p)) {
         const inner = (videos[1] || videos[2] || "").trim();
         p = "Видосы" + (inner ? " (" + inner + ")" : "");
      }

      p = p.replace(/\bЖмуз[\s-]?ТВ\b/gi, "ЖмузТВ").replace(/Жмуз[\s-]ТВ/g, "ЖмузТВ");

      // Запятая в названии фильма/сериала — кавычки, иначе часть развалится
      const typed = p.match(/^(х\/ф|м\/ф|д\/ф|сериал|аниме|игра) (.+?)( \([^()]*\))?$/);
      if (typed && typed[2].includes(",") && !/^«.*»$/.test(typed[2])) p = typed[1] + " «" + typed[2] + "»" + (typed[3] || "");

      return p;
   }

   // Серии — по всему названию, до деления на части:
   // «/ 1 сезон 1-12 серии», «(3 сезон 1-4 серии)», «, 5-8 серии», «(Episode 1-70)» → «(1: 1-12)», «(3: 1-4)», «(5-8)», «(1-70)»
   function episodes(text) {
      const range = (e) => e.replace(/\s*[-–—]\s*/, "-");
      return text
         .replace(/[,\s]*\/?\s*\(?\s*(\d+)\s*сезон\s+(\d+)\s*серия\s*[-–—]\s*(\d+)\s*сезон\s+(\d+)\s*серия\s*\)?/gi, (m, s1, e1, s2, e2) =>
            s1 === s2 ? " (" + s1 + ": " + e1 + "-" + e2 + ")" : " (" + s1 + ": " + e1 + " – " + s2 + ": " + e2 + ")"
         )
         .replace(/\s*\/\s*\d+\s*сери[йия]\s*(?=\(\d+:)/gi, " ")
         .replace(/[,\s]*\/?\s*\(?\s*(\d+)\s*сезон[,\s]+(\d+(?:\s*[-–—]\s*\d+)?)\s*сери[йия]\s*\)?/gi, (m, s, e) => " (" + s + ": " + range(e) + ")")
         .replace(/[,\s]*\/?\s*\(?\s*(?:сери[ийя]|episodes?|эпизоды?)\s+(\d+(?:\s*[-–—]\s*\d+)?)\s*\)?/gi, (m, e) => " (" + range(e) + ")")
         .replace(/[,\s]*\/?\s*\(?\s*(\d+\s*[-–—]\s*\d+)\s*сери[йия]\s*\)?/gi, (m, e) => " (" + range(e) + ")")
         .replace(/\s*\/\s*(\d+)\s*(сери[йия])/gi, " ($1 $2)");
   }

   function typeWord(word) {
      const w = word.toLowerCase();
      return w === "фильм" ? "х/ф" : w === "мультфильм" || w === "мульт" ? "м/ф" : w;
   }

   // "…" и “…” → «…»
   function fixQuotes(text) {
      let open = true;
      return text.replace(/[“”]/g, '"').replace(/"/g, () => {
         const q = open ? "«" : "»";
         open = !open;
         return q;
      });
   }

   // «Зeлeнaя» с латинскими e/a → кириллица; «СоD» с кириллическими С/о → латиница
   function fixLetters(text) {
      return text.replace(/[A-Za-zА-Яа-яЁё]+/g, (word) => {
         const cyr = /[А-Яа-яЁё]/.test(word);
         const lat = /[A-Za-z]/.test(word);
         if (!cyr || !lat) return word;
         const latLetters = word.match(/[A-Za-z]/g);
         if (latLetters.every((ch) => LAT_TO_CYR[ch])) return word.replace(/[A-Za-z]/g, (ch) => LAT_TO_CYR[ch]);
         const cyrLetters = word.match(/[А-Яа-яЁё]/g);
         if (cyrLetters.every((ch) => CYR_TO_LAT[ch])) return word.replace(/[А-Яа-яЁё]/g, (ch) => CYR_TO_LAT[ch]);
         return word;
      });
   }

   // ---------- Проверки ----------

   // Название без тем: пустое или стандартное «Live: Канал» от VK
   function hasTopics(title) {
      const text = String(title || "").trim();
      if (!text || /^live\s*:/i.test(text)) return false;
      return split(text).parts.length > 0;
   }

   // ---------- Таймкоды ↔ части названия ----------

   const STOP = new Set("жмиль жмиля жмилем смотрит смотрим смотреть общается общаемся общение глянем обсуждаем обсудим про от для это как или его она они что".split(" "));

   function words(text) {
      const raw = String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/(^|\s)(х\/ф|м\/ф|д\/ф|т\/с)(?=\s)/g, " ")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .split(" ")
         .filter(Boolean);
      const out = raw.filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOP.has(w) && !TYPES.includes(w) && w !== "фильм");
      // «Жмуз ТВ» и «ЖмузТВ» — одно и то же: склеиваем короткое слово со следующим
      raw.forEach((w, i) => w.length < 5 && raw[i + 1] && !STOP.has(w) && out.push(w + raw[i + 1]));
      return out.map((w) => w.slice(0, 5)); // грубая «основа слова»: Журавлева / Журавлеву
   }

   function similarity(a, b) {
      if (!a.length || !b.length) return 0;
      const setB = new Set(b);
      const common = new Set(a.filter((w) => setB.has(w))).size;
      return common / Math.min(new Set(a).size, setB.size);
   }

   // Для каждого таймкода — номер части названия, на которую он похож (≥ половины слов), иначе -1
   function matchChapters(parts, chapters) {
      const keys = parts.map(words);
      return (chapters || []).map((chapter) => {
         const key = words(chapter[2]);
         let best = -1;
         let bestScore = 0.5 - 1e-9;
         keys.forEach((partKey, i) => {
            const score = similarity(key, partKey);
            if (score > bestScore) {
               best = i;
               bestScore = score;
            }
         });
         return best;
      });
   }

   function pad(n) {
      return String(n).padStart(2, "0");
   }

   function isoToRu(iso) {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? m[3] + "." + m[2] + "." + m[1] : "";
   }

   const api = { normalize, split, hasTopics, matchChapters, isoToRu };
   root.ZhmilTitles = api;
   if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
