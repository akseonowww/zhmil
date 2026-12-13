import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// Менеджер оформления /app/decor: эмодзи, стикеры и гифки Telegram (только при разработке, токен бота остаётся здесь)
import { decorApi } from "./scripts/lib/tg-dev-api.mjs";

// Папка app и рядом — lite: в ней общие assets/, fonts/, data/ и схема адресов js/links.js
const APP = path.dirname(fileURLToPath(import.meta.url));
const LITE = path.resolve(APP, "..", "lite");

const TYPES = {
   ".html": "text/html; charset=utf-8",
   ".css": "text/css; charset=utf-8",
   ".js": "text/javascript; charset=utf-8",
   ".json": "application/json; charset=utf-8",
   ".svg": "image/svg+xml",
   ".png": "image/png",
   ".jpg": "image/jpeg",
   ".jpeg": "image/jpeg",
   ".gif": "image/gif",
   ".webp": "image/webp",
   ".mp4": "video/mp4",
   ".ttf": "font/ttf",
   ".otf": "font/otf",
   ".woff2": "font/woff2",
};

/*
 * npm run dev в папке app: отдаём лёгкую версию и общие файлы по адресу /lite/… (как на сайте),
 * чтобы картинки и шрифты (src/lib/shared.js) работали и без общего сервера.
 * Через npm start в корне /lite/ отдаёт общий сервер (lite/tools/server.mjs), а Vite — только /app/.
 */
function liteFiles() {
   return {
      name: "lite-files",
      configureServer(server) {
         server.middlewares.use("/lite/", (req, res, next) => {
            let relative = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
            if (!relative || relative.endsWith("/")) relative += "index.html";
            if (relative.split("/").some((part) => part.startsWith(".")) || /^(tools|tests)\//.test(relative)) return next();
            const file = path.join(LITE, relative);
            if (!file.startsWith(LITE) || !existsSync(file) || statSync(file).isDirectory()) return next();
            res.setHeader("Content-Type", TYPES[path.extname(file).toLowerCase()] || "application/octet-stream");
            res.setHeader("Cache-Control", "no-cache");
            createReadStream(file).pipe(res);
         });
      },
   };
}

export default defineConfig({
   // Адреса без # (/app/cat/@Жмиль/707636), поэтому пути к файлам — от корня сайта.
   // npm run dev в папке app → http://localhost:5173/app/
   base: "/app/",
   plugins: [react(), liteFiles(), decorApi({ app: APP })],
   server: {
      // Чтобы открыть сайт с телефона в той же Wi-Fi сети: адрес Network из консоли
      host: true,
      port: 5173,
      // src/lib/links.js подключает ../lite/js/links.js — разрешаем Vite читать папку lite
      fs: { allow: [APP, LITE] },
      // Данные (public/data) пересобираются после правок — без полной перезагрузки страницы: app перечитывает их сам (reloadData)
      watch: { ignored: ["**/public/data/**", "**/public/tg/**"] },
   },
   build: {
      outDir: "dist",
      emptyOutDir: true,
      // Браузеры не старше ~2023 года — меньше полифиллов, меньше код
      target: "es2022",
      chunkSizeWarningLimit: 700,
   },
});
