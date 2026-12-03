import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Корень репозитория: рядом лежат общие assets/ и fonts/ (их же использует lite)
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TYPES = {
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
 * В режиме npm run dev отдаём общие файлы по адресу /__repo/assets/…, /__repo/fonts/…
 * В сборке они не копируются: app/dist ссылается на ../../assets (см. src/lib/shared.js).
 */
function repoFiles() {
   return {
      name: "repo-files",
      configureServer(server) {
         server.middlewares.use("/__repo/", (req, res, next) => {
            const relative = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
            if (!/^(assets|fonts)\//.test(relative)) return next();
            const file = path.join(REPO, relative);
            if (!file.startsWith(REPO) || !existsSync(file) || statSync(file).isDirectory()) return next();
            res.setHeader("Content-Type", TYPES[path.extname(file).toLowerCase()] || "application/octet-stream");
            res.setHeader("Cache-Control", "max-age=3600");
            createReadStream(file).pipe(res);
         });
      },
   };
}

/*
 * index.html в этой папке — исходник. Если открыть /app/ как обычные файлы (Live Server),
 * Vite там нет, поэтому в файле есть маленький скрипт, который отправляет на собранную версию в ./dist/.
 * На Vercel по адресу /app/ сразу лежит сборка (tools/build-site.mjs), и этот скрипт не нужен.
 * Когда страницу обрабатывает сам Vite (npm run dev / npm run build), этот скрипт вырезается.
 */
function stripStaticRedirect() {
   return {
      name: "strip-static-redirect",
      transformIndexHtml(html) {
         return html.replace(/<!-- static-redirect -->[\s\S]*?<!-- \/static-redirect -->/, "");
      },
   };
}

export default defineConfig({
   // Относительные пути: сборка работает и в /app/dist/, и в любой другой папке
   base: "./",
   plugins: [react(), repoFiles(), stripStaticRedirect()],
   server: {
      // Чтобы открыть сайт с телефона в той же Wi-Fi сети: адрес Network из консоли
      host: true,
      port: 5173,
   },
   build: {
      outDir: "dist",
      emptyOutDir: true,
      // Браузеры не старше ~2023 года — меньше полифиллов, меньше код
      target: "es2022",
      chunkSizeWarningLimit: 700,
   },
});
