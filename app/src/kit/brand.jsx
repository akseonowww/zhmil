/*
 * Значки площадок — Кинопоиск, Telegram, VK, YouTube (src/assets/icons, из папки icons в корне репозитория).
 * Рисуются маской в цвет текста — по умолчанию моно-белые, без фирменных цветов.
 *   <BrandIcon name="vk" size={18} />   brandOf("https://vkvideo.ru/…") → "vk"
 */
import Box from "@mui/material/Box";
import kp from "../assets/icons/kp.svg";
import tg from "../assets/icons/tg.svg";
import vk from "../assets/icons/vk.svg";
import yt from "../assets/icons/yt.svg";

const ICONS = { kp, tg, vk, yt };

export function BrandIcon({ name, size = 18, sx }) {
   const url = ICONS[name];
   if (!url) return null;
   const mask = `url("${url}") center / contain no-repeat`;
   return <Box component="span" aria-hidden sx={{ display: "inline-block", flex: "none", width: size, height: size, bgcolor: "currentColor", mask, WebkitMask: mask, ...sx }} />;
}

// Какая площадка у ссылки или ключа значка: vk, yt, tg, kp (или null)
export function brandOf(text) {
   const s = String(text || "").toLowerCase();
   if (ICONS[s]) return s;
   if (/vk\.com|vkvideo|vk\.ru|^vk/.test(s)) return "vk";
   if (/youtu/.test(s)) return "yt";
   if (/t\.me|telegram/.test(s)) return "tg";
   if (/kinopoisk|^kp/.test(s)) return "kp";
   return null;
}
