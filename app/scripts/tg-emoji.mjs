#!/usr/bin/env node
/*
 * Эмодзи, стикеры и гифки Telegram — к себе, в app/public/tg/: сайт показывает их без Telegram
 * (заставка «Вы смотрите это на…», лого и узоры жанров, разделов, плейлистов, фон аукциона).
 *
 *   npm run emoji                  (в папке app; из корня репозитория: npm run emoji --prefix app)
 *   node scripts/tg-emoji.mjs --pages 30
 *
 * Что скачивается:
 *   1. Свои эмодзи (custom emoji) из постов публичных каналов стримеров — sources.telegram.channel
 *      в streamers.config.mjs. Страницы t.me/s/<канал> (≈ 20 постов на страницу; --pages — сколько страниц назад
 *      смотреть в первый раз, по умолчанию 10; дальше — только новые посты), файлы — через t.me/i/emoji/<id>.json.
 *      Ключ не нужен.
 *   2. Наборы стримеров целиком (вместе с файлами) — sources.telegram.emojiSets: ["имя"] у стримера.
 *   3. Наборы для оформления — TG_SETS в .env (ссылки t.me/addstickers/… или t.me/addemoji/… через запятую):
 *      только превью, сам файл — когда штуку поставили в оформление.
 *   4. Файлы всего, что стоит в оформлении (public/data/decor.json), если их ещё нет.
 *   Для 2–4 нужен токен бота TG_TOKEN в .env (бот создаётся у @BotFather, токен вида 123456:ABC…).
 *   То, что переслал боту, забирает менеджер оформления /app/decor (кнопка «Забрать из бота»), не этот скрипт.
 *
 * Скачанное не качается заново и не удаляется, даже если пост удалили, — всё копится:
 *   app/public/tg/emoji/<id>.webp | .webm | .tgs | .mp4 | .jpg  (+ <id>.thumb.webp — маленькая картинка)
 *   app/public/tg/emoji.json — список (формат — в scripts/lib/tg-library.mjs)
 *
 * Запускается и при сборке сайта (lite/tools/build-site.mjs) — то есть при каждом пуше на Vercel.
 * Нет интернета или Telegram не ответил — пишет предупреждение и выходит без ошибки (сборка не падает).
 */
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readJson, writeJson, request, sleep, unique } from "./lib/util.mjs";
import { openLibrary, importSet, ensureFiles, envSets, decorItems, WEB_HEADERS } from "./lib/tg-library.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LITE = path.resolve(APP, "..", "lite");

const args = process.argv.slice(2);
const option = (name) => {
   const at = args.indexOf("--" + name);
   return at === -1 ? null : args[at + 1];
};
const PAGES = Math.max(1, Number(option("pages")) || 10);

const { loadEnv } = await import(pathToFileURL(path.join(LITE, "tools", "env.mjs")).href);
const env = loadEnv();
const streamers = (await import(pathToFileURL(path.join(APP, "streamers.config.mjs")).href)).default.filter((s) => s.enabled !== false);

const lib = openLibrary(APP);
const { index, known } = lib;

try {
   // 1. Эмодзи из постов каналов
   try {
   for (const streamer of streamers) {
      const telegram = streamer.sources && streamer.sources.telegram;
      if (!telegram || !telegram.channel) continue;
      const found = await channelEmoji(telegram.channel);
      const fresh = [...found].filter(([id]) => !known.has(id) || !known.get(id).src);
      console.log(`Telegram @${telegram.channel}: эмодзи в постах ${found.size}, новых ${fresh.length}`);
      for (const [id, alt] of fresh) {
         try {
            await saveFromWeb(id, alt, telegram.channel);
         } catch (error) {
            console.warn(`  ! эмодзи ${id}: ${error.message}`);
         }
      }
   }
   } finally {
      lib.save();
   }

   // 2–4. Через бота
   const streamerSets = unique(streamers.flatMap((s) => (s.sources && s.sources.telegram && s.sources.telegram.emojiSets) || []));
   const decorSets = envSets(env).filter((name) => !streamerSets.includes(name));
   const decor = readJson(path.join(APP, "public", "data", "decor.json"), {});
   const decorIds = Object.entries(decor)
      .filter(([key]) => key !== "updatedAt" && key !== "items")
      .flatMap(([key, group]) => (key === "auction" ? [group] : Object.values(group || {})))
      .flatMap((entry) => [entry && entry.logo, ...((entry && entry.bg) || [])])
      .filter(Boolean);
   if (!env.TG_TOKEN) {
      if (streamerSets.length || decorSets.length) console.log(`Наборы (${[...streamerSets, ...decorSets].join(", ")}) пропущены: нет TG_TOKEN в .env`);
   } else {
      for (const [name, full] of [...streamerSets.map((n) => [n, true]), ...decorSets.map((n) => [n, false])]) {
         try {
            const result = await importSet(openLibrary(APP), env.TG_TOKEN, name, { full });
            console.log(`Набор ${name} (${result.title}): ${result.total}, новых ${result.added}`);
         } catch (error) {
            console.warn(`  ! набор ${name}: ${error.message}`);
         }
      }
      const got = await ensureFiles(openLibrary(APP), env.TG_TOKEN, decorIds).catch((error) => console.warn("  ! файлы оформления:", error.message) || 0);
      if (got) {
         // В decor.json — штуки с новыми файлами
         writeJson(path.join(APP, "public", "data", "decor.json"), { ...decor, items: decorItems(openLibrary(APP), decorIds) }, true);
         console.log(`Оформление: докачано файлов ${got}`);
      }
   }
} catch (error) {
   console.warn("! Эмодзи Telegram скачались не все:", error.message);
} finally {
   const total = openLibrary(APP).known.size;
   console.log(`Telegram: в библиотеке ${total}, новых за запуск ${lib.fresh.length} (эмодзи каналов) → app/public/tg/`);
}

// Все свои эмодзи из постов канала: Map(id → обычный эмодзи-подсказка). Листаем назад до уже просмотренного поста
async function channelEmoji(channel) {
   const found = new Map();
   const seen = Number(index.channels[channel]) || 0;
   let before = null;
   let newest = seen;
   for (let page = 0; page < (seen ? 100 : PAGES); page++) {
      const url = `https://t.me/s/${encodeURIComponent(channel)}` + (before ? `?before=${before}` : "");
      const response = await request(url, { headers: WEB_HEADERS });
      if (!response.ok) throw new Error(`t.me/s/${channel}: HTTP ${response.status}`);
      const html = await response.text();
      for (const match of html.matchAll(/<tg-emoji emoji-id="(\d+)">([\s\S]*?)<\/tg-emoji>/g)) {
         if (!found.has(match[1])) found.set(match[1], (match[2].match(/<b>([^<]*)<\/b>/) || [])[1] || "");
      }
      const posts = [...html.matchAll(/data-post="[^"/]+\/(\d+)"/g)].map((m) => Number(m[1]));
      if (!posts.length) break;
      newest = Math.max(newest, ...posts);
      const oldest = Math.min(...posts);
      if (oldest <= seen || oldest <= 1 || (before && oldest >= before)) break;
      before = oldest;
      await sleep(400);
   }
   index.channels[channel] = newest;
   return found;
}

// Файл эмодзи по id — без ключа, как его берёт сама страница t.me: t.me/i/emoji/<id>.json → { type, emoji, thumb }
async function saveFromWeb(id, alt, channel) {
   const response = await request(`https://t.me/i/emoji/${id}.json`, { headers: WEB_HEADERS });
   if (!response.ok) return console.warn(`  ! эмодзи ${id}: HTTP ${response.status}`);
   const info = await response.json();
   const type = ["webp", "webm", "tgs"].includes(info.type) ? info.type : "webp";
   if (!info.emoji) return console.warn(`  ! эмодзи ${id}: нет файла`);
   const src = await lib.download(info.emoji, `${id}.${type}`);
   const thumb = info.thumb ? await lib.download(info.thumb, `${id}.thumb.webp`).catch(() => "") : "";
   lib.remember({ id, kind: "emoji", emoji: alt, type, src, thumb, from: "@" + channel });
   await sleep(150);
}
