/*
 * Общее для скриптов в tools/: чтение .env и загрузка файлов сайта (data/*.js, lite/js/titles.js).
 */
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

// Папка сайта
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// .env: строки вида KEY=value, # — комментарий. Уже заданные переменные не перетираем
export function loadEnv() {
   const file = path.join(ROOT, ".env");
   if (existsSync(file)) {
      for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
         const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
         if (match && !(match[1] in process.env)) {
            process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
         }
      }
   }
   return process.env;
}

// Выполняем «браузерные» файлы сайта и возвращаем, что они положили в window
export function loadSiteScripts(files) {
   const window = {};
   const context = vm.createContext({ window, console, URL, URLSearchParams });
   for (const file of files) {
      const full = path.join(ROOT, file);
      if (existsSync(full)) vm.runInContext(readFileSync(full, "utf8"), context, { filename: file });
   }
   return window;
}
