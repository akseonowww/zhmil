#!/usr/bin/env node
/*
 * Собирает данные для app (React-версии сайта) в app/public/data/.
 *
 *   npm run sync                 — всё, что можно: VK, YouTube, Telegram, Кинопоиск
 *   npm run sync:offline         — без интернета: только пересобрать из lite/data/*.js
 *                                  (npm start в корне делает это сам, когда lite/data новее)
 *   node scripts/sync.mjs --only zhmil --limit 50 --no-yt
 *
 * Флаги: --offline, --only <id>, --limit <запросов к Кинопоиску>, --no-vk, --no-yt, --no-tg, --no-kp,
 *        --no-images (не качать постеры)
 *
 * Ключи — в .env в корне репозитория:
 *   KP_TOKEN    Кинопоиск (бот @poiskkinodev_bot) — постеры, слоганы, описания, сезоны и серии.
 *               Постеры скачиваются в lite/assets/posters/<kp>.jpg (общая папка с lite) — сайт не ходит за ними на Кинопоиск
 *   VK_TOKEN    пользовательский токен VK с доступом video — записи и описания с таймкодами
 *   YT_API_KEY  ключ YouTube Data API v3 — видео и аватарка канала
 * Telegram ключа не требует: берём публичную страницу t.me/s/<канал>.
 *
 * Всё кэшируется: повторный запуск докачивает только новое.
 */
import path from "node:path";
import fs, { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readJson, writeJson, copyIfExists, dateFromTitle, unique, compact } from "./lib/util.mjs";
import { fetchVkVideos } from "./lib/vk.mjs";
import { fetchYoutubeChannel, fetchYoutubeVideos } from "./lib/youtube.mjs";
import { fetchTelegramPosts } from "./lib/telegram.mjs";
import { fetchMovie, fetchSeasons, KpLimitError } from "./lib/kinopoisk.mjs";
import { buildCatalog, prepareTagRules, detectTags, GENRE_LABELS } from "./lib/catalog.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Папка lite: в ней общие данные (data/), картинки (assets/), шрифты (fonts/) и скрипты (tools/)
const ROOT = path.resolve(APP, "..", "lite");
const OUT = path.join(APP, "public", "data");

// Общие помощники из lite/tools/: чтение .env и «браузерных» data/*.js, поиск на Кинопоиске
const { loadEnv, loadSiteScripts } = await import(pathToFileURL(path.join(ROOT, "tools", "env.mjs")).href);
const { searchTitle, savePoster } = await import(pathToFileURL(path.join(ROOT, "tools", "kp-core.mjs")).href);
const streamers = (await import(pathToFileURL(path.join(APP, "streamers.config.mjs")).href)).default;

// ---------- флаги ----------
const args = process.argv.slice(2);
const flag = (name) => args.includes("--" + name);
const option = (name) => {
   const index = args.indexOf("--" + name);
   return index === -1 ? null : args[index + 1];
};
const offline = flag("offline");
const only = option("only");
const kpLimit = Number(option("limit") || 150);

const env = loadEnv();
const use = {
   vk: !offline && !flag("no-vk") && Boolean(env.VK_TOKEN),
   yt: !offline && !flag("no-yt") && Boolean(env.YT_API_KEY),
   tg: !offline && !flag("no-tg"),
   kp: !offline && !flag("no-kp") && Boolean(env.KP_TOKEN),
   images: !offline && !flag("no-images"),
};

console.log(
   "Источники: " +
      [
         `VK ${use.vk ? "да" : env.VK_TOKEN ? "выкл." : "нет VK_TOKEN"}`,
         `YouTube ${use.yt ? "да" : env.YT_API_KEY ? "выкл." : "нет YT_API_KEY"}`,
         `Telegram ${use.tg ? "да" : "выкл."}`,
         `Кинопоиск ${use.kp ? `да (до ${kpLimit} запросов)` : env.KP_TOKEN ? "выкл." : "нет KP_TOKEN"}`,
      ].join(" · ")
);

// ---------- общие данные lite/data (пути — от папки lite) ----------
const legacy = loadSiteScripts([
   "data/config.js",
   "data/streams.js",
   "data/catalog.js",
   "data/tags.js",
   "data/titles.js",
   "data/posters.js",
   "data/playlists.js",
   "data/sheet.js",
   "js/sheet.js",
   "js/titles.js",
]);
const Parser = legacy.TitleParser;
const legacyConfig = legacy.SITE_CONFIG || {};

// Кинопоиск: что уже нашли (data/posters.js от tools/kp.mjs + свой кэш)
const kpIndexFile = path.join(OUT, "kp-index.json");
const kpIndex = { ...(legacy.POSTERS || {}), ...readJson(kpIndexFile, {}) };
// Постер, уже скачанный tools/kp.mjs (assets/posters/…), важнее ссылки на Кинопоиск
for (const [key, entry] of Object.entries(legacy.POSTERS || {})) {
   // Номер из Google Таблицы или поправленный руками — главнее своего кэша
   if (entry && (entry.sheet || entry.skip) && entry.kp && (!kpIndex[key] || kpIndex[key].kp !== entry.kp)) {
      kpIndex[key] = { ...entry };
      continue;
   }
   const own = kpIndex[key];
   if (own && entry && own.kp === entry.kp && /^\.\/assets\//.test(entry.poster || "")) Object.assign(own, { poster: entry.poster, posterUrl: entry.posterUrl });
}
let kpRequests = 0;
let kpStopped = !use.kp;

const previousStreamers = new Map(readJson(path.join(OUT, "streamers.json"), []).map((s) => [s.id, s]));
const publicStreamers = [];

for (const streamer of streamers) {
   if (!streamer.enabled || (only && streamer.id !== only)) {
      if (previousStreamers.has(streamer.id) && streamer.enabled) publicStreamers.push(previousStreamers.get(streamer.id));
      continue;
   }
   console.log(`\n— ${streamer.name} (${streamer.id})`);
   const dir = path.join(OUT, streamer.id);
   const previous = previousStreamers.get(streamer.id) || {};
   const sources = streamer.sources || {};

   // ---------- записи ----------
   const streamsFile = path.join(dir, "streams.json");
   const byId = new Map(readJson(streamsFile, []).map((s) => [s.id, s]));
   const merge = (list, label) => {
      let added = 0;
      for (const item of list) {
         if (!item || !item.id) continue;
         if (!byId.has(item.id)) added++;
         const old = byId.get(item.id) || {};
         // Новое поверх старого, но пустые поля не затирают заполненные
         byId.set(item.id, { ...old, ...compact(item) });
      }
      console.log(`  ${label}: ${list.length} (новых ${added})`);
   };

   if (streamer.legacy && Array.isArray(legacy.STREAMS)) merge(legacy.STREAMS, "data/streams.js");
   // Записи из файла сборщика tools/script.js (как у lite: data/streamers/<id>/streams.js)
   if (streamer.streamsFile) merge(loadSiteScripts([streamer.streamsFile]).STREAMS || [], streamer.streamsFile);
   // Записи, которые есть только в Google Таблице (YouTube, VK других каналов)
   const sheetOnly = legacy.SheetCatalog ? legacy.SheetCatalog.extraStreams(streamer.id, new Set(byId.keys())) : [];
   if (sheetOnly.length) merge(sheetOnly, "Google Таблица");

   if (use.vk && sources.vk) {
      try {
         merge(await fetchVkVideos({ owner: sources.vk.owner, token: env.VK_TOKEN, known: byId }), "VK Видео");
      } catch (error) {
         console.warn("  ! VK: " + error.message);
      }
   }

   let youtube = previous.youtube || null;
   if (use.yt && sources.youtube) {
      try {
         youtube = await fetchYoutubeChannel({ handle: sources.youtube.handle, key: env.YT_API_KEY });
         const videos = await fetchYoutubeVideos({ uploads: youtube.uploads, key: env.YT_API_KEY, known: new Set(byId.keys()) });
         merge(videos, "YouTube");
      } catch (error) {
         console.warn("  ! YouTube: " + error.message);
      }
   }

   const tagRules = prepareTagRules(streamer.tags || (streamer.legacy ? legacy.STREAM_TAGS : []) || []);
   const streams = sortStreams(Array.from(byId.values())).map((s) =>
      compact({
         ...s,
         date: s.date || dateFromTitle(s.title),
         tags: detectTags(s.title + " " + (s.description || ""), tagRules),
      })
   );

   // ---------- Кинопоиск ----------
   // Идём от свежих тайтлов к старым: найти на Кинопоиске → скачать полную карточку и серии.
   // Так при дневном лимите сначала полностью оформляются последние реакции.
   const draftTitles = buildCatalog({ streams, Parser, manual: streamer.legacy ? legacy.CATALOG : [], kpIndex, tagRules, who: streamer.id });
   for (const title of draftTitles) {
      if (kpStopped || kpRequests >= kpLimit) break;
      if (title.type === "game" || title.type === "video") continue; // игр и роликов на Кинопоиске нет
      try {
         // Номер из Google Таблицы, а в кэше другой фильм — берём карточку по номеру
         if (title.kp && (!kpIndex[title.key] || kpIndex[title.key].kp !== title.kp)) {
            kpRequests++;
            const movie = await fetchMovie(title.kp, env.KP_TOKEN);
            kpIndex[title.key] = movie
               ? compact({ kp: movie.kp, name: movie.name, year: movie.year, type: movie.type, genres: movie.genres, rating: movie.rating, poster: movie.poster, sheet: true })
               : { kp: title.kp, sheet: true };
            console.log(`  КП из таблицы: ${title.title} → ${movie ? `${movie.name} (${movie.year || "?"})` : title.kp}`);
            writeJson(kpIndexFile, kpIndex, true);
         }
         if (!kpIndex[title.key]) {
            kpRequests++;
            const result = await searchTitle(
               { key: title.key, name: title.title, type: title.type, year: title.year },
               { api: env.KP_API || "https://api.poiskkino.dev/v1.5/movie/search", token: env.KP_TOKEN, Parser }
            );
            if (result === "auth" || result === "limit") {
               console.warn("  ! Кинопоиск: " + (result === "auth" ? "ключ не подошёл" : "лимит на сегодня, продолжи завтра"));
               kpStopped = true;
               break;
            }
            kpIndex[title.key] = result || { missing: true };
            console.log(`  КП поиск: ${title.title} → ${result ? `${result.name} (${result.year || "?"})` : "не нашлось"}`);
            writeJson(kpIndexFile, kpIndex, true);
         }

         const found = kpIndex[title.key];
         if (!found || found.missing || found.skip || !found.kp || kpRequests >= kpLimit) continue;
         const file = path.join(OUT, "kp", `${found.kp}.json`);
         if (existsSync(file)) continue;
         kpRequests++;
         const movie = await fetchMovie(found.kp, env.KP_TOKEN);
         if (!movie) continue;
         const seriesLike = movie.isSeries || ["series", "anime", "animated"].includes(title.type);
         if (seriesLike && kpRequests < kpLimit) {
            kpRequests++;
            movie.seasons = await fetchSeasons(found.kp, env.KP_TOKEN);
         }
         writeJson(file, movie);
         // Слоган, фон и логотип нужны прямо в каталоге (большие карточки) — кладём в индекс
         Object.assign(found, compact({ slogan: movie.slogan, backdrop: movie.backdrop, logo: movie.logo, ageRating: movie.ageRating, rating: movie.rating ?? found.rating }));
         writeJson(kpIndexFile, kpIndex, true);
         console.log(`  КП карточка: ${movie.name}${movie.seasons ? `, сезонов ${movie.seasons.length}` : ""}`);
      } catch (error) {
         if (error instanceof KpLimitError) {
            console.warn("  ! Кинопоиск: " + error.message);
            kpStopped = true;
         } else {
            console.warn(`  ! Кинопоиск «${title.title}»: ${error.message}`);
            break; // сеть/сервер — не тратим лимит впустую
         }
      }
   }

   // ---------- постеры: качаем к себе, чтобы не ходить на Кинопоиск ----------
   if (use.images) {
      let saved = 0;
      for (const title of draftTitles) {
         const entry = kpIndex[title.key];
         if (!entry || !/^https?:/i.test(entry.poster || "")) continue;
         try {
            if ((await savePoster(entry, { root: ROOT, fs, path })) === "downloaded") saved++;
         } catch (error) {
            console.warn("  ! " + error.message);
         }
      }
      if (saved) {
         writeJson(kpIndexFile, kpIndex, true);
         console.log(`  Постеры: скачано ${saved} → assets/posters/`);
      }
   }

   // ---------- каталог ----------
   const titles = buildCatalog({ streams, Parser, manual: streamer.legacy ? legacy.CATALOG : [], kpIndex, tagRules, who: streamer.id }).map(
      (title) => {
         const extra = kpIndex[title.key] || {};
         return compact({ ...title, slogan: extra.slogan, backdrop: extra.backdrop, logo: extra.logo, age: extra.ageRating });
      }
   );

   // Запись получает жанры того, что на ней смотрели
   const streamIndex = new Map(streams.map((s) => [s.id, s]));
   for (const title of titles) {
      const genreTags = (title.genres || []).map((g) => GENRE_LABELS[g]).filter(Boolean);
      if (!genreTags.length) continue;
      for (const w of title.watch) {
         const stream = streamIndex.get(w.s);
         if (stream) stream.tags = unique((stream.tags || []).concat(genreTags));
      }
   }

   const items = [...titles, ...streams];
   const countTag = (name) => items.filter((item) => (item.tags || []).includes(name)).length;
   const tags = tagRules
      .map((rule) => compact({ name: rule.name, group: rule.group, avatar: copyAvatar(rule.avatar), count: countTag(rule.name) }))
      .concat(
         unique(titles.flatMap((t) => (t.genres || []).map((g) => GENRE_LABELS[g]).filter(Boolean))).map((name) => ({
            name,
            group: "genre",
            count: countTag(name),
         }))
      )
      .filter((tag) => tag.count > 0);

   writeJson(streamsFile, streams);
   writeJson(path.join(dir, "catalog.json"), { titles, tags });
   console.log(`  Каталог: записей ${streams.length}, тайтлов ${titles.length}, тегов ${tags.length}`);

   // ---------- Telegram ----------
   let telegram = readJson(path.join(dir, "telegram.json"), null);
   if (use.tg && sources.telegram) {
      try {
         telegram = await fetchTelegramPosts({ channel: sources.telegram.channel });
         writeJson(path.join(dir, "telegram.json"), telegram);
         console.log(`  Telegram @${sources.telegram.channel}: постов ${telegram.posts.length}`);
      } catch (error) {
         console.warn("  ! Telegram: " + error.message);
      }
   }

   // ---------- выборы ----------
   let hasVote = false;
   if (streamer.vote && legacyConfig.vote) {
      const vote = legacyConfig.vote;
      writeJson(path.join(dir, "vote.json"), {
         question: vote.question,
         subtitle: vote.subtitle,
         channel: vote.channel,
         telegramPost: vote.telegramPost,
         candidates: vote.candidates,
         results: readJson(path.join(ROOT, "data", "vote.json"), null),
      });
      hasVote = true;
   }

   // ---------- карточка стримера ----------
   const legacyLinks = legacyConfig.links || {};
   publicStreamers.push(
      compact({
         id: streamer.id,
         name: streamer.name,
         fullName: streamer.fullName,
         handle: streamer.handle,
         aliases: streamer.aliases || [],
         site: streamer.site,
         color: streamer.color,
         ratingLetter: streamer.ratingLetter || streamer.name[0],
         about: streamer.about,
         meme: streamer.meme,
         books: streamer.books,
         blocks: streamer.blocks,
         footer: streamer.footer,
         avatar: streamer.avatar || (youtube && youtube.avatar) || (telegram && telegram.avatar) || previous.avatar || "",
         schedule: streamer.schedule || (streamer.legacy ? legacyConfig.schedule : null),
         links: streamer.links || [
            { title: "Стрим", items: legacyLinks.streams || [] },
            { title: "Донат", items: legacyLinks.donation || [] },
         ],
         channels: compact({
            vk: sources.vk && sources.vk.url,
            youtube: sources.youtube && "https://www.youtube.com/" + sources.youtube.handle,
            telegram: sources.telegram && "https://t.me/" + sources.telegram.channel,
         }),
         youtube: youtube && { id: youtube.id, title: youtube.title, avatar: youtube.avatar, subscribers: youtube.subscribers, uploads: youtube.uploads },
         has: compact({ telegram: Boolean(telegram && telegram.posts && telegram.posts.length) || undefined, vote: hasVote || undefined }),
         counts: { streams: streams.length, titles: titles.length },
         updatedAt: new Date().toISOString(),
      })
   );
}

writeJson(path.join(OUT, "streamers.json"), publicStreamers, true);

// Плейлисты (lite/data/playlists.js) и правила тегов — app собирает из них то же, что lite (lite/js/links.js)
writeJson(
   path.join(OUT, "playlists.json"),
   {
      playlists: legacy.PLAYLISTS || [],
      tags: (legacy.STREAM_TAGS || []).map((tag) => ({ name: tag.name, group: tag.group || "content", avatar: tag.avatar || "", words: tag.words || [] })),
   },
   true
);
writeJson(kpIndexFile, kpIndex, true);
console.log(`\nГотово. Запросов к Кинопоиску: ${kpRequests}. Файлы: app/public/data/`);

// ---------- помощники ----------

/*
 * Сортировка от новых к старым. У части записей VK нет даты — берём дату ближайшей
 * более новой записи того же канала (у VK номер видео растёт со временем).
 */
function sortStreams(list) {
   const vk = list
      .filter((s) => !String(s.id).startsWith("yt:"))
      .sort((a, b) => Number(String(b.id).split("_")[1]) - Number(String(a.id).split("_")[1]));
   let carry = "9999-12-31";
   for (const s of vk) {
      const date = s.date || dateFromTitle(s.title);
      if (date) carry = date;
      s._sort = date || carry;
   }
   for (const s of list) if (!s._sort) s._sort = s.date || "0000-00-00";
   const sorted = list.slice().sort((a, b) => b._sort.localeCompare(a._sort));
   for (const s of sorted) delete s._sort;
   return sorted;
}

// Аватарки персон лежат в lite/assets/people/ — копируем в app/public/people/
function copyAvatar(avatar) {
   if (!avatar) return "";
   const name = path.basename(avatar);
   return copyIfExists(path.join(ROOT, "assets", "people", name), path.join(APP, "public", "people", name)) ? "people/" + name : "";
}
