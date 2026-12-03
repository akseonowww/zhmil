/*
 * Общие файлы репозитория (assets/, fonts/) — те же, что использует lite.
 *
 *   npm run dev   → Vite отдаёт их по адресу /__repo/… (плагин в vite.config.js)
 *   npm run build → сборка лежит в app/dist/, корень репозитория — на два уровня выше: ../../
 *
 * Если выкладываешь app/dist в другое место — задай VITE_SHARED_URL (например, "https://жмилевский.рф/").
 */
const BASE = import.meta.env.VITE_SHARED_URL || (import.meta.env.DEV ? "/__repo/" : "../../");

export const shared = (path) => BASE + String(path).replace(/^\.?\//, "");
