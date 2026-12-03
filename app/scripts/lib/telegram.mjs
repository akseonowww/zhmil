/*
 * Последние посты публичного Telegram-канала со страницы t.me/s/<канал>.
 * Ключ не нужен. Работает только для публичных каналов с включённым предпросмотром.
 */
import { request, compact } from "./util.mjs";

export async function fetchTelegramPosts({ channel, limit = 20 }) {
   const response = await request(`https://t.me/s/${encodeURIComponent(channel)}`, {
      headers: { "user-agent": "Mozilla/5.0 (zhmil-sync)", "accept-language": "ru" },
   });
   if (!response.ok) throw new Error(`Telegram: HTTP ${response.status}`);
   const html = await response.text();

   const title = decode(stripTags((html.match(/<div class="tgme_channel_info_header_title[^>]*>([\s\S]*?)<\/div>/) || [])[1] || ""));
   const avatar = (html.match(/<i class="tgme_page_photo_image[^"]*"[^>]*>\s*<img src="([^"]+)"/) || [])[1] || "";

   const posts = html
      .split('<div class="tgme_widget_message_wrap')
      .slice(1)
      .map(parsePost)
      .filter(Boolean)
      .reverse() // на странице старые сверху
      .slice(0, limit);

   return { channel, title, avatar, posts };
}

function parsePost(block) {
   const post = (block.match(/data-post="([^"]+)"/) || [])[1];
   if (!post) return null;
   const textHtml = (block.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/) || [])[1] || "";
   const image = (block.match(/tgme_widget_message_(?:photo_wrap|video_thumb)[^>]*background-image:url\('([^']+)'\)/) || [])[1];
   const date = (block.match(/<time datetime="([^"]+)"/) || [])[1] || "";
   const views = (block.match(/<span class="tgme_widget_message_views">([^<]+)<\/span>/) || [])[1] || "";
   const text = decode(stripTags(textHtml.replace(/<br\s*\/?>/gi, "\n"))).trim();
   if (!text && !image) return null;
   return compact({
      id: post,
      url: "https://t.me/" + post,
      date,
      text: text.length > 600 ? text.slice(0, 600).trimEnd() + "…" : text,
      image,
      views,
   });
}

function stripTags(html) {
   return String(html).replace(/<[^>]+>/g, "");
}

function decode(text) {
   return String(text)
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&");
}
