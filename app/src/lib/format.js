// Мелкие помощники форматирования (как в lite/js/utils.js)

export function simplify(text) {
   return String(text || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^a-zа-я0-9]+/g, " ")
      .trim();
}

// 5025 → "1:23:45"
export function formatTime(seconds) {
   seconds = Math.max(0, Math.floor(seconds || 0));
   const h = Math.floor(seconds / 3600);
   const m = Math.floor((seconds % 3600) / 60);
   const s = seconds % 60;
   return (h ? h + ":" + String(m).padStart(2, "0") : String(m)) + ":" + String(s).padStart(2, "0");
}

// "1:23:45" → 5025
export function toSeconds(time) {
   if (!time) return 0;
   const parts = String(time).trim().split(":").map(Number);
   if (parts.some(Number.isNaN)) return 0;
   return parts.reduce((total, part) => total * 60 + part, 0);
}

// 26587 → "7 ч 23 мин"
export function formatDuration(seconds) {
   const h = Math.floor((seconds || 0) / 3600);
   const m = Math.floor(((seconds || 0) % 3600) / 60);
   if (!h && !m) return "";
   return (h ? h + " ч " : "") + m + " мин";
}

const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const SHORT_MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

// Даты на сайте одним видом: сначала год, день в скобках — "2026-01-06" → "2026 (6 янв)".
// { year: false } — без года: "6 янв"; { long: true } — месяц словом: "6 января" (для фраз вроде «Стрим 6 января»)
export function formatDate(date, { year = true, long = false } = {}) {
   const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
   if (!m) return "";
   const day = `${Number(m[3])} ${(long ? MONTHS : SHORT_MONTHS)[Number(m[2]) - 1]}`;
   return year ? `${m[1]} (${day})` : day;
}

/*
 * Тема записи про тайтл: «Жмиль общается с Световым, сериал Пацаны (4: 4-8), шоу Мама в 16» и «Пацаны» →
 * ["сериал Пацаны (4: 4-8)", "Жмиль общается с Световым, шоу Мама в 16"] — кусок целиком, с категорией
 * (сериал, м/ф, шоу…) и сезоном/сериями. Запятые в скобках кусок не делят. Тайтла в названии нет — null
 */
export function splitTopic(text, name) {
   const parts = [];
   let depth = 0;
   let current = "";
   for (const ch of String(text || "")) {
      if (ch === "(" || ch === "[") depth++;
      if ((ch === ")" || ch === "]") && depth) depth--;
      if (ch === "," && !depth) {
         parts.push(current.trim());
         current = "";
      } else current += ch;
   }
   if (current.trim()) parts.push(current.trim());
   const q = simplify(name);
   if (!q || !parts.length) return null;
   // Сначала кусок, где название — целиком отдельными словами, потом любой, где оно есть
   const words = (part) => ` ${simplify(part)} `;
   let at = parts.findIndex((part) => words(part).includes(` ${q} `));
   if (at < 0) at = parts.findIndex((part) => simplify(part).includes(q));
   if (at < 0) return null;
   return [parts[at], parts.filter((_, i) => i !== at).filter(Boolean).join(", ")];
}

// Месяц и год тем же видом: "2026-11" → "2026 (ноябрь)"
const MONTH_NAMES = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
export function formatMonth(date) {
   const m = String(date || "").match(/^(\d{4})-(\d{2})/);
   return m ? `${m[1]} (${MONTH_NAMES[Number(m[2]) - 1]})` : "";
}

// Дата в местном времени → "2026-12-09" (для formatDate)
export const isoDay = (date) => new Date(date).toLocaleDateString("sv-SE");

export function plural(n, one, few, many) {
   const mod10 = n % 10;
   const mod100 = n % 100;
   if (mod10 === 1 && mod100 !== 11) return one;
   if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
   return many;
}

export const count = (n, one, few, many) => `${n.toLocaleString("ru-RU")} ${plural(n, one, few, many)}`;

// Строки описания: "1:23:45 Название" → таймкод, остальное — обычный текст
export function parseTimestampLines(description) {
   return String(description || "")
      .split(/\r?\n/)
      .map((text) => {
         const match = text.match(/^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\s*(?:[-–—|]\s*)?(.+))?\s*$/);
         return match ? { seconds: toSeconds(match[1]), label: (match[2] || "").trim() } : { text: text.trim() };
      })
      .filter((line) => line.seconds !== undefined || line.text);
}

// "Жмиль Подкаст (…), х/ф Казино (19.11.2026)" → без даты в конце
export function cleanStreamTitle(title) {
   return String(title || "")
      .replace(/\s*[([]\d{1,2}\.\d{1,2}\.\d{2,4}[)\]]\s*$/, "")
      .trim();
}

export const TYPE_LABELS = {
   film: "Кино",
   series: "Сериал",
   anime: "Аниме",
   cartoon: "Мультфильм",
   animated: "Мультсериал",
   game: "Игра",
   video: "Видео",
};

export const isSeriesType = (type) => type === "series" || type === "anime" || type === "animated";

// Цвет рейтинга как на Кинопоиске
export function ratingColor(value) {
   if (value >= 7) return "#3BB33B";
   if (value >= 5) return "#8C8C8C";
   return "#FF5500";
}
