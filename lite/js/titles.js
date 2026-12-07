/*
 * Разбор названий стримов: что смотрели, какой сезон и какие серии.
 *
 *   "Жмиль Подкаст (Мирный план), аниме JoJo (6: 11-15), х/ф Казино (19.11.2026), игра Мафия 2"
 *     → [{ type: "anime", name: "ДжоДжо", season: 6, episodes: [11..15] },
 *        { type: "film",  name: "Казино" },
 *        { type: "game",  name: "Мафия 2" }]
 *
 * Игры — только с маленькой «игра»: «Игра престолов», «Игра в кальмара» — это не игры.
 *
 * Подсказки (тайтлы без сокращений, что не считать) — data/titles.js.
 */
window.TitleParser = (function () {
   const rules = window.TITLE_RULES || {};

   // Сокращение → тип. Длинные раньше коротких: «мультсериал» раньше «мульт»
   const PREFIXES = [
      ["мультсериал", "animated"],
      ["мультфильм", "cartoon"],
      ["мульт", "cartoon"],
      ["м/ф", "cartoon"],
      ["х/ф", "film"],
      ["к/ф", "film"],
      ["д/ф", "film"],
      ["т/с", "series"],
      ["сериал", "series"],
      ["аниме", "anime"],
      ["игра", "game"],
   ];
   const PREFIX_RE = new RegExp(
      "(?:^|[\\s(«\"])(" + PREFIXES.map(([p]) => p.replace("/", "\\/")).join("|") + ")(?=[\\s«\"])\\s*(.*)$",
      "i"
   );
   const TYPE_BY_PREFIX = Object.fromEntries(PREFIXES);

   const known = (rules.known || []).map((k) => ({ ...k, words: (k.words || []).map(simplify) }));
   const ignore = new Set((rules.ignore || []).map(simplify));

   function simplify(text) {
      return String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .trim();
   }

   // Режем по запятым и «;», но не внутри скобок и кавычек: "(2: 1-9, 21-22)" — одно целое
   function splitSegments(title) {
      const parts = [];
      let depth = 0;
      let current = "";
      for (const ch of String(title)) {
         if (ch === "(" || ch === "«") depth++;
         if ((ch === ")" || ch === "»") && depth > 0) depth--;
         if ((ch === "," || ch === ";") && depth === 0) {
            parts.push(current);
            current = "";
         } else {
            current += ch;
         }
      }
      parts.push(current);
      return parts.map((p) => p.trim()).filter(Boolean);
   }

   // "1-9, 21-22" → [1..9, 21, 22]
   function parseRanges(text) {
      const result = [];
      String(text)
         .split(/[,;]/)
         .forEach((part) => {
            const m = part.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
            if (!m) return;
            const from = Number(m[1]);
            const to = m[2] ? Number(m[2]) : from;
            if (to < from || to - from > 300) return;
            for (let n = from; n <= to; n++) result.push(n);
         });
      return result;
   }

   // Что в скобках: дата стрима, год, сезон с сериями или просто серии
   function readParens(text, item) {
      return text.replace(/\(([^)]*)\)/g, (_, raw) => {
         const inner = raw.trim();
         if (/^\d{1,2}\.\d{1,2}(\.\d{2,4})?(\s*[-–]\s*\d{1,2}\.\d{1,2}(\.\s*\d{2,4})?)?$/.test(inner)) return " ";
         if (/^(19|20)\d{2}$/.test(inner)) {
            item.year = Number(inner);
            return " ";
         }
         const season = inner.match(/^(\d+)\s*:\s*(.+)$/);
         if (season) {
            item.season = Number(season[1]);
            item.episodes = parseRanges(season[2]);
            return " ";
         }
         if (/^[\d\s,;\-–—]+$/.test(inner)) {
            item.episodes = parseRanges(inner);
            return " ";
         }
         return " ";
      });
   }

   function cleanName(text) {
      return text
         .replace(/\[[^\]]*\]/g, " ") // [скипнули и слава богу]
         .split(/\s[.|]\s/)[0] // «Басня . Видосы» → «Басня»
         .replace(/\s+(видосы|видео|жмузтв|подкаст)(?=\s|$).*$/i, "")
         .replace(/[«»"“”„]/g, " ")
         .replace(/\s+\d+\s*\/\s*\d+\s*$/, " ") // «Казино 1/2» — часть стрима, не название
         .replace(/\s+/g, " ")
         .replace(/^[\s.,:;!—–-]+|[\s.,:;!—–-]+$/g, "")
         .trim();
   }

   function findKnown(name) {
      const key = simplify(name);
      return known.find((k) => k.words.some((w) => key === w || key.endsWith(" " + w)));
   }

   function parseSegment(segment) {
      const item = { type: "", name: "", season: null, episodes: [], year: null };
      const prefixed = segment.match(PREFIX_RE);

      if (prefixed) {
         item.type = TYPE_BY_PREFIX[prefixed[1].toLowerCase()];
         // «игра X» — игра; «Игра престолов», «игра со зрителями», «игра в города» — нет
         if (item.type === "game" && (prefixed[1] !== "игра" || /^(в|во|с|со|на)\s/i.test(prefixed[2].trim()))) {
            const plainKnown = findKnown(cleanName(prefixed[2].split("(")[0]));
            if (!plainKnown) return null;
         }
         readParens(prefixed[2], item);
         // Название заканчивается перед первой скобкой: «Карпов (2:8-13) Видосы» → «Карпов»
         item.name = cleanName(prefixed[2].split("(")[0]);
      } else {
         // Без сокращения: известный тайтл или «Название»(1992)
         const plain = cleanName(readParens(segment, item));
         const quotedFilm = segment.match(/^[«"](.+?)[»"]\s*\((19|20)\d{2}\)\s*$/);
         if (findKnown(plain)) item.name = plain;
         else if (quotedFilm) {
            item.type = "film";
            item.name = cleanName(quotedFilm[1]);
         } else return null;
      }

      const hit = findKnown(item.name);
      if (hit) {
         item.name = hit.name;
         item.type = hit.type;
      }

      if (item.name.length < 2 || /^\d+$/.test(item.name) && !item.type) return null;
      if (ignore.has(simplify(item.name))) return null;
      if (!item.type) return null;

      item.key = simplify(item.name);
      return item;
   }

   function parse(title) {
      const items = [];
      splitSegments(title).forEach((segment) => {
         const last = items[items.length - 1];
         // Старый формат: «аниме «Rozen Maiden», 1 сезон, 5-9 серии»
         const seasonOnly = segment.match(/^(\d+)\s*сезон\S*$/i);
         const episodesOnly =
            segment.match(/^(\d+(?:\s*[-–]\s*\d+)?)\s*сери\S*$/i) || segment.match(/^сери\S*\s+(\d+(?:\s*[-–]\s*\d+)?)$/i);
         if (last && seasonOnly) {
            last.season = Number(seasonOnly[1]);
            return;
         }
         if (last && episodesOnly) {
            last.episodes = parseRanges(episodesOnly[1]);
            return;
         }
         const item = parseSegment(segment);
         if (item) items.push(item);
      });
      return items;
   }

   const key = (name) => simplify((findKnown(name) || { name }).name);

   // Что смотрели на записи: строки Google Таблицы (js/sheet.js, data/sheet.js), если запись там есть,
   // иначе — разбор названия. who — id стримера (пусто — Жмиль)
   function forStream(stream, who) {
      const sheet = window.SheetCatalog;
      return (sheet && sheet.itemsFor(stream, who, key)) || parse(stream.title);
   }

   return { parse, forStream, simplify, splitSegments, key };
})();
