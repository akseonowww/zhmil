/*
 * Разделы только для разработки: UI-кит, «Все записи стримов», База (таблица каталога), Оформление из Telegram.
 * Видны, когда сайт запущен у себя (npm start / npm run dev — режим разработки Vite).
 * На сайте в интернете (сборка для Vercel) их нет: ссылки спрятаны, адреса ведут в каталог / «Такой страницы нет».
 * В разработке такие блоки помечены: жёлтая пунктирная рамка и плашка DEV (devMark, <DevBadge />).
 */
import { createElement } from "react";

export const DEV = Boolean(import.meta.env && import.meta.env.DEV);

// Страницы только для разработки
export const DEV_PAGES = new Set(["kit", "records", "base", "decor"]);
export const devOnly = (page) => DEV_PAGES.has(page);
export const pageAllowed = (page) => DEV || !DEV_PAGES.has(page);

const AMBER = "#ffb020";

// Пунктирная рамка «только в разработке» — для блоков и пунктов меню
export const devMark = {
   outline: `1px dashed ${AMBER}`,
   outlineOffset: "-1px",
   borderRadius: "var(--r-xs)",
};

// Плашка «DEV» рядом с подписью
export function DevBadge({ sx }) {
   return createElement(
      "span",
      {
         title: "Только в режиме разработки (npm start) — на сайте этого не видно",
         style: {
            display: "inline-flex",
            alignItems: "center",
            height: 18,
            padding: "0 6px",
            marginLeft: 8,
            borderRadius: "2px",
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: "0.08em",
            lineHeight: 1,
            color: "#111",
            background: AMBER,
            flex: "none",
            verticalAlign: "middle",
            ...sx,
         },
      },
      "DEV"
   );
}
