/*
 * Жмилевский.РФ · названия записей — общий код для сборщика (страницы vkvideo.ru) и окна «База».
 *
 *   ZhmilTitles.normalize(title, date) — привести название к одному стилю:
 *       «Жмиль Подкаст (Тема), х/ф «Дикие сердцем» (1990), сериал «Пацаны» (4: 4-8), Видосы (…) (29.11.2025)»
 *       — части через запятую (или feat.), типы строчными (х/ф, м/ф, д/ф, сериал, аниме, игра, шоу),
 *       название после типа — в «ёлочках», год и серии «(сезон: серии)» — в скобках после него,
 *       «Видео от зрителей» → «Видосы», кавычки «ёлочки», дата в конце (ДД.ММ.ГГГГ).
 *   ZhmilTitles.split(title)         — { parts: ["Жмиль Подкаст (Тема)", "х/ф …"], seps: ["", ", "], date: "29.11.2025" }
 *                                      части делят «,», «;» и «feat.» (feat. — тоже разделитель, как запятая)
 *   ZhmilTitles.hasTopics(title)     — false для пустых названий вроде «Live: Карельский бальзам»
 *   ZhmilTitles.matchChapters(parts, chapters, stop) — для каждого таймкода номер части названия (или -1);
 *       stop — слова, которые не считаются темой (имена стримера и их склонения из словаря канала)
 *   ZhmilTitles.kindOf(text, names)  — что это: «х/ф», «аук», «видосы», «м/ф», «сериал», «шоу», «игра», «аниме», «клип» или ""
 *   ZhmilTitles.fixKind(kind)        — старые подписи («кино», «мульт», «муз. клип») → новые («х/ф», «м/ф», «клип»)
 *   ZhmilTitles.partKey(part)        — ключ части для своей категории: «х/ф Еретик (2024)» и «фильм Еретик» → «еретик»
 *   ZhmilTitles.forms(names)         — имена стримера со склонениями: «Жмиль» → Жмиль, Жмиля, Жмилю, Жмилем, Жмиле
 */
(function (root) {
   const DATE = /(^|[^\d.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.])/g;
   const TYPES = ["х/ф", "м/ф", "д/ф", "сериал", "аниме", "игра", "шоу"];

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
      const seps = [];
      let pending = "";
      topLevel(text).forEach(({ text: chunk, sep }) => {
         const part = chunk.trim().replace(/^[,;.\s]+|[,;\s]+$/g, "");
         if (!part) {
            if (sep === " feat. ") pending = sep;
            return;
         }
         parts.push(part);
         seps.push(parts.length === 1 ? "" : pending || sep);
         pending = "";
      });
      return { parts, seps, date };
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

   // Делит строку по «;», «,» и «feat.» — кроме скобок, кавычек и чисел вроде «1,2,3/6».
   // → [{ text, sep }], sep — разделитель перед куском: ", " или " feat. "
   function topLevel(text) {
      const out = [];
      let depth = 0;
      let quote = 0;
      let current = "";
      let sep = "";
      for (let i = 0; i < text.length; i++) {
         const ch = text[i];
         if (ch === "(" || ch === "[") depth++;
         else if ((ch === ")" || ch === "]") && depth) depth--;
         else if (ch === "«") quote++;
         else if (ch === "»" && quote) quote--;
         else if (ch === '"') quote = quote ? 0 : 1;
         const top = !depth && !quote;
         const feat = top && /\s/.test(ch) && text.slice(i).match(/^\s+(?:feat|ft)\.?\s+/i);
         const inNumber = ch === "," && /\d/.test(text[i - 1] || "") && /\d/.test(text[i + 1] || "");
         if (feat && current.trim()) {
            out.push({ text: current, sep });
            current = "";
            sep = " feat. ";
            i += feat[0].length - 1;
         } else if ((ch === ";" || ch === ",") && top && !inNumber) {
            out.push({ text: current, sep });
            current = "";
            sep = ", ";
         } else current += ch;
      }
      out.push({ text: current, sep });
      return out;
   }

   // ---------- Один стиль ----------

   function normalize(title, fallbackDate) {
      const raw = String(title || "").replace(/\s+/g, " ").trim();
      if (!hasTopics(raw)) return raw; // «Live: …» — переименовывать нечего, такие подсвечиваются
      const { parts, seps, date } = split(episodes(fixLetters(fixQuotes(raw))));
      const day = date || isoToRu(fallbackDate);
      let text = "";
      parts.forEach((part, i) => {
         const clean = normalizePart(part);
         if (!clean) return;
         text += (text ? (seps[i] === " feat. " ? " feat. " : ", ") : "") + clean;
      });
      // Первая буква названия — заглавная (если это не «х/ф», «сериал» и т. п.)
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
      const suffix = p.match(/^(.+?)\s*\((фильм|мультфильм|мульт|сериал|аниме|игра|шоу)\)(\s*\([^()]*\))?$/i);
      if (suffix) p = typeWord(suffix[2]) + " " + suffix[1] + (suffix[3] ? " " + suffix[3].trim() : "");

      // Тип в начале — строчными и коротко
      p = p
         .replace(/^(?:х\s*\/\s*ф|х\.ф\.?|худ\.?\s*фильм|фильм)\s+/i, "х/ф ")
         .replace(/^(?:м\s*\/\s*ф|мультфильм|мульт)\s+/i, "м/ф ")
         .replace(/^(?:д\s*\/\s*ф|документальный фильм|док\.?\s*фильм)\s+/i, "д/ф ")
         .replace(/^(?:т\s*\/\s*с|сериал)\s+/i, "сериал ")
         .replace(/^аниме\s+/i, "аниме ")
         .replace(/^шоу\s+(?=\S)/i, "шоу ")
         .replace(/^(?:(?:играем|поиграем|играю)\s+в|игра\s*:|игра(?=\s))\s*(?=\S)/i, "игра ");

      // Видео от зрителей → Видосы (и то, что после двоеточия, — в скобки)
      const videos = p.match(/^(?:видосы|видео)(?:\s+(?:от|по)\s+(?:заказам\s+|предложениям\s+)?(?:зрителей|зрилов|подписчиков))?(?:\s+от\s+(?:зрителей|зрилов))?\s*(?::\s*(.+)|\((.*)\)|)$/i);
      if (videos && /^(видосы|видео\s+(от|по))/i.test(p)) {
         const inner = (videos[1] || videos[2] || "").trim();
         p = "Видосы" + (inner ? " (" + inner + ")" : "");
      }

      p = p.replace(/\bЖмуз[\s-]?ТВ\b/gi, "ЖмузТВ").replace(/Жмуз[\s-]ТВ/g, "ЖмузТВ");

      // Один стиль: тип, название в «ёлочках», потом скобки — год, серии: «х/ф «Дикие сердцем» (1990)»
      const typed = p.match(/^(х\/ф|м\/ф|д\/ф|сериал|аниме|игра|шоу) (.+?)((?:\s*\([^()]*\))*)$/);
      if (typed && typed[2].trim()) {
         const name = typed[2].trim();
         const tail = typed[3].replace(/\s*\(/g, " (").replace(/\s+$/, "");
         p = typed[1] + " " + (name.includes("«") ? name : "«" + name.replace(/^"+|"+$/g, "") + "»") + tail;
      }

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

   function words(text, stop) {
      const raw = String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/(^|\s)(х\/ф|м\/ф|д\/ф|т\/с)(?=\s)/g, " ")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .split(" ")
         .filter(Boolean);
      const skip = (w) => STOP.has(w) || (stop && stop.has(w));
      const out = raw.filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !skip(w) && !TYPES.includes(w) && w !== "фильм");
      // «Жмуз ТВ» и «ЖмузТВ» — одно и то же: склеиваем короткое слово со следующим
      raw.forEach((w, i) => w.length < 5 && raw[i + 1] && !skip(w) && out.push(w + raw[i + 1]));
      return out.map((w) => w.slice(0, 5)); // грубая «основа слова»: Журавлева / Журавлеву
   }

   function similarity(a, b) {
      if (!a.length || !b.length) return 0;
      const setB = new Set(b);
      const common = new Set(a.filter((w) => setB.has(w))).size;
      return common / Math.min(new Set(a).size, setB.size);
   }

   // Для каждого таймкода — номер части названия, на которую он похож (≥ половины слов), иначе -1
   function matchChapters(parts, chapters, stop) {
      const stopSet = stop ? new Set([...stop].flatMap((w) => String(w).toLowerCase().replace(/ё/g, "е").split(/[^a-zа-я0-9]+/)).filter(Boolean)) : null;
      const keys = parts.map((part) => words(part, stopSet));
      return (chapters || []).map((chapter) => {
         const key = words(chapter[2], stopSet);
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


   // ---------- Что смотрели: категория части или таймкода ----------

   const KINDS = ["х/ф", "аук", "видосы", "м/ф", "сериал", "шоу", "игра", "аниме", "клип"];
   const OTHER = "другое";
   const OLD_KINDS = { кино: "х/ф", мульт: "м/ф", "муз. клип": "клип" };

   function fixKind(kind) {
      return OLD_KINDS[kind] || kind || "";
   }

   // Тип в начале части: «х/ф …», «сериал …», «играем в …»
   const KIND_PREFIX = [
      ["х/ф", /^(?:х\s*\/\s*ф|х\.ф\.?|худ\.?\s*фильм|д\s*\/\s*ф|док\.?\s*фильм|документальный фильм|концертный фильм|фильм|кинострим)(?=\s|$|:)/],
      ["м/ф", /^(?:м\s*\/\s*ф|мультфильм|мультсериал|мульт)(?=\s|$|:)/],
      ["сериал", /^(?:сериал|т\s*\/\s*с)(?=\s|$|:)/],
      ["шоу", /^шоу(?=\s|$|:)/],
      ["игра", /^(?:игра|игры|играем|поиграем|играю|играет)(?=\s|$|:)/],
      ["аниме", /^(?:аниме|аниместрим)(?=\s|$|:)/],
      ["видосы", /^(?:видосы|видосики|видос|видео|ролики|ролик)(?=\s|$|:|\()/],
      ["аук", /^(?:аук|ауки|аукцион[а-я]*)(?=$|[^а-я])/],
   ];
   // Тип в скобках в конце: «Тетрадь Смерти (аниме)»
   const KIND_SUFFIX = [
      ["х/ф", /\((?:фильм|х\/ф)\)/],
      ["м/ф", /\((?:мультфильм|мульт|м\/ф)\)/],
      ["сериал", /\(сериал\)/],
      ["аниме", /\(аниме\)/],
      ["игра", /\(игра\)/],
      ["шоу", /\(шоу\)/],
   ];
   // Где угодно в тексте: «[УДАЛЁННЫЙ КЛИП] …», «Жмиль проводит Аукцион»
   const KIND_ANYWHERE = [
      ["клип", /клип/],
      ["аук", /(?:^|[^а-я])(?:аук|ауки|аукцион[а-я]*)(?=$|[^а-я])/],
   ];
   // Глаголы перед тем, что смотрели: «Жмиль смотрит сериал …», «снова смотрим х/ф …»
   const LEAD = /^(?:(?:снова|опять|ещё|еще|вместе)\s+)?(?:смотрим|смотрит|смотреть|смотрю|глянем|глянул|глянет|посмотрим|посмотрел|досматриваем|досматривает|продолжаем|продолжает|пересматриваем|пересматривает|слушаем|слушает|разбираем|реакция на|реагирует на|реагируем на)\s+/;

   // names — формы имён стримера в нижнем регистре (ZhmilTitles.forms), чтобы снять «Жмиль смотрит …»
   function kindOf(text, names) {
      let t = String(text || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
      if (!t) return "";
      const list = (names || []).map((n) => String(n).toLowerCase().replace(/ё/g, "е")).filter(Boolean).sort((a, b) => b.length - a.length);
      for (let i = 0; i < 3; i++) {
         const before = t;
         const name = list.find((n) => t.startsWith(n + " "));
         if (name) t = t.slice(name.length + 1);
         t = t.replace(LEAD, "");
         if (t === before) break;
      }
      for (const [kind, re] of KIND_PREFIX) if (re.test(t)) return kind;
      for (const [kind, re] of KIND_SUFFIX) if (re.test(t)) return kind;
      for (const [kind, re] of KIND_ANYWHERE) if (re.test(t)) return kind;
      if (/\(\d+\s*:\s*\d/.test(t)) return "сериал"; // «Доктор Хаус (1: 21)» — серии без типа
      if (/\((?:19|20)\d\d\)/.test(t)) return "х/ф"; // «Время (2011)» — год без типа: скорее всего фильм
      return "";
   }

   // Ключ части для своей категории — без типа, скобок и кавычек, чтобы пережить «К одному стилю»
   function partKey(part) {
      const base = String(part || "").toLowerCase().replace(/ё/g, "е");
      const key = base
         .replace(/\([^()]*\)/g, " ")
         .replace(/\[[^\]]*\]/g, " ")
         .replace(/^\s*(?:х\s*\/\s*ф|м\s*\/\s*ф|д\s*\/\s*ф|т\s*\/\s*с|сериал|аниме|игра|шоу|фильм|мультфильм|мульт)\s+/, "")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .trim();
      return key || base.replace(/[^a-zа-я0-9]+/g, " ").trim();
   }

   // ---------- Словарь: имена стримера и склонения ----------

   // Одно слово → [им., род., дат., вин., твор., предл.]
   function declineWord(word) {
      const w = String(word || "");
      const lower = w.toLowerCase();
      if (!/[а-яё]$/i.test(w) || w.length < 3) return [w, w, w, w, w, w];
      const s1 = w.slice(0, -1);
      const s2 = w.slice(0, -2);
      const up = w === w.toUpperCase() && /[А-ЯЁ]/.test(w);
      const end = (stem, list) => list.map((e) => stem + (up ? e.toUpperCase() : e));
      if (/(ий|ый)$/.test(lower)) return [w].concat(end(s2, ["ого", "ому", "ого", "им", "ом"]));
      if (/ой$/.test(lower)) return [w].concat(end(s2, ["ого", "ому", "ого", "ым", "ом"]));
      if (/ая$/.test(lower)) return [w].concat(end(s2, ["ой", "ой", "ую", "ой", "ой"]));
      if (/[ьй]$/.test(lower)) return [w].concat(end(s1, ["я", "ю", "я", "ем", "е"]));
      if (/а$/.test(lower)) return [w].concat(end(s1, [/[гкхжчшщ]$/.test(s1.toLowerCase()) ? "и" : "ы", "е", "у", /[жшщчц]$/.test(s1.toLowerCase()) ? "ей" : "ой", "е"]));
      if (/я$/.test(lower)) return [w].concat(end(s1, ["и", "е", "ю", "ей", "е"]));
      if (/[оеиуыэю]$/.test(lower)) return [w, w, w, w, w, w];
      const soft = /[жшчщц]$/.test(lower);
      const surname = /(ов|ев|ёв|ин|ын)$/.test(lower); // Путин → Путиным, Штефанов → Штефановым
      return [w].concat(end(w, ["а", "у", "а", surname ? "ым" : soft ? "ем" : "ом", "е"]));
   }

   // Имена → все формы (с исходным написанием). «Карельский бальзам» → «Карельского бальзама», …
   function forms(names) {
      const out = [];
      (names || []).forEach((name) => {
         const words = String(name || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
         if (!words.length) return;
         const cases = words.map(declineWord);
         for (let c = 0; c < 6; c++) out.push(cases.map((list) => list[c]).join(" "));
      });
      const seen = new Set();
      return out.filter((form) => {
         const key = form.toLowerCase();
         if (seen.has(key)) return false;
         seen.add(key);
         return true;
      });
   }

   function pad(n) {
      return String(n).padStart(2, "0");
   }

   function isoToRu(iso) {
      const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? m[3] + "." + m[2] + "." + m[1] : "";
   }

   const api = { normalize, split, hasTopics, matchChapters, isoToRu, kindOf, fixKind, partKey, forms, KINDS, OTHER };
   root.ZhmilTitles = api;
   if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
