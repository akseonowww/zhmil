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
export function buildCatalog({ streams, Parser, manual = [], kpIndex = {}, tagRules = [], who = "" }) {
   const auto = new Map();
   for (const stream of streams) {
      // Строки Google Таблицы (lite/js/sheet.js), если запись там есть, иначе — разбор названия
      const items = Parser.forStream ? Parser.forStream(stream, who) : Parser.parse(stream.title);
      for (const item of items) {
         let title = auto.get(item.key);
         if (!title) {
            title = { key: item.key, title: item.name, type: item.type, year: item.year || null, watch: [] };
            auto.set(item.key, title);
         }
         if (!title.year && item.year) title.year = item.year;
         if (item.kp && !title.kpId) title.kpId = item.kp; // номер КП из таблицы — главнее поиска
         if (item.url && !title.url) title.url = item.url; // оригинал ролика
         if (item.rating != null && title.zhmilRating == null) title.zhmilRating = item.rating;
         // Не с Кинопоиска: IMDb / Кинориум и вписанное вручную (год — выше, через item.year)
         if (item.imdb && !title.imdb) title.imdb = item.imdb;
         if (item.kinorium && !title.kinorium) title.kinorium = item.kinorium;
         if (item.poster && !title.sheetPoster) title.sheetPoster = item.poster;
         if (item.genres && !title.sheetGenres) title.sheetGenres = item.genres;
         if (item.extRating != null && title.extRating == null) title.extRating = item.extRating;
         // t, e — начало и конец куска в записи (секунды), src — ещё ссылки (нарезки, перезаливы)
         // row — строка Google Таблицы (правки с сайта), warn — «мат, курение…» для заставки перед просмотром
         title.watch.push(compact({ s: stream.id, season: item.season || null, ep: item.episodes || [], t: item.start || null, e: item.end || null, src: item.sources || [], row: item.row || null, warn: item.warn || null }));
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
         kpId: twin && twin.kpId,
         url: twin && twin.url,
         imdb: twin && twin.imdb,
         kinorium: twin && twin.kinorium,
         sheetPoster: twin && twin.sheetPoster,
         sheetGenres: twin && twin.sheetGenres,
         extRating: twin && twin.extRating,
         draft: raw.draft || undefined,
      };
   });

   const streamById = new Map(streams.map((s) => [s.id, s]));
   const titles = manualTitles.concat(Array.from(auto.values())).map((title) => {
      const found = kpIndex[title.key] && !kpIndex[title.key].missing ? kpIndex[title.key] : {};
      // Номер из таблицы не совпал с найденным поиском — данных поиска не берём (их докачает sync/npm run sheet)
      const kp = title.kpId && found.kp !== title.kpId ? { kp: title.kpId } : found;
      const genres = kp.genres && kp.genres.length ? kp.genres : title.sheetGenres || [];
      // Рейтинг: Кинопоиска, иначе вписанный вручную с IMDb / Кинориума
      const ownRating = kp.rating == null && title.extRating != null;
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
         poster: title.poster || kp.poster || title.sheetPoster || youtubeImage(title.url),
         url: title.url,
         imdb: title.imdb,
         kinorium: title.kinorium,
         rating: kp.rating ?? title.extRating ?? null,
         ratingFrom: ownRating ? (title.imdb ? "imdb" : title.kinorium ? "kinorium" : "") || undefined : undefined,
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

// Картинка ролика YouTube — обложка у тайтлов-видео
function youtubeImage(url) {
   const m = String(url || "").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/);
   return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : "";
}

function normalizeManual(raw) {
   if (raw.video) return { video: raw.video };
   if (Array.isArray(raw.seasons)) {
      return { seasons: raw.seasons.map((s, i) => ({ name: s.name || i + 1 + " сезон", episodes: s.episodes || [] })) };
   }
   if (Array.isArray(raw.episodes)) return { seasons: [{ name: "", episodes: raw.episodes }] };
   return undefined;
}
