/*
 * Общие файлы из папки lite (assets/, fonts/) — те же, что использует лёгкая версия.
 * Они лежат на сайте по адресу /lite/…:
 *   npm start (в корне)  → общий сервер отдаёт /lite/ и /app/
 *   npm run dev (в app)  → Vite отдаёт /lite/ сам (плагин в vite.config.js)
 *   Vercel               → /lite/ и /app/ рядом (lite/tools/build-site.mjs)
 *
 * Если выкладываешь app отдельно — задай VITE_SHARED_URL (например, "https://жмилевский.рф/lite/").
 */
const BASE = import.meta.env.VITE_SHARED_URL || "/lite/";

export const shared = (path) => BASE + String(path).replace(/^\.?\//, "");

/*
 * Картинка из данных → адрес, который работает на любой странице (/app/cat/@Жмиль/707636 тоже):
 *   "./assets/…" (папка lite) → /lite/assets/…;  "logos/vk.svg", "people/…" (app/public) → /app/logos/…
 *   http(s)://…, /… — как есть
 */
export function publicUrl(src) {
   if (!src) return "";
   const text = String(src);
   if (/^(https?:|data:|blob:|\/)/.test(text)) return text;
   if (/^(\.\/)?(assets|fonts)\//.test(text)) return shared(text);
   return (import.meta.env.BASE_URL || "/") + text.replace(/^\.\//, "");
}
