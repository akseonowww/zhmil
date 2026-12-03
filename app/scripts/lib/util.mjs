/*
 * Общие мелочи для sync: чтение/запись JSON, паузы, запросы с повтором.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import path from "node:path";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function readJson(file, fallback) {
   try {
      return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
   } catch (error) {
      console.warn(`  ! не прочитался ${path.basename(file)}: ${error.message}`);
      return fallback;
   }
}

// pretty: true — с отступами (для файлов, которые удобно смотреть глазами)
export function writeJson(file, data, pretty = false) {
   mkdirSync(path.dirname(file), { recursive: true });
   writeFileSync(file, JSON.stringify(data, null, pretty ? 2 : 0) + "\n");
}

export function copyIfExists(from, to) {
   if (!existsSync(from)) return false;
   mkdirSync(path.dirname(to), { recursive: true });
   copyFileSync(from, to);
   return true;
}

/*
 * fetch с таймаутом и одним повтором на сетевую ошибку или 5xx.
 * Возвращает Response — статус проверяет вызывающий код.
 */
export async function request(url, options = {}, { timeout = 20000, retries = 1 } = {}) {
   for (let attempt = 0; ; attempt++) {
      try {
         const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeout) });
         if (response.status >= 500 && attempt < retries) {
            await sleep(1500);
            continue;
         }
         return response;
      } catch (error) {
         if (attempt >= retries) throw error;
         await sleep(1500);
      }
   }
}

// Убираем пустые поля, чтобы JSON был меньше
export function compact(object) {
   const result = {};
   for (const [key, value] of Object.entries(object)) {
      if (value === undefined || value === null || value === "") continue;
      if (Array.isArray(value) && !value.length) continue;
      result[key] = value;
   }
   return result;
}

// "19.11.2026" в названии → "2026-11-19"
export function dateFromTitle(title) {
   const match = String(title || "").match(/\((\d{1,2})\.(\d{1,2})\.(\d{2,4})\)/);
   if (!match) return "";
   const year = match[3].length === 2 ? "20" + match[3] : match[3];
   return `${year}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

export function unique(list) {
   return Array.from(new Set(list));
}
