/*
 * Итоги голосования для сайта Жмилевский.РФ — Cloudflare Worker.
 *
 * Зачем: Telegram не показывает этот опрос на сайтах («Please open Telegram to view this post»),
 * поэтому числа достаёт бот: пересылает пост с опросом себе, читает счёт и сразу удаляет пересланное.
 * Сайт раз в полминуты спрашивает у воркера свежие числа.
 *
 * Настройка (один раз, ~10 минут):
 *   1. Бот. В Telegram открой @BotFather → /newbot → получишь токен вида 123456:ABC...
 *   2. Добавь бота администратором в канал @zhmilGOOOOOL (права можно выключить все).
 *   3. Напиши своему боту /start — пересылать он будет тебе в личку (и тут же удалять).
 *      Свой числовой id узнай у @userinfobot.
 *   4. Cloudflare (бесплатно): dash.cloudflare.com → Workers & Pages → Create → Create Worker →
 *      Deploy → Edit code → вставь этот файл целиком → Deploy.
 *   5. В воркере: Settings → Variables and Secrets → добавь:
 *        BOT_TOKEN  — токен бота (тип Secret)
 *        CHANNEL    — @zhmilGOOOOOL
 *        POST_ID    — номер поста с опросом (сейчас 40)
 *        STASH_CHAT — твой числовой id из шага 3
 *   6. Открой адрес воркера (https://….workers.dev) — должен показаться JSON с числами.
 *      Этот адрес вставь в lite/data/config.js → vote.resultsUrl.
 *
 * Новый опрос — поменяй POST_ID в воркере и telegramPost в lite/data/config.js.
 */

const CACHE_SECONDS = 30; // не чаще раза в 30 секунд ходим в Telegram

let last = null; // { time, body }

export default {
   async fetch(request, env) {
      if (request.method === "OPTIONS") return new Response(null, { headers: headers() });

      if (last && Date.now() - last.time < CACHE_SECONDS * 1000) {
         return new Response(last.body, { headers: headers() });
      }

      try {
         const body = JSON.stringify(await readPoll(env));
         last = { time: Date.now(), body };
         return new Response(body, { headers: headers() });
      } catch (e) {
         return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: headers() });
      }
   },
};

async function readPoll(env) {
   const call = (method, params) =>
      fetch("https://api.telegram.org/bot" + env.BOT_TOKEN + "/" + method, {
         method: "POST",
         headers: { "Content-Type": "application/json" },
         body: JSON.stringify(params),
      }).then((r) => r.json());

   const forwarded = await call("forwardMessage", {
      chat_id: env.STASH_CHAT,
      from_chat_id: env.CHANNEL,
      message_id: Number(env.POST_ID),
      disable_notification: true,
   });
   if (!forwarded.ok) throw new Error("Telegram: " + forwarded.description);

   await call("deleteMessage", { chat_id: env.STASH_CHAT, message_id: forwarded.result.message_id });

   const poll = forwarded.result.poll;
   if (!poll) throw new Error("В посте " + env.POST_ID + " нет опроса");

   return {
      question: poll.question,
      total: poll.total_voter_count,
      closed: poll.is_closed,
      options: poll.options.map((o) => ({ text: o.text, votes: o.voter_count })),
      updatedAt: new Date().toISOString(),
   };
}

function headers() {
   return {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Cache-Control": "public, max-age=" + CACHE_SECONDS,
   };
}
