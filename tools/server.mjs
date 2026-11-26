#!/usr/bin/env node
/*
 * Сайт на твоём компьютере: http://localhost:8080
 *
 *   node tools/server.mjs
 *
 * Зачем: если открыть index.html двойным кликом (как файл), VK пишет «Видео недоступно»,
 * а через этот сервер страница работает как настоящий сайт.
 * Заодно отдаёт /api/vote — живые числа из Telegram-опроса (ключи из .env),
 * сайт сам их подхватит. Порт меняется в .env (PORT).
 */
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { ROOT, loadEnv } from "./env.mjs";
import { readPoll } from "./vote.mjs";

const env = loadEnv();
const PORT = Number(env.PORT) || 8080;
const VOTE_CACHE_MS = 30 * 1000;

const TYPES = {
   ".html": "text/html; charset=utf-8",
   ".css": "text/css; charset=utf-8",
   ".js": "text/javascript; charset=utf-8",
   ".mjs": "text/javascript; charset=utf-8",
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
   ".ico": "image/x-icon",
};

let vote = null; // { time, body, status }

const server = http.createServer(async (req, res) => {
   const url = new URL(req.url, "http://localhost");

   if (url.pathname === "/api/vote") return sendVote(res);

   // Файлы сайта; наружу из папки не выпускаем, .env не отдаём
   let file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
   const inside = file === ROOT || file.startsWith(ROOT + path.sep);
   if (!inside || path.basename(file).startsWith(".env")) {
      res.writeHead(403).end();
      return;
   }
   try {
      if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
      res.end(body);
   } catch (e) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Нет такого файла");
   }
});

async function sendVote(res) {
   if (!vote || Date.now() - vote.time > VOTE_CACHE_MS) {
      try {
         vote = { time: Date.now(), status: 200, body: JSON.stringify(await readPoll(env)) };
      } catch (e) {
         vote = { time: Date.now(), status: 502, body: JSON.stringify({ error: e.message }) };
      }
   }
   res.writeHead(vote.status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
   res.end(vote.body);
}

server.listen(PORT, () => {
   console.log("Сайт: http://localhost:" + PORT);
   console.log(env.TG_BOT_TOKEN ? "Числа голосования: /api/vote" : "Числа голосования выключены — нет TG_BOT_TOKEN в .env");
});
