/*
 * Выборы на главной: бюллетень как на настоящих выборах.
 * Человек ставит галочку и «опускает бюллетень в урну» — открывается опрос в Telegram,
 * где голос и засчитывается (один аккаунт — один голос).
 * Кандидаты, канал и ссылка на опрос — data/config.js → vote.
 * Числа: Telegram не показывает такой опрос на сайтах, поэтому их достаёт бот —
 * tools/vote.mjs (ключи в .env), а сайт показывает полоску и заливку строк бюллетеня.
 */
(function () {
   const root = document.getElementById("vote");
   if (!root) return;

   const config = (window.SITE_CONFIG && window.SITE_CONFIG.vote) || {};
   const candidates = config.candidates || [];
   const post = parseTelegramPost(config.telegramPost);
   const channel = String(config.channel || "").trim();
   const channelName = channel.replace(/^https?:\/\/(t\.me|telegram\.me)\//, "@");
   const voteUrl = post ? "https://t.me/" + post : channel;

   const ballot = root.querySelector("[data-ballot]");
   const list = root.querySelector("[data-candidates]");
   const actions = root.querySelector("[data-actions]");
   const castBtn = root.querySelector("[data-cast]");
   const note = root.querySelector("[data-note]");
   const done = root.querySelector("[data-done]");
   const doneText = root.querySelector("[data-done-text]");

   let choice = null;

   // ---------- Бюллетень ----------

   root.querySelector("[data-number]").textContent =
      "№ " + String(Math.floor(1000000 + Math.random() * 9000000));
   root.querySelector("[data-subtitle]").textContent = config.subtitle || "";
   root.querySelector("[data-question]").textContent = config.question || "";
   root.querySelector("[data-rules]").textContent =
      "Поставьте любой знак в пустом квадрате справа от фамилии только одного кандидата, " +
      "в пользу которого сделан выбор." +
      (channelName ? " Голос засчитывается в опросе Telegram-канала " + channelName + "." : "");

   list.innerHTML = candidates
      .map((c, i) => {
         const photo = c.photo
            ? '<img src="' + escapeHtml(c.photo) + '" alt="" />'
            : escapeHtml((c.surname || "?").charAt(0));
         return (
            '<button class="candidate" type="button" role="radio" aria-checked="false" data-index="' + i + '">' +
            '<span class="candidate__photo">' + photo + "</span>" +
            '<span class="candidate__text">' +
            '<span class="candidate__surname">' + escapeHtml(c.surname || "") + "</span>" +
            (c.name ? '<span class="candidate__name">' + escapeHtml(c.name) + "</span>" : "") +
            (c.about ? '<span class="candidate__about">' + escapeHtml(c.about) + "</span>" : "") +
            "</span>" +
            '<span class="candidate__pct"></span>' +
            '<span class="candidate__box">' +
            '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M9 27 C14 31 18 36 21 42 C27 28 35 17 46 8" /></svg>' +
            "</span>" +
            "</button>"
         );
      })
      .join("");

   list.addEventListener("click", (e) => {
      const row = e.target.closest(".candidate");
      if (row) choose(Number(row.dataset.index));
   });

   function choose(index) {
      choice = index;
      list.querySelectorAll(".candidate").forEach((row) =>
         row.setAttribute("aria-checked", String(Number(row.dataset.index) === index))
      );
      ballot.classList.add("has-choice");
      renderActions();
   }

   // ---------- Кнопка «Опустить в урну» ----------

   function renderActions() {
      castBtn.classList.toggle("is-disabled", !voteUrl || choice === null);
      if (!voteUrl) {
         castBtn.removeAttribute("href");
         castBtn.textContent = "Скоро";
         note.textContent = "Голосование скоро начнётся";
         return;
      }
      castBtn.href = voteUrl;
      castBtn.textContent = "Опустить в урну";
      if (choice === null) {
         note.textContent = "Отметь кандидата в бюллетене";
      } else if (post) {
         note.textContent = "Откроется опрос в " + channelName + ": один аккаунт — один голос";
      } else {
         note.textContent = "Опрос скоро появится в канале " + channelName;
      }
   }

   // Ссылка сама откроет Telegram в новой вкладке, а мы показываем, как бюллетень уходит в урну
   castBtn.addEventListener("click", () => {
      if (choice === null || !voteUrl) return;
      const name = candidates[choice].surname || "";
      ballot.classList.add("is-cast");
      actions.hidden = true;
      setTimeout(() => {
         ballot.hidden = true;
         doneText.textContent = post
            ? "Чтобы голос засчитался, нажми «" + name + "» в опросе Telegram."
            : "Опрос скоро появится в канале " + channelName + " — подпишись, чтобы не пропустить.";
         root.querySelector("[data-again]").href = voteUrl;
         root.querySelector("[data-again]").textContent = post ? "Открыть опрос" : "Открыть канал";
         done.hidden = false;
      }, 900);
   });

   root.querySelector("[data-reset]").addEventListener("click", () => {
      choice = null;
      ballot.classList.remove("is-cast", "has-choice");
      list.querySelectorAll(".candidate").forEach((row) => row.setAttribute("aria-checked", "false"));
      ballot.hidden = false;
      actions.hidden = false;
      done.hidden = true;
      renderActions();
   });

   renderActions();

   // ---------- Числа: полоска «кто за кого» и заливка строк в бюллетене ----------
   // Откуда берём (первое, что ответило):
   //   vote.resultsUrl из config — если задан свой адрес;
   //   /api/vote — живые числа, когда сайт открыт через node tools/server.mjs;
   //   data/vote.json — его обновляет tools/vote.mjs (или GitHub Action раз в 10 минут).

   const tug = root.querySelector("[data-tug]");
   const RESULTS_EVERY = 30 * 1000;
   const sources = [config.resultsUrl, location.protocol.startsWith("http") ? "/api/vote" : "", "./data/vote.json"].filter(
      Boolean
   );
   const COLORS = ["#fe0000", "#064fda", "#ffd700", "#00a651"];

   loadResults();
   setInterval(loadResults, RESULTS_EVERY);

   async function loadResults() {
      for (const url of sources.slice()) {
         try {
            const response = await fetch(url, { cache: "no-store" });
            if (!response.ok) {
               // этот источник тут не работает — больше не спрашиваем
               if (url !== "./data/vote.json") sources.splice(sources.indexOf(url), 1);
               continue;
            }
            const data = await response.json();
            if (data && Array.isArray(data.options)) return renderResults(data);
         } catch (e) {
            // этот источник молчит — пробуем следующий
         }
      }
   }

   function renderResults(data) {
      const total = data.total || data.options.reduce((n, o) => n + (o.votes || 0), 0);

      // Кандидаты из бюллетеня в их порядке + их голоса из опроса
      const rows = candidates.map((candidate, i) => {
         const option = data.options.find((o, j) => findCandidate(o.text, j) === candidate) || { votes: 0 };
         const votes = option.votes || 0;
         return { candidate, index: i, votes, pct: total ? (votes / total) * 100 : 0 };
      });

      // Заливка строк бюллетеня и проценты рядом с квадратом
      rows.forEach((row) => {
         const el = list.querySelector('.candidate[data-index="' + row.index + '"]');
         if (!el) return;
         el.style.setProperty("--pct", row.pct.toFixed(2) + "%");
         el.style.setProperty("--tint", COLORS[row.index % COLORS.length] + "24");
         el.querySelector(".candidate__pct").textContent = formatPct(row.pct);
      });
      ballot.classList.add("has-results");

      // Полоска: слева первый кандидат, справа второй
      const time = new Date(data.updatedAt || Date.now()).toLocaleTimeString("ru-RU", {
         hour: "2-digit",
         minute: "2-digit",
      });
      tug.innerHTML =
         '<div class="tug__head">' +
         rows
            .map(
               (row) =>
                  '<div class="tug__side" style="--color:' + COLORS[row.index % COLORS.length] + '">' +
                  '<span class="tug__name">' + escapeHtml(row.candidate.short || row.candidate.surname) + "</span>" +
                  '<span class="tug__pct">' + formatPct(row.pct) + "</span>" +
                  '<span class="tug__votes">' + row.votes.toLocaleString("ru-RU") + " " + votesWord(row.votes) + "</span>" +
                  "</div>"
            )
            .join("") +
         "</div>" +
         '<div class="tug__bar">' +
         rows
            .map(
               (row) =>
                  '<span class="tug__fill" style="width:' + row.pct.toFixed(2) + "%;background:" +
                  COLORS[row.index % COLORS.length] + '"></span>'
            )
            .join("") +
         "</div>" +
         '<div class="tug__meta">' +
         (data.closed ? "Голосование окончено · " : "") +
         "Проголосовало " + total.toLocaleString("ru-RU") + " · обновлено в " + time +
         "</div>";
      tug.hidden = false;
   }

   function formatPct(pct) {
      return pct.toFixed(1).replace(".", ",") + "%";
   }

   // Вариант опроса → кандидат из бюллетеня: по фамилии или короткому имени, иначе по порядку
   function findCandidate(text, index) {
      const clean = String(text).toLowerCase().replace(/ё/g, "е");
      const has = (word) => word && clean.includes(String(word).toLowerCase().replace(/ё/g, "е"));
      return candidates.find((c) => has(c.surname) || has(c.short)) || candidates[index];
   }

   function votesWord(n) {
      const mod10 = n % 10;
      const mod100 = n % 100;
      if (mod10 === 1 && mod100 !== 11) return "голос";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "голоса";
      return "голосов";
   }

   // ---------- Помощники ----------

   // "https://t.me/channel/123" → "channel/123"
   function parseTelegramPost(link) {
      const match = String(link || "")
         .trim()
         .match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/(?:s\/)?(\w+\/\d+)/i);
      return match ? match[1] : null;
   }

   function escapeHtml(text) {
      return String(text)
         .replace(/&/g, "&amp;")
         .replace(/</g, "&lt;")
         .replace(/>/g, "&gt;")
         .replace(/"/g, "&quot;");
   }
})();
