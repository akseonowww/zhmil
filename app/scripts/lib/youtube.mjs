/*
 * Видео YouTube-канала через YouTube Data API v3 (YT_API_KEY в .env).
 * Ключ: console.cloud.google.com → APIs & Services → YouTube Data API v3 → Credentials → API key.
 * Суточная квота 10 000 единиц; один запуск тратит примерно 2 + 2 × (страниц по 50 видео).
 */
import { request, compact } from "./util.mjs";

const API = "https://www.googleapis.com/youtube/v3";

async function get(pathname, params, key) {
   const url = `${API}/${pathname}?` + new URLSearchParams({ ...params, key });
   const response = await request(url);
   const json = await response.json();
   if (json.error) throw new Error(`YouTube: ${json.error.code} ${json.error.message}`);
   return json;
}

// Канал по @handle: название, аватарка и плейлист «все загрузки»
export async function fetchYoutubeChannel({ handle, key }) {
   const json = await get("channels", { part: "snippet,contentDetails,statistics", forHandle: handle }, key);
   const channel = (json.items || [])[0];
   if (!channel) throw new Error(`YouTube: канал ${handle} не найден`);
   const thumbs = channel.snippet.thumbnails || {};
   return {
      id: channel.id,
      title: channel.snippet.title,
      avatar: (thumbs.high || thumbs.medium || thumbs.default || {}).url || "",
      subscribers: Number(channel.statistics && channel.statistics.subscriberCount) || 0,
      uploads: channel.contentDetails.relatedPlaylists.uploads,
   };
}

/*
 * Последние видео канала. known — Set уже сохранённых id: дошли до знакомого — дальше не листаем.
 */
export async function fetchYoutubeVideos({ uploads, key, known = new Set(), maxPages = 4 }) {
   const items = [];
   let pageToken = "";
   for (let page = 0; page < maxPages; page++) {
      const json = await get(
         "playlistItems",
         { part: "snippet,contentDetails", playlistId: uploads, maxResults: 50, ...(pageToken && { pageToken }) },
         key
      );
      const batch = json.items || [];
      items.push(...batch);
      pageToken = json.nextPageToken;
      if (!pageToken || batch.some((item) => known.has("yt:" + item.contentDetails.videoId))) break;
   }

   // Длительность и «это был стрим» — отдельным запросом, по 50 id за раз
   const details = new Map();
   for (let i = 0; i < items.length; i += 50) {
      const ids = items.slice(i, i + 50).map((item) => item.contentDetails.videoId);
      const json = await get("videos", { part: "contentDetails,liveStreamingDetails", id: ids.join(",") }, key);
      for (const video of json.items || []) details.set(video.id, video);
   }

   return items
      .filter((item) => item.snippet.title !== "Private video" && item.snippet.title !== "Deleted video")
      .map((item) => {
         const id = item.contentDetails.videoId;
         const extra = details.get(id) || {};
         const thumbs = item.snippet.thumbnails || {};
         const live = extra.liveStreamingDetails;
         return compact({
            id: "yt:" + id,
            title: item.snippet.title,
            date: String((live && live.actualStartTime) || item.contentDetails.videoPublishedAt || "").slice(0, 10),
            duration: parseIsoDuration(extra.contentDetails && extra.contentDetails.duration),
            image: (thumbs.maxres || thumbs.standard || thumbs.high || thumbs.medium || {}).url || "",
            description: item.snippet.description || "",
            live: live ? true : undefined,
         });
      });
}

// "PT1H2M3S" → 3723
export function parseIsoDuration(text) {
   const match = String(text || "").match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
   if (!match) return 0;
   const [, d, h, m, s] = match.map((part) => Number(part) || 0);
   return d * 86400 + h * 3600 + m * 60 + s;
}
