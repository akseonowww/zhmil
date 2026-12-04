/*
 * Общее для скриптов в lite/tools/: чтение .env и загрузка файлов сайта (data/*.js, js/titles.js).
 *
 *   ROOT — папка lite (в ней data/, assets/, fonts/, js/)
 *   REPO — корень репозитория (там лежат .env, app/ и lite/)
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = path.resolve(ROOT, "..");

// Путь из lite/data/streamers.js ("/lite/data/streams.js") → путь от папки lite ("data/streams.js")
export const litePath = (url) => String(url || "").replace(/^\/+/, "").replace(/^lite\//, "");

// .env: строки вида KEY=value, # — комментарий. Уже заданные переменные не перетираем.
// Ищем в корне репозитория (основное место), потом в lite/.
export function loadEnv() {
   for (const file of [path.join(REPO, ".env"), path.join(ROOT, ".env")]) {
      if (!existsSync(file)) continue;
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
         const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
         if (match && !(match[1] in process.env)) {
            process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
         }
      }
   }
   return process.env;
}

// Выполняем «браузерные» файлы сайта (пути от папки lite) и возвращаем, что они положили в window
export function loadSiteScripts(files) {
   const window = {};
   const context = vm.createContext({ window, console, URL, URLSearchParams });
   for (const file of files) {
      const full = path.join(ROOT, litePath(file));
      if (existsSync(full)) vm.runInContext(readFileSync(full, "utf8"), context, { filename: file });
   }
   return window;
}
