#!/usr/bin/env node
/*
 * Числа из Telegram-опроса для сайта.
 *
 * Telegram не показывает этот опрос на сайтах, поэтому числа достаёт бот:
 * пересылает пост с опросом тебе в личку, читает счёт и сразу удаляет пересланное.
 *
 *   npm run vote     — один раз, пишет lite/data/vote.json (если числа поменялись)
 *
 * Ключи — в .env: TG_BOT_TOKEN, TG_CHANNEL, TG_POST_ID, TG_STASH_CHAT (см. .env.example).
 * Этой же функцией пользуются lite/tools/server.mjs (живые числа на localhost)
 * и GitHub Action (lite/tools/vote.yml → .github/workflows/vote.yml, числа на опубликованном сайте).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { ROOT, loadEnv } from "./env.mjs";

const OUT = path.join(ROOT, "data", "vote.json");

export async function readPoll(env) {
   if (!env.TG_BOT_TOKEN || !env.TG_STASH_CHAT) {
      throw new Error("нет TG_BOT_TOKEN или TG_STASH_CHAT в .env");
   }
   const call = (method, params) =>
      fetch("https://api.telegram.org/bot" + env.TG_BOT_TOKEN + "/" + method, {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify(params),
      }).then((r) => r.json());

   const forwarded = await call("forwardMessage", {
      chat_id: env.TG_STASH_CHAT,
      from_chat_id: env.TG_CHANNEL || "@zhmilGOOOOOL",
      message_id: Number(env.TG_POST_ID || 40),
      disable_notification: true,
   });
   if (!forwarded.ok) throw new Error("Telegram: " + forwarded.description);

   await call("deleteMessage", { chat_id: env.TG_STASH_CHAT, message_id: forwarded.result.message_id });

   const poll = forwarded.result.poll;
   if (!poll) throw new Error("в посте " + env.TG_POST_ID + " нет опроса");

   return {
      question: poll.question,
      total: poll.total_voter_count,
      closed: poll.is_closed,
      options: poll.options.map((o) => ({ text: o.text, votes: o.voter_count })),
      updatedAt: new Date().toISOString(),
   };
}

// Запуск напрямую: node lite/tools/vote.mjs
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
   const env = loadEnv();
   if (!env.TG_BOT_TOKEN) {
      console.log("Нет TG_BOT_TOKEN — пропускаю (см. .env.example).");
      process.exit(0);
   }
   try {
      const data = await readPoll(env);
      const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : null;
      const same = old && old.total === data.total && JSON.stringify(old.options) === JSON.stringify(data.options);
      if (same) {
         console.log("Числа не поменялись:", data.total, "голосов");
      } else {
         writeFileSync(OUT, JSON.stringify(data, null, 2) + "\n");
         console.log("Записал lite/data/vote.json:", data.options.map((o) => o.text + " " + o.votes).join(", "));
      }
   } catch (e) {
      console.error("Не получилось:", e.message);
      process.exit(1);
   }
}
