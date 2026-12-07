const KP_TYPES = {
   film: ["movie"],
   series: ["tv-series", "mini-series"],
   anime: ["anime"],
   cartoon: ["cartoon"],
   animated: ["animated-series", "cartoon"],
};

export function pendingTitles(titles, posters, recheckAll = false) {
   return titles.filter((title) => {
      if (title.type === "game" || title.type === "video") return false; // игр и роликов на Кинопоиске нет
      const saved = posters[title.key];
      if (saved && (saved.skip || saved.sheet)) return false; // руками или из Google Таблицы — не перепроверяем
      return recheckAll || !saved;
   });
}

export async function searchTitle(title, { api, token, Parser, fetchImpl = fetch }) {
   const url = api + "?page=1&limit=10&query=" + encodeURIComponent(title.name);
   const response = await fetchImpl(url, {
      headers: { "X-API-KEY": token, accept: "application/json" },
   });

   if (response.status === 401 || response.status === 403) return "auth";
   if (response.status === 402 || response.status === 429) return "limit";
   if (!response.ok) throw new Error("Кинопоиск API вернул HTTP " + response.status);

   const docs = (await response.json()).docs || [];
   if (!docs.length) return null;

   const best = docs
      .map((doc) => ({ doc, score: score(doc, title, Parser) }))
      .sort((a, b) => b.score - a.score || votes(b.doc) - votes(a.doc))[0];
   const doc = best.doc;

   return {
      kp: doc.id,
      name: doc.name || doc.alternativeName || doc.enName || title.name,
      year: doc.year || null,
      type: doc.type || "",
      genres: (doc.genres || []).map((genre) => genre.name).filter(Boolean),
      rating: doc.rating && doc.rating.kp ? Math.round(doc.rating.kp * 10) / 10 : null,
      poster: (doc.poster && (doc.poster.previewUrl || doc.poster.url)) || "",
      doubt: best.score < 4 || undefined,
   };
}

// Тайтл по номеру на Кинопоиске (номер пришёл из Google Таблицы) — в том же виде, что результат поиска
export async function fetchById(kp, { api, token, fetchImpl = fetch }) {
   const base = String(api || "https://api.poiskkino.dev/v1.5/movie/search").replace(/\/search.*$/, "");
   const response = await fetchImpl(`${base}/${kp}`, { headers: { "X-API-KEY": token, accept: "application/json" } });
   if (response.status === 401 || response.status === 403) return "auth";
   if (response.status === 402 || response.status === 429) return "limit";
   if (response.status === 404) return null;
   if (!response.ok) throw new Error("Кинопоиск API вернул HTTP " + response.status);
   const doc = await response.json();
   return {
      kp: doc.id || Number(kp),
      name: doc.name || doc.alternativeName || doc.enName || "",
      year: doc.year || null,
      type: doc.type || "",
      genres: (doc.genres || []).map((genre) => genre.name).filter(Boolean),
      rating: doc.rating && doc.rating.kp ? Math.round(doc.rating.kp * 10) / 10 : null,
      poster: (doc.poster && (doc.poster.previewUrl || doc.poster.url)) || "",
   };
}

// lite/data/posters.csv рядом с posters.js: kp, название (год), год, файл постера, жанры.
// Его читает Google Таблица прямо с GitHub (IMPORTDATA) — постеры и названия видны в таблице после git push
export function postersCsv(posters) {
   const cell = (value) => {
      const text = String(value == null ? "" : value);
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
   };
   const seen = new Set();
   const rows = [["kp", "label", "year", "file", "genres"]];
   for (const key of Object.keys(posters).sort()) {
      const p = posters[key];
      if (!p || !p.kp || p.missing || seen.has(p.kp)) continue;
      seen.add(p.kp);
      const file = /^\.\/assets\/posters\//.test(p.poster || "") ? p.poster.replace("./assets/posters/", "") : "";
      rows.push([p.kp, (p.name || "") + (p.year ? ` (${p.year})` : ""), p.year || "", file, (p.genres || []).join(" · ")]);
   }
   return rows.map((row) => row.map(cell).join(",")).join("\n") + "\n";
}

// lite/data/posters.js: ключ → данные Кинопоиска, по строке на тайтл (и posters.csv для Google Таблицы)
export function writePosters(fs, file, posters) {
   fs.writeFileSync(file.replace(/\.js$/, ".csv"), postersCsv(posters));
   const lines = Object.keys(posters)
      .sort()
      .map((key) => "   " + JSON.stringify(key) + ": " + JSON.stringify(posters[key]));
   fs.writeFileSync(
      file,
      "/*\n" +
         " * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.\n" +
         " * Файл создаёт lite/tools/kp.mjs (npm run kp). Постеры лежат в lite/assets/posters/<kp>.jpg,\n" +
         " * исходная ссылка — в posterUrl. Не та обложка — поправь номер КП в Google Таблице (npm run sheet)\n" +
         ' * или здесь: поправь kp, удали poster и старый файл постера, поставь "skip": true.\n' +
         ' * "sheet": true — номер из Google Таблицы, "missing": true — на Кинопоиске не нашлось.\n' +
         " */\n" +
         "window.POSTERS = {\n" +
         lines.join(",\n") +
         "\n};\n"
   );
}

function score(doc, title, Parser) {
   let result = 0;
   if ((KP_TYPES[title.type] || []).includes(doc.type)) result += 4;
   const names = [doc.name, doc.alternativeName, doc.enName].map((name) => Parser.simplify(name));
   if (names.includes(title.key)) result += 3;
   else if (names.some((name) => name && (name.startsWith(title.key) || title.key.startsWith(name)))) {
      result += 1;
   }
   if (title.year && doc.year === title.year) result += 3;
   return result;
}

function votes(doc) {
   return (doc.votes && doc.votes.kp) || 0;
}

/*
 * Постеры храним у себя: lite/assets/posters/<kp>.jpg (root = папка lite).
 * Сайт тогда не ходит за картинками на Кинопоиск, а скрипты — в API (картинки качаются с CDN, лимит не тратят).
 */
export const POSTER_DIR = "assets/posters";

const isRemote = (src) => /^https?:\/\//i.test(String(src || ""));

// Локальный путь постера: "./assets/posters/123.jpg"
export function posterPath(kp, ext = "jpg") {
   return `./${POSTER_DIR}/${kp}.${ext}`;
}

/*
 * Скачать постер для записи из posters.js / kp-index.json.
 * entry: { kp, poster, posterUrl? }. Меняет entry: poster → локальный путь, posterUrl → исходная ссылка.
 * Возвращает "downloaded" | "local" (файл уже был) | null (нечего качать) и бросает ошибку при сбое сети.
 */
export async function savePoster(entry, { root, fetchImpl = fetch, fs, path }) {
   if (!entry || !entry.kp || entry.skip) return null;
   const remote = isRemote(entry.poster) ? entry.poster : entry.posterUrl;
   if (!remote && !isRemote(entry.poster)) return null;

   const dir = path.join(root, POSTER_DIR);
   for (const ext of ["jpg", "webp", "png"]) {
      if (fs.existsSync(path.join(dir, `${entry.kp}.${ext}`))) {
         if (remote) entry.posterUrl = remote;
         entry.poster = posterPath(entry.kp, ext);
         return "local";
      }
   }
   if (!remote) return null;

   const response = await fetchImpl(remote, { headers: { accept: "image/avif,image/webp,image/*" } });
   if (!response.ok) throw new Error(`постер ${entry.kp}: HTTP ${response.status}`);
   const type = String(response.headers.get("content-type") || "");
   if (!type.startsWith("image/")) throw new Error(`постер ${entry.kp}: пришла не картинка (${type || "без типа"})`);
   const ext = type.includes("webp") ? "webp" : type.includes("png") ? "png" : "jpg";
   const bytes = Buffer.from(await response.arrayBuffer());
   fs.mkdirSync(dir, { recursive: true });
   fs.writeFileSync(path.join(dir, `${entry.kp}.${ext}`), bytes);
   entry.posterUrl = remote;
   entry.poster = posterPath(entry.kp, ext);
   return "downloaded";
}
