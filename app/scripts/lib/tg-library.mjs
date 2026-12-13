/*
 * Библиотека Telegram для сайта: эмодзи, стикеры, гифки, картинки.
 *   файлы  — app/public/tg/emoji/<id>.<webp|webm|tgs|mp4|gif|jpg|png> (+ <id>.thumb.webp — маленькая картинка)
 *   список — app/public/tg/emoji.json { updatedAt, channels, sets: { <набор>: название }, inbox, items: [...] }
 *   элемент — { id, kind: emoji|sticker|gif|image, emoji, type, src?, thumb?, set?, from?, via?: "bot", file? }
 *
 * Кто пополняет:
 *   — npm run emoji (scripts/tg-emoji.mjs): свои эмодзи из постов каналов стримеров и наборы из .env, при каждой сборке;
 *   — менеджер оформления /app/decor (только в разработке, scripts/lib/tg-dev-api.mjs): набор по ссылке,
 *     наборы из .env (TG_SETS), «Забрать из бота» — что ты переслал боту TG_TOKEN (стикеры, гифки, эмодзи, картинки).
 *
 * Наборы целиком не качаем: у каждого элемента — маленькая картинка для выбора (thumb) и file — id файла у бота.
 * Сам файл (src) скачивается, когда элемент поставили в оформление (ensureFiles) — в репозиторий попадает только нужное.
 * То, что переслал боту сам, качается сразу.
 */
import path from "node:path";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { readJson, writeJson, request, sleep } from "./util.mjs";

export const WEB_HEADERS = { "user-agent": "Mozilla/5.0 (zhmil-emoji)", "accept-language": "ru" };

// Набор из ссылки: t.me/addstickers/<имя>, t.me/addemoji/<имя>, tg://addstickers?set=<имя> или просто имя
export function setName(link) {
   const text = String(link || "").trim();
   const match = text.match(/(?:addstickers|addemoji)[/?](?:set=)?([A-Za-z0-9_]+)/) || text.match(/^([A-Za-z0-9_]{2,64})$/);
   return match ? match[1] : "";
}

// Наборы из .env: TG_SETS — ссылки или имена через запятую, пробел или с новой строки
export function envSets(env) {
   return String((env && env.TG_SETS) || "")
      .split(/[\s,;]+/)
      .map(setName)
      .filter(Boolean);
}

export function openLibrary(app) {
   const out = path.join(app, "public", "tg");
   const files = path.join(out, "emoji");
   const indexFile = path.join(out, "emoji.json");
   const index = readJson(indexFile, { items: [], channels: {} });
   index.channels = index.channels || {};
   index.sets = index.sets && !Array.isArray(index.sets) ? index.sets : {};
   const known = new Map((index.items || []).map((item) => [item.id, item]));
   const fresh = []; // id добавленных за этот запуск

   const lib = {
      index,
      known,
      fresh,
      freshItems: (from = 0) => fresh.slice(from).map((id) => known.get(id)).filter(Boolean),
      remember(item) {
         const clean = Object.fromEntries(Object.entries(item).filter(([, value]) => value !== "" && value != null));
         const had = known.has(item.id);
         known.set(item.id, { ...(known.get(item.id) || {}), ...clean });
         if (!had) fresh.push(item.id);
         return known.get(item.id);
      },
      async download(url, file) {
         mkdirSync(files, { recursive: true });
         const target = path.join(files, file);
         if (existsSync(target)) return "tg/emoji/" + file;
         const response = await request(url, { headers: WEB_HEADERS }, { timeout: 30000 });
         if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
         writeFileSync(target, Buffer.from(await response.arrayBuffer()));
         return "tg/emoji/" + file;
      },
      has: (file) => existsSync(path.join(files, file)),
      save() {
         index.items = [...known.values()];
         index.updatedAt = new Date().toISOString();
         writeJson(indexFile, index, true);
      },
   };
   return lib;
}

// Bot API: вызов метода и адрес файла
export function bot(token) {
   if (!token) throw new Error("нет TG_TOKEN в .env — токен бота от @BotFather");
   // «Too Many Requests» (429) — Telegram говорит, сколько подождать: ждём и повторяем (до 5 раз)
   const call = async (method, params = {}, attempt = 0) => {
      const response = await request(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
      const json = await response.json().catch(() => ({ ok: false, description: `HTTP ${response.status}` }));
      if (!json.ok && (json.error_code === 429 || response.status === 429) && attempt < 5) {
         await sleep(((json.parameters && json.parameters.retry_after) || 2) * 1000 + 300);
         return call(method, params, attempt + 1);
      }
      if (!json.ok) throw new Error(`${method}: ${json.description}`);
      return json.result;
   };
   const fileUrl = async (fileId) => `https://api.telegram.org/file/bot${token}/${(await call("getFile", { file_id: fileId })).file_path}`;
   return { call, fileUrl };
}

const stickerType = (sticker) => (sticker.is_video ? "webm" : sticker.is_animated ? "tgs" : "webp");
const extOf = (filePath, fallback) => {
   const ext = path.extname(String(filePath || "")).slice(1).toLowerCase();
   return ext || fallback;
};

// Маленькая картинка для выбора — качаем всегда (несколько КБ). Расширение — как у файла в Telegram (webp или jpg)
async function saveThumb(lib, api, id, thumbnail) {
   if (!thumbnail) return "";
   for (const ext of ["webp", "jpg"]) if (lib.has(`${id}.thumb.${ext}`)) return `tg/emoji/${id}.thumb.${ext}`;
   try {
      const url = await api.fileUrl(thumbnail.file_id);
      return await lib.download(url, `${id}.thumb.${extOf(url, "webp") === "jpeg" ? "jpg" : extOf(url, "webp")}`);
   } catch {
      return "";
   }
}

// Сам файл элемента (по file — id файла у бота)
async function saveFull(lib, api, item) {
   if (item.src || !item.file) return item;
   const file = `${item.id}.${item.type}`;
   const src = lib.has(file) ? `tg/emoji/${file}` : await lib.download(await api.fileUrl(item.file), file);
   return lib.remember({ ...item, src });
}

// Стикер или свой эмодзи (объект Sticker из Bot API) → элемент библиотеки
async function addSticker(lib, api, sticker, { set = sticker.set_name, full = false, from, via } = {}) {
   const id = sticker.custom_emoji_id || "s" + sticker.file_unique_id;
   const known = lib.known.get(id);
   const kind = sticker.type === "custom_emoji" || sticker.custom_emoji_id ? "emoji" : "sticker";
   const thumb = (known && known.thumb) || (await saveThumb(lib, api, id, sticker.thumbnail));
   let item = lib.remember({ id, kind, emoji: sticker.emoji || "", type: stickerType(sticker), thumb, set, from, via, file: sticker.file_id });
   // Без превью — качаем сам файл, иначе в менеджере нечего показать
   if (full || !item.thumb) item = await saveFull(lib, api, item);
   return item;
}

// По очереди, но по нескольку сразу (limit штук одновременно)
async function pool(list, limit, task) {
   let next = 0;
   const worker = async () => {
      while (next < list.length) await task(list[next++]);
   };
   await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
}

/*
 * Набор целиком: { name, title, kind, total, added, failed }. full — сразу и сами файлы (иначе только превью).
 * Уже скачанное не качается заново — повторный запуск быстрый.
 */
export async function importSet(lib, token, link, { full = false } = {}) {
   const name = setName(link);
   if (!name) throw new Error("не понял ссылку на набор — нужна t.me/addstickers/<имя> или t.me/addemoji/<имя>");
   const api = bot(token);
   let set;
   try {
      set = await api.call("getStickerSet", { name });
   } catch (error) {
      throw new Error(/STICKERSET_INVALID/i.test(error.message) ? `набора ${name} нет в Telegram — проверь ссылку` : error.message);
   }
   lib.index.sets[name] = set.title;
   let added = 0;
   const failed = [];
   await pool(set.stickers, 6, async (sticker) => {
      const id = sticker.custom_emoji_id || "s" + sticker.file_unique_id;
      const before = lib.known.get(id);
      const had = Boolean(before && (before.thumb || before.src));
      try {
         const item = await addSticker(lib, api, { ...sticker, type: set.sticker_type === "custom_emoji" ? "custom_emoji" : sticker.type }, { set: name, full });
         if (!had && (item.thumb || item.src)) added++;
         else if (!item.thumb && !item.src) throw new Error("нет картинки");
      } catch (error) {
         failed.push(id);
         // Без картинки в библиотеке штука не нужна — в выборе была бы пустая клетка
         if (!before) lib.known.delete(id);
         console.warn(`  ! ${name} / ${id}: ${error.message}`);
      }
   });
   lib.save();
   return { name, title: set.title, kind: set.sticker_type === "custom_emoji" ? "emoji" : "sticker", total: set.stickers.length, added, failed: failed.length };
}

/*
 * «Забрать из бота»: что пришло боту с прошлого раза (getUpdates) — стикеры, гифки, свои эмодзи в тексте,
 * картинки и файлы-картинки/видео. Качается сразу целиком. Возвращает { added: [...], sets: [наборы стикеров, которых нет] }.
 * Если у бота стоит webhook или его уже слушает другая программа, Telegram не отдаёт getUpdates — тогда ошибка с подсказкой.
 * Забранные сообщения Telegram у бота больше не отдаёт — поэтому бот для оформления лучше отдельный.
 */
export async function pullInbox(lib, token) {
   const api = bot(token);
   let updates;
   try {
      updates = await api.call("getUpdates", { offset: Number(lib.index.inbox) || 0, timeout: 0, allowed_updates: ["message", "channel_post"] });
   } catch (error) {
      if (/webhook/i.test(error.message)) throw new Error("у бота включён webhook — Telegram не отдаёт ему сообщения напрямую. Возьми для этого отдельного бота");
      if (/conflict/i.test(error.message)) throw new Error("этого бота сейчас слушает другая программа — возьми для оформления отдельного бота");
      throw error;
   }
   const before = lib.fresh.length;
   const sets = new Set();
   const errors = [];
   for (const update of updates) {
      const message = update.message || update.channel_post || {};
      const from = message.from && message.from.username ? "@" + message.from.username : "бот";
      try {
         if (message.sticker) {
            await addSticker(lib, api, message.sticker, { full: true, from, via: "bot" });
            if (message.sticker.set_name && !lib.index.sets[message.sticker.set_name]) sets.add(message.sticker.set_name);
         }
         const emojiIds = [...(message.entities || []), ...(message.caption_entities || [])].filter((e) => e.type === "custom_emoji").map((e) => e.custom_emoji_id);
         if (emojiIds.length) {
            for (const sticker of await api.call("getCustomEmojiStickers", { custom_emoji_ids: [...new Set(emojiIds)].slice(0, 200) })) {
               await addSticker(lib, api, { ...sticker, type: "custom_emoji" }, { full: true, from, via: "bot" });
               if (sticker.set_name && !lib.index.sets[sticker.set_name]) sets.add(sticker.set_name);
            }
         }
         // Гифка в Telegram — это mp4 без звука (animation)
         const media = message.animation || (message.document && /^(image|video)\//.test(message.document.mime_type || "") ? message.document : null);
         if (media) {
            const id = "g" + media.file_unique_id;
            const info = await api.call("getFile", { file_id: media.file_id });
            const type = extOf(info.file_path, media.mime_type === "video/mp4" ? "mp4" : "gif");
            const thumb = await saveThumb(lib, api, id, media.thumbnail);
            const src = await lib.download(`https://api.telegram.org/file/bot${token}/${info.file_path}`, `${id}.${type}`);
            lib.remember({ id, kind: /^(mp4|webm|gif)$/.test(type) ? "gif" : "image", emoji: "", type, src, thumb, from, via: "bot", file: media.file_id });
         }
         if (message.photo && message.photo.length) {
            const photo = message.photo[message.photo.length - 1];
            const small = message.photo[0];
            const id = "p" + photo.file_unique_id;
            const src = await lib.download(await api.fileUrl(photo.file_id), `${id}.jpg`);
            const thumb = small && small !== photo ? await saveThumb(lib, api, id, small) : "";
            lib.remember({ id, kind: "image", emoji: "", type: "jpg", src, thumb, from, via: "bot", file: photo.file_id });
         }
      } catch (error) {
         errors.push(error.message);
      }
      lib.index.inbox = update.update_id + 1;
   }
   lib.save();
   return { added: lib.freshItems(before), sets: [...sets], seen: updates.length, errors };
}

// Скачать целиком то, что поставили в оформление (по id «tg:<id>» или «<id>»)
export async function ensureFiles(lib, token, ids) {
   const wanted = [...new Set(ids.map((id) => String(id).replace(/^tg:/, "")))].map((id) => lib.known.get(id)).filter((item) => item && !item.src && item.file);
   if (!wanted.length) return 0;
   const api = bot(token);
   for (const item of wanted) await saveFull(lib, api, item);
   lib.save();
   return wanted.length;
}

// Для decor.json: { "tg:<id>": { id, kind, type, src, thumb, emoji } } — то, что стоит в оформлении
export function decorItems(lib, ids) {
   const items = {};
   for (const id of new Set(ids)) {
      const item = lib.known.get(String(id).replace(/^tg:/, ""));
      if (item) items["tg:" + item.id] = Object.fromEntries(Object.entries({ id: item.id, kind: item.kind || "emoji", type: item.type, src: item.src, thumb: item.thumb, emoji: item.emoji }).filter(([, v]) => v));
   }
   return items;
}
