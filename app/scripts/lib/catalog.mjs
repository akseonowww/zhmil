/*
 * Каталог «что смотрели» из названий записей — та же логика, что в lite/js/catalog.js,
 * только считается один раз при sync, а браузер получает готовый JSON.
 */
import { unique, compact } from "./util.mjs";

export const GENRE_LABELS = {
   комедия: "Комедии",
   драма: "Драмы",
   фэнтези: "Фэнтези",
   боевик: "Боевики",
   ужасы: "Ужасы",
   фантастика: "Фантастика",
   триллер: "Триллеры",
   криминал: "Криминал",
   приключения: "Приключения",
   семейный: "Семейные",
   детектив: "Детективы",
   мелодрама: "Мелодрамы",
   военный: "Военные",
   история: "Исторические",
   документальный: "Документальные",
   биография: "Биографии",
   спорт: "Про спорт",
   музыка: "Музыкальные",
   мюзикл: "Мюзиклы",
   вестерн: "Вестерны",
   детский: "Детские",
};

export function simplify(text) {
   return String(text || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-я0-9]+/g, " ")
      .trim();
}

// Правила тегов из data/tags.js: "штеф*" — начало слова, "стас" — слово целиком, "х/ф" — фраза
export function prepareTagRules(rawRules = []) {
   return rawRules.map((rule) => ({
      name: rule.name,
      group: rule.group || "content",
      avatar: rule.avatar || "",
      types: rule.types || (rule.type ? [rule.type] : []),
      words: (rule.words || []).map((word) => {
         const prefix = /\*$/.test(word);
         const text = simplify(word.replace(/\*$/, ""));
         return { text, prefix, phrase: text.includes(" ") };
      }),
   }));
}

export function detectTags(text, rules) {
   const clean = simplify(text);
   const padded = " " + clean + " ";
   const words = clean.split(" ");
   return rules
      .filter((rule) =>
         rule.words.some((w) =>
            w.phrase
               ? padded.includes(" " + w.text + (w.prefix ? "" : " "))
               : words.some((x) => (w.prefix ? x.startsWith(w.text) : x === w.text))
         )
      )
      .map((rule) => rule.name);
}

/*
 * streams — записи от новых к старым. Parser — TitleParser из lite/js/titles.js.
 * manual — ручные карточки из data/catalog.js. kpIndex — ключ → данные поиска Кинопоиска.
 */
export function buildCatalog({ streams, Parser, manual = [], kpIndex = {}, tagRules = [] }) {
   const auto = new Map();
   for (const stream of streams) {
      for (const item of Parser.parse(stream.title)) {
         let title = auto.get(item.key);
         if (!title) {
            title = { key: item.key, title: item.name, type: item.type, year: item.year || null, watch: [] };
            auto.set(item.key, title);
         }
         if (!title.year && item.year) title.year = item.year;
         title.watch.push(compact({ s: stream.id, season: item.season || null, ep: item.episodes || [] }));
      }
   }

   // Ручные карточки заменяют автоматические с тем же названием, но забирают их записи
   const manualTitles = manual.map((raw) => {
      const key = Parser.key(raw.title);
      const twin = auto.get(key);
      auto.delete(key);
      return {
         key,
         title: raw.title,
         type: raw.type || "film",
         year: raw.year || null,
         original: raw.original || "",
         poster: raw.poster || "",
         zhmilRating: raw.zhmilRating ?? null,
         manual: normalizeManual(raw),
         watch: twin ? twin.watch : [],
         draft: raw.draft || undefined,
      };
   });

   const streamById = new Map(streams.map((s) => [s.id, s]));
   const titles = manualTitles.concat(Array.from(auto.values())).map((title) => {
      const kp = kpIndex[title.key] && !kpIndex[title.key].missing ? kpIndex[title.key] : {};
      const genres = kp.genres || [];
      const byType = tagRules.filter((r) => r.types.includes(title.type)).map((r) => r.name);
      const genreTags = genres.map((g) => GENRE_LABELS[g]).filter(Boolean);
      const last = title.watch[0] && streamById.get(title.watch[0].s);
      return compact({
         key: title.key,
         title: title.title,
         original: title.original || (kp.name && kp.name !== title.title ? kp.name : ""),
         type: title.type,
         year: title.year || kp.year || null,
         kp: kp.kp,
         poster: title.poster || kp.poster || "",
         rating: kp.rating ?? null,
         zhmilRating: title.zhmilRating ?? kp.zhmilRating ?? null,
         genres,
         tags: unique(detectTags(title.title + " " + (title.original || ""), tagRules).concat(byType, genreTags)),
         lastDate: last ? last.date : "",
         watch: title.watch,
         manual: title.manual,
         draft: title.draft,
      });
   });

   return titles;
}

function normalizeManual(raw) {
   if (raw.video) return { video: raw.video };
   if (Array.isArray(raw.seasons)) {
      return { seasons: raw.seasons.map((s, i) => ({ name: s.name || i + 1 + " сезон", episodes: s.episodes || [] })) };
   }
   if (Array.isArray(raw.episodes)) return { seasons: [{ name: "", episodes: raw.episodes }] };
   return undefined;
}
