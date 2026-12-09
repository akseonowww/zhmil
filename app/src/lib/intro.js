/*
 * Данные заставки перед просмотром (components/IntroReel.jsx):
 *   introInfo({ title, piece, streamer, kp }) → { streamer, title, kind, date, source, extra, age, warnings, agent }
 * Предупреждения — из колонки «Предупреждения» Google Таблицы, возраст — с Кинопоиска,
 * мат по умолчанию и список иностранных агентов — src/data/warnings.js.
 */
import CONFIG, { WARNINGS } from "../data/warnings.js";
import Sheet from "./sheet.js";
import { formatDate, formatTime, TYPE_LABELS } from "./format.js";

const AGENT_TEXT = (name) =>
   name
      ? `Данное сообщение (материал) создано и (или) распространено иностранным агентом ${name} либо касается деятельности иностранного агента ${name}`
      : "Данное сообщение (материал) создано и (или) распространено иностранным агентом либо касается деятельности иностранного агента";

const KIND = { film: "на фильм", series: "на сериал", anime: "на аниме", cartoon: "на мультфильм", animated: "на мультсериал", game: "игры", video: "на видео" };

// Где лежит кусок: площадка записи (VK Видео / YouTube) и ник
export function mainSourceOf(stream, streamer) {
   const yt = String(stream.id).startsWith("yt:") || stream.platform === "youtube";
   return { icon: yt ? "yt" : "vk", name: yt ? "YouTube" : "VK Видео", who: (streamer && (yt ? streamer.handle : streamer.vk)) || (streamer && streamer.name) || "" };
}

function warningsOf(text, isReaction) {
   const lower = String(text || "").toLowerCase();
   const found = WARNINGS.filter((w) => w.id !== "иноагент" && (w.words.some((word) => lower.includes(word)) || (isReaction && (CONFIG.defaults || []).includes(w.id))));
   return found.map((w) => ({ id: w.id, label: w.label, note: w.note || "" }));
}

// «иноагент: Иванов Иван» в ячейке, или совпадение источника со списком из data/warnings.js
function agentOf(text, haystack) {
   const lower = String(text || "").toLowerCase();
   const named = String(text || "").match(/(?:иноагент|иностранный агент|иностранное лицо)\s*[:—-]\s*([^,;]+)/i);
   if (named) return { name: named[1].trim(), text: AGENT_TEXT(named[1].trim()) };
   for (const agent of CONFIG.foreignAgents || []) {
      const words = [].concat(agent.match || []).map((w) => String(w).toLowerCase()).filter(Boolean);
      if (words.some((w) => haystack.includes(w))) return { name: agent.name || "", text: agent.text || AGENT_TEXT(agent.name || "") };
   }
   if (/иноагент|иностранный агент|иностранное лицо/.test(lower)) return { name: "", text: AGENT_TEXT("") };
   return null;
}

export function introInfo({ title, piece, stream, streamer, kp }) {
   const s = (piece && piece.stream) || stream;
   if (!s) return null;
   const start = piece ? piece.start : 0;
   const end = piece ? piece.end : 0;
   const eps = piece && piece.episodes && piece.episodes.length ? Sheet.formatEpisodes(piece.season, piece.episodes) : "";
   const sources = (piece && piece.sources) || [];
   const haystack = [s.id, streamer && streamer.name, streamer && streamer.handle, ...sources.map((x) => (typeof x === "string" ? x : [x.url, x.name, x.who].join(" ")))]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
   const warnText = (piece && piece.warn) || "";
   const age = kp && kp.ageRating != null ? kp.ageRating : title && title.age != null ? title.age : null;
   return {
      streamer: streamer ? streamer.name : "",
      title: title ? title.title : s.shortTitle || s.title,
      kind: title ? KIND[title.type] || "" : "",
      typeLabel: title ? TYPE_LABELS[title.type] || "" : "Запись стрима",
      date: s.date ? formatDate(s.date) : "",
      source: mainSourceOf(s, streamer),
      extra: [eps && (piece.season ? "" : "серии ") + eps.replace(/^(\d+):/, "$1 сезон:"), (start || end) && `${start ? formatTime(start) : "0:00"}${end ? "–" + formatTime(end) : ""}`].filter(Boolean).join(" · "),
      age,
      warnings: warningsOf(warnText, true),
      agent: agentOf(warnText, haystack),
   };
}

// Заставка — только у куска с таймкодами (С / По из таблицы): иначе это просто запись целиком
export const hasTimecodes = (piece) => Boolean(piece && (piece.start || piece.end));
