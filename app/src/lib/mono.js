/*
 * Чёрно-белая тема (палитра «Чёрно-белая» в настройках).
 *
 *   Цвета Material (CSS-переменные :root) в ней и так серые — их считает SchemeMonochrome (lib/m3.js).
 *   Но в стилях компонентов есть и свои цвета: золото мест в аукционе, зелёная кнопка «Старт», красные «Удалить»,
 *   плашки типов, синяя кнопка в Базе… Чтобы ни один такой акцент не остался, все стили (MUI sx / styled — это Emotion)
 *   в ч/б теме идут через свой кэш Emotion: перед вставкой в страницу каждый цвет (#hex, rgb(), rgba()) заменяется
 *   серым той же яркости. Картинки и видео не трогаются — это содержимое, не интерфейс.
 *   Цвета вне стилей (атрибуты SVG, конфетти) берут grayOf() / isMono().
 */
import createCache from "@emotion/cache";

let mono = false;
export const isMono = () => mono;
export function setMono(value) {
   mono = Boolean(value);
   // Для обычного CSS (styles.css): :root[data-mono] …
   if (typeof document !== "undefined") document.documentElement.toggleAttribute("data-mono", mono);
}

// Серый той же яркости (относительная яркость sRGB): красный → тёмно-серый, золото → светло-серый
function grayHex(r, g, b) {
   const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
   return y;
}
const toHex = (n) => n.toString(16).padStart(2, "0");

// Любая запись цвета → серая; не цвет — как есть
export function grayOf(value) {
   if (!mono || typeof value !== "string") return value;
   return grayText(value);
}

// Все #hex, rgb(), rgba() в тексте CSS → серые
export function grayText(css) {
   return css
      .replace(/(^|[\s:,(])#([0-9a-fA-F]{3,8})\b/g, (match, before, hex) => {
         if (![3, 4, 6, 8].includes(hex.length)) return match;
         const full = hex.length <= 4 ? hex.split("").map((c) => c + c).join("") : hex;
         const y = toHex(grayHex(parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)));
         return `${before}#${y}${y}${y}${full.length === 8 ? full.slice(6) : ""}`;
      })
      .replace(/rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)\s*(?:[,/]\s*([\d.]+%?))?\s*\)/g, (match, r, g, b, a) => {
         const y = grayHex(Number(r), Number(g), Number(b));
         return a !== undefined ? `rgba(${y}, ${y}, ${y}, ${a})` : `rgb(${y}, ${y}, ${y})`;
      });
}

// Обычный кэш Emotion (свой ключ, чтобы не спорить с кэшем по умолчанию) и ч/б: свой префикс классов —
// при переключении стили вставляются заново, уже серыми
let normalCache = null;
export function normalEmotionCache() {
   return normalCache || (normalCache = createCache({ key: "zm" }));
}
let monoCache = null;
export function monoEmotionCache() {
   if (monoCache) return monoCache;
   monoCache = createCache({ key: "zmono" });
   const insert = monoCache.insert;
   monoCache.insert = (selector, serialized, sheet, shouldCache) => insert(selector, { ...serialized, styles: grayText(serialized.styles) }, sheet, shouldCache);
   return monoCache;
}
