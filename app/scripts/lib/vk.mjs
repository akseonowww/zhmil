/*
 * Записи VK Видео через video.get.
 *
 * Нужен пользовательский токен с доступом video (VK_TOKEN в .env): сервисный ключ
 * приложения для video.get не подходит. Без токена используем то, что собрал
 * сборщик tools/script.js (data/streams.js).
 */
import { request, sleep, compact } from "./util.mjs";

const API = "https://api.vk.com/method/video.get";
const VERSION = "5.199";

/*
 * known — уже сохранённые записи (Map id → запись). Идём от новых к старым
 * и останавливаемся, когда встретили 50 знакомых подряд: значит, дальше всё уже есть.
 */
export async function fetchVkVideos({ owner, token, known = new Map(), maxPages = 30 }) {
   const result = [];
   let offset = 0;
   let knownInRow = 0;

   for (let page = 0; page < maxPages; page++) {
      const url =
         `${API}?owner_id=${owner}&count=200&offset=${offset}` +
         `&access_token=${encodeURIComponent(token)}&v=${VERSION}`;
      const response = await request(url);
      const json = await response.json();
      if (json.error) throw new Error(`VK: ${json.error.error_code} ${json.error.error_msg}`);

      const items = (json.response && json.response.items) || [];
      for (const item of items) {
         const video = mapVideo(item);
         result.push(video);
         knownInRow = known.has(video.id) ? knownInRow + 1 : 0;
      }

      offset += items.length;
      if (!items.length || offset >= json.response.count || knownInRow >= 50) break;
      await sleep(350); // VK: не больше 3 запросов в секунду
   }
   return result;
}

function mapVideo(item) {
   const images = (item.image || []).slice().sort((a, b) => a.width - b.width);
   const preview = images.find((img) => img.width >= 480) || images[images.length - 1];
   const hash = String(item.player || "").match(/[?&]hash=([0-9a-f]+)/);
   return compact({
      id: `${item.owner_id}_${item.id}`,
      title: item.title,
      date: item.date ? new Date(item.date * 1000).toISOString().slice(0, 10) : "",
      duration: item.duration || 0,
      image: preview ? preview.url : "",
      hash: hash ? hash[1] : "",
      description: item.description || "",
      views: item.views || 0,
   });
}
