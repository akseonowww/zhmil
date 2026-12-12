/*
 * Жмилевский.РФ · сборщик VK Видео — часть расширения, работает внутри страниц vkvideo.ru.
 *
 * Сбор запускается из окна расширения: оно открывает «Все видео» канала с меткой #zhmil=update, #zhmil=full
 * или #zhmil=test. Скрипт встраивается раньше кода VK, поэтому ловит и первую порцию видео (её VK присылает
 * при загрузке страницы), и все следующие, пока листает.
 * «Тест» берёт только первые порции (около 40 видео), ничего не запоминает и показывает на странице,
 * что именно попадёт в streams.js: дату, название, длительность, хэш, описание и таймкоды каждого видео.
 * Скрипт сам ничего у VK не запрашивает: он листает вкладку «Все видео» и читает ответы,
 * которые VK и так присылает странице (по 20 видео, сразу с описанием и таймкодами).
 *
 * Если страница сбросится посреди сбора (перезагрузка, Chrome выгрузил вкладку), скрипт
 * загрузится снова вместе с ней и продолжит сам — до 5 раз подряд. Собранное не теряется:
 * оно сохраняется в хранилище расширения каждые несколько порций (через bridge.js — сам этот скрипт
 * работает в мире страницы и chrome.storage не видит).
 *
 * Что попадает в streams.js про каждую запись:
 *   id, title, date (ГГГГ-ММ-ДД), duration (сек), image, hash (для плеера на сайте),
 *   original    — название как на VK, если title переименован (руками или «К одному стилю» в окне «База»);
 *   description — как есть, с таймкодами;
 *   chapters    — [[начало, конец, "название", "что"?], …] в секундах: конец главы = начало следующей,
 *                 у последней — конец записи. Если таймкоды поправлены в «Базе» — свои, сборщик их не трогает;
 *   quality     — лучшее качество, которое есть у видео на VK (1080 = FullHD; 0 — видео нет, эфир не записался);
 *   live        — запись эфира: "postlive" (есть запись) или "failed" (не записалась); у загруженных видео нет;
 *   start, end  — начало и конец эфира по Москве («2026-09-29T14:15:23+03:00»); у загруженных видео start — время загрузки;
 *   kinds       — свои категории частей названия из «Базы»: { "еретик": "кино" }.
 *   paid        — видео по подписке VK Donut: цена в ₽/мес (или true, если цену VK не показал).
 * Клипы и эфир, который идёт прямо сейчас, пропускаются.
 * Платные видео (VK Donut) лежат в отдельном разделе канала: после «Все видео» сборщик проходит и его (…/donut).
 * Их видно, только если в VK выполнен вход; без входа раздел пустой — сборщик просто идёт дальше.
 * Ещё сборщик запоминает канал (лого, название, id, сколько видео на VK) — его видно в «Базе».
 *
 * На странице одного видео (vkvideo.ru/video-…) над плеером справа вверху — плитки 44×44:
 *   [база]  есть ли это видео в базе (зелёная — есть, серая — нет);
 *   [6 ТК]  сколько таймкодов в базе (оранжевая рамка — на VK описание новее, чем в базе);
 *   [⟳]     взять описание с таймкодами с VK и обновить базу (одна кнопка);
 *   [JSON]  скачать всю базу канала файлом streams.json.
 * База — та же, что у сборщика и окна «База», так что «Обновить» и «Всё» видят эти правки.
 * Окно расширения на странице видео показывает тот же статус и умеет то же обновление.
 *
 * Названия: в базе всегда есть original — как на VK. Если название переименовали (руками в окне «База»
 * или кнопкой «К одному стилю»), сборщик его не трогает, пока на VK не поменяют исходное.
 */
(() => {
   if (window.__zhmilCollector) return;
   window.__zhmilCollector = true;

   const Titles = window.ZhmilTitles || { normalize: (title) => title }; // titles.js — подключается перед этим файлом
   const JOB_KEY = "__job"; // текущий сбор — чтобы продолжить после сброса страницы
   const RESUME_WITHIN = 10 * 60 * 1000; // продолжаем, только если сбор шёл последние 10 минут
   const MAX_RESUMES = 5; // столько раз подряд продолжаем после сброса, потом сохраняем что есть
   const SCROLL_PAUSE = 1500; // мс между прокрутками
   const FIRST_PAGE_TIMEOUT = 15000; // мс ждём первую порцию видео после перехода на «Все видео»
   const IDLE_SECONDS_TO_STOP = 60; // столько секунд без новых видео на открытой вкладке — застряли
   const NUDGE_AFTER_SECONDS = 6; // VK медлит — подталкиваем прокрутку
   const SAME_PAGES_TO_STOP = 2; // «Обновить»: столько порций подряд без изменений — дальше всё уже есть
   const SAVE_EVERY_PAGES = 5; // как часто сохранять собранное по ходу
   const TEST_PAGES = 2; // «Тест»: столько порций по 20 видео
   const MAX_DESCRIPTION = 3000;
   const owners = new Map(); // "-170567511" → { id, name, photo, screen, members } — из ответов VK (groups/profiles)

   // ---------- Перехват ответов VK: ставим сразу, до кода самой страницы ----------
   // Первую порцию «Все видео» VK присылает при загрузке (catalog.getVideo), следующие — при прокрутке
   // (catalog.getSection). Пока сбор не начался, ответы на странице канала копятся в early
   let onResponse = null;
   const early = [];
   const originalFetch = window.fetch;
   window.fetch = function (input) {
      const promise = originalFetch.apply(this, arguments);
      const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
      if (/\/method\/catalog\.(getVideo|getSection)\b/.test(url) && (onResponse || (channelHandle() && early.length < 10))) {
         promise
            .then((response) => response.clone().json())
            .then((json) => {
               rememberOwners(json);
               if (onResponse) onResponse(json);
               else early.push(json);
            })
            .catch(() => {});
      }
      // Страница видео: VK присылает само видео — с описанием, таймкодами, хэшем, обложкой и файлами (качество).
      // groups.getById — канал: название, лого
      if (/\/method\/(video\.getByIds|groups\.getById)\b/.test(url)) {
         promise
            .then((response) => response.clone().json())
            .then((json) => {
               rememberOwners(json);
               if (/getByIds/.test(url)) rememberVideos(json);
            })
            .catch(() => {});
      }
      return promise;
   };

   // Метка запуска из окна расширения: #zhmil=update, #zhmil=full или #zhmil=test
   const trigger = (location.hash.match(/zhmil=(update|full|test)/) || [])[1];
   if (trigger) history.replaceState(history.state, "", location.pathname + location.search);

   // Страница видео — плитки над плеером
   whenReady(() => {
      watchVideoPage();
      setInterval(watchVideoPage, 1000);
   });

   whenReady(async () => {
      const handle = channelHandle();
      if (!handle) return;
      let job = await dbGet(JOB_KEY);
      if (trigger) {
         job = { handle, mode: trigger, resumes: 0, reached: 0, updatedAt: Date.now() };
      } else if (job && job.handle === handle && (job.mode !== "test" || job.navigating) && Date.now() - job.updatedAt < RESUME_WITHIN) {
         // Сами открыли «Все видео» — продолжаем; страница сбросилась посреди сбора — тоже, но считаем попытки
         if (job.navigating) job.navigating = false;
         else job.resumes = (job.resumes || 0) + 1;
      } else {
         return;
      }
      job.updatedAt = Date.now();
      await dbPut(JOB_KEY, job);
      run(job);
   });

   // ================= Сбор =================

   async function run(job) {
      const handle = job.handle;
      const mode = job.mode;
      const panel = createPanel(handle);
      const lightStyle = addLightStyle();

      const collected = new Map(); // id → запись
      const changedIds = new Set(); // новые или изменившиеся с прошлого сбора
      const withChapters = new Set();
      let saved = { complete: false, streams: {} };
      let total = 0;
      let lastError = null;
      let lastPageAt = Date.now();
      let owner = null;
      let pages = 0;
      let hasMore = true;
      let samePagesInRow = 0;
      let stopped = false;
      let saving = Promise.resolve();
      let sectionEmpty = false; // раздел пустой (например, «VK Донат» без входа в VK)
      let donutPrice = 0; // цена подписки VK Donut с карточек на странице
      const section = job.section === "donut" ? "donut" : "all"; // «Все видео», потом платные
      const sectionName = section === "donut" ? "платные (VK Донат)" : "«Все видео»";

      try {
         readTotal();
         saved = (await dbGet(handle)) || saved;
         if (!saved.streams) saved = { complete: false, streams: {} };
         const known = Object.keys(saved.streams).length;
         panel.onStop(() => (stopped = true));

         // Страница сбрасывается снова и снова — не мучаем её, отдаём то, что уже собрано
         const giveUp = job.resumes > MAX_RESUMES;
         panel.status(
            (job.resumes
               ? "Страница сбросилась — продолжаю (попытка " + job.resumes + " из " + MAX_RESUMES + ")."
               : mode === "test"
                  ? "Тест: беру первые " + TEST_PAGES * 20 + " видео и покажу, что сохранится."
                  : mode === "full"
                  ? "Собираю всё заново."
                  : saved.complete
                     ? "Обновляю (уже знаю " + known + " видео)."
                     : known
                        ? "Обновляю — прошлый сбор не дошёл до конца, пройду весь канал."
                        : "Обновляю — в этом браузере ещё не собирал, пройду весь канал.") + "\nОткрываю " + sectionName + "…"
         );

         // ---------- Сбор идёт на вкладке «Все видео», потом — «VK Донат» ----------
         const sectionPath = "/" + handle + "/" + section;
         if (!giveUp && currentPath() !== sectionPath) {
            // Открываем её — страница загрузится заново, и сбор продолжится сам
            job.navigating = true;
            job.updatedAt = Date.now();
            await dbPut(JOB_KEY, job);
            panel.status("Открываю " + sectionName + "…");
            location.assign(sectionPath);
            return;
         }
         if (!giveUp) {
            onResponse = (json) => (json && json.error ? onApiError(json.error) : onSection(json));
            early.splice(0).forEach(onResponse);
            const waitUntil = Date.now() + FIRST_PAGE_TIMEOUT;
            while (!pages && !sectionEmpty && Date.now() < waitUntil) await sleep(300);
            if (!pages && section === "donut") sectionEmpty = true; // платных нет или нет входа в VK — не страшно
            else if (!pages) throw new Error("VK не прислал список видео. Обнови страницу (F5) — сбор продолжится — или запусти его ещё раз.");
         }

         // ---------- Листаем, пока VK присылает новые порции ----------
         let lastPages = pages;
         let idleSince = Date.now();
         let hiddenWarned = false;
         let stalled = false;
         let caughtUp = false; // «Обновить» дошло до записей, которые уже есть и не менялись
         while (!giveUp && !stopped && hasMore && !sectionEmpty) {
            if (mode === "test" && pages >= TEST_PAGES) break;
            if (mode === "update" && saved.complete && samePagesInRow >= SAME_PAGES_TO_STOP) {
               caughtUp = true;
               break;
            }
            if (pages !== lastPages) {
               lastPages = pages;
               idleSince = Date.now();
               hiddenWarned = false;
            }
            // Вкладка в фоне: VK может перестать подгружать видео — это не зависание, ждём возвращения
            const inBackground = document.hidden;
            if (inBackground) {
               idleSince = Date.now();
               if (!hiddenWarned && Date.now() - lastPageAt > 5000) {
                  console.warn("[zhmil] Вкладка VK в фоне — если сбор встал, вернись на неё, он продолжится.");
                  hiddenWarned = true;
               }
            }
            const idleSeconds = (Date.now() - idleSince) / 1000;
            if (idleSeconds >= IDLE_SECONDS_TO_STOP) {
               stalled = true;
               break;
            }
            if (idleSeconds >= NUDGE_AFTER_SECONDS) nudge();
            else scrollDown();
            markPaidFromPage();
            await sleep(SCROLL_PAUSE);
            panel.status(
               progressText() +
                  (job.resumes && collected.size < job.reached
                     ? "\nДогоняю место, где страница сбросилась (" + job.reached + ")…"
                     : "") +
                  (inBackground ? "\nВкладка в фоне — если сбор встал, вернись на неё." : "") +
                  (idleSeconds >= NUDGE_AFTER_SECONDS
                     ? "\nVK медлит, жду ещё " + Math.round(IDLE_SECONDS_TO_STOP - idleSeconds) + " с" +
                       (lastError ? " (VK: " + lastError.error_msg + ")" : "")
                     : "") +
                  "\nМожно остановить — сохраню то, что есть."
            );
         }
         await sleep(800); // последний ответ мог ещё не дочитаться
         onResponse = null;
         await saving;

         // ---------- «Тест»: ничего не запоминаем, показываем, что попадёт в файл ----------
         if (mode === "test") {
            await dbDelete(JOB_KEY);
            const sample = [...collected.values()];
            console.log("[zhmil] Тест: так эти " + sample.length + " видео попадут в streams.js");
            console.table(
               sample.map((s) => ({
                  дата: s.date,
                  название: s.title,
                  начало: s.ts ? mskIso(s.ts).replace("T", " ").slice(0, 19) : "",
                  длительность: clock(s.duration),
                  качество: qualityLabel(s.quality),
                  хэш: s.hash ? "есть" : "нет",
                  обложка: s.image ? "есть" : "нет",
                  описание: s.description.length + " симв.",
                  таймкодов: s.chapters.length,
               }))
            );
            console.log("[zhmil] Полностью (раскрой стрелкой):", sample);
            panel.remove();
            showReport(handle, sample, total, () => download("streams-test.js", buildFile(handle, sample)));
            return;
         }

         // ---------- «Все видео» готово — дальше платные (VK Донат) ----------
         markPaidFromPage();
         const reachedEnd = !giveUp && !hasMore;
         if (section === "all" && !stopped && !giveUp) {
            await writeChannel(reachedEnd && mode === "full", saved.complete || reachedEnd || caughtUp);
            job.section = "donut";
            job.navigating = true;
            job.resumes = 0;
            job.reached = 0;
            job.allChanged = changedIds.size;
            job.allStalled = stalled;
            job.updatedAt = Date.now();
            await dbPut(JOB_KEY, job);
            panel.status("«Все видео» собраны (" + collected.size + "). Теперь платные — VK Донат…");
            location.assign("/" + handle + "/donut");
            return;
         }

         // ---------- Собираем файл ----------
         const result = await writeChannel(section === "all" && reachedEnd && mode === "full", section === "all" ? saved.complete || reachedEnd || caughtUp : saved.complete);
         const streams = Object.values(result.streams).sort((a, b) => (b.ts || 0) - (a.ts || 0));
         const cacheSaved = result.ok;
         await dbDelete(JOB_KEY);

         const text = buildFile(handle, streams);
         download("streams.js", text);

         const chaptersCount = streams.filter((s) => s.chapters.length).length;
         const paidCount = streams.filter((s) => s.paid).length;
         const summary = "Готово: " + streams.length + (total ? " из " + total : "") + " видео, с таймкодами — " + chaptersCount + (paidCount ? ", платных — " + paidCount : "") + ".";
         console.log("[zhmil] " + summary);
         panel.done(
            summary + "\n" +
               (reachedEnd && total > streams.length ? "Разница со счётчиком канала — клипы и идущий эфир, их сборщик пропускает.\n" : "") +
               (Object.keys(saved.streams).length && !job.resumes ? "Новых или изменившихся с прошлого раза: " + ((job.allChanged || 0) + changedIds.size) + ".\n" : "") +
               (section === "donut" && sectionEmpty ? "Платных видео не нашлось — если они есть, войди в VK в этом браузере и обнови ещё раз.\n" : "") +
               (stalled
                  ? "VK перестал присылать видео" + (lastError ? " (ответ VK: " + lastError.error_msg + ")" : "") +
                    ". Если на странице проверка «Вы не робот» — пройди её. Собранное сохранено — нажми «Обновить» ещё раз.\n"
                  : "") +
               (stopped ? "Остановлено вручную, собранное сохранено.\n" : "") +
               (giveUp
                  ? "Страница сбрасывалась " + MAX_RESUMES + " раз подряд — отдаю то, что успел собрать. " +
                    "Нажми «Обновить» в окне расширения, чтобы докачать остальное.\n"
                  : "") +
               (cacheSaved ? "" : "Браузер не дал сохранить результат — в следующий раз сбор пройдёт весь канал.\n") +
               "Файл streams.js скачан — положи его в lite/data/ (или в lite/data/streamers/<id>/ для другого стримера).",
            text,
            buildJson(streams)
         );
      } catch (error) {
         onResponse = null;
         await dbDelete(JOB_KEY);
         panel.done("Не получилось: " + (error.message || error));
         console.error("[zhmil]", error);
      } finally {
         onResponse = null;
         lightStyle.remove();
      }

      // ---------- Разбор ответов VK ----------

      // Порция «Все видео»: catalog.getSection — { section, videos }, catalog.getVideo — { catalog: { sections }, videos }.
      // Свой раздел узнаём по адресу …/@канал/all (рекомендации и другие вкладки пропускаем)
      function onSection(json) {
         const response = json && json.response;
         if (!response) return;
         const part = response.section || (response.catalog && (response.catalog.sections || []).find((s) => isSectionUrl(s.url) && (s.blocks || []).length));
         if (!part || !isSectionUrl(part.url)) return;
         const videos = (response.videos || []).filter(isRecording);
         if (!owner) {
            if (!videos.length) {
               if (!part.next_from) sectionEmpty = true; // «Видео пока нет»
               return;
            }
            owner = mostCommonOwner(videos);
         }

         pages++;
         lastPageAt = Date.now();
         lastError = null;
         hasMore = Boolean(part.next_from);
         readDonutPrice();

         let changed = false;
         videos.forEach((video) => {
            if (String(video.owner_id) !== owner) return;
            const fresh = toStream(video);
            if (section === "donut") fresh.paid = donutPrice || fresh.paid || true; // всё в разделе «VK Донат» — по подписке
            const stream = applyUser(saved.streams[fresh.id], fresh, saved.style);
            if (!sameStream(saved.streams[stream.id], stream)) {
               changed = true;
               changedIds.add(stream.id);
            }
            collected.set(stream.id, stream);
            if (stream.chapters.length) withChapters.add(stream.id);
            else withChapters.delete(stream.id);
         });
         samePagesInRow = changed ? 0 : samePagesInRow + 1;
         readTotal();
         console.log("[zhmil] " + progressText());
         if (mode !== "test" && pages % SAVE_EVERY_PAGES === 0) saving = saving.then(saveProgress);
      }

      // Записываем собранное в базу канала. Читаем её заново: пока шёл сбор, в окне «База» могли переименовать видео
      async function writeChannel(reset, complete) {
         const latest = (await dbGet(handle)) || {};
         const before = latest.streams || saved.streams || {};
         const streams = reset ? {} : Object.assign({}, before);
         collected.forEach((stream, id) => (streams[id] = applyUser(before[id], Object.assign({}, stream), latest.style)));
         readTotal();
         // Канал: лого, название, id, сколько видео на VK, подписка VK Donut — для «Базы»
         const channel = Object.assign(
            {},
            latest.channel,
            owner ? owners.get(owner) || { id: Number(owner) } : {},
            total ? { total } : {},
            donutPrice ? { donut: { price: donutPrice, url: "https://vkvideo.ru/" + handle + "/donut" } } : {},
            { handle, updatedAt: Date.now() }
         );
         const ok = await dbPut(handle, Object.assign({}, latest, { complete: Boolean(complete), streams, channel }));
         return { ok, streams };
      }

      // Сохраняем по ходу: если страница сбросится, начнём не с нуля
      async function saveProgress() {
         await writeChannel(false, saved.complete);
         job.reached = Math.max(job.reached || 0, collected.size);
         job.updatedAt = Date.now();
         await dbPut(JOB_KEY, job);
      }

      function isSectionUrl(url) {
         try {
            return decodeURIComponent(new URL(url, location.href).pathname).replace(/\/$/, "") === "/" + handle + "/" + section;
         } catch (e) {
            return false;
         }
      }

      // Цена подписки с плашки на карточке: aria-label «100 рублей в месяц», текст «По подписке за 100 ₽/мес»
      function readDonutPrice() {
         const badge = document.querySelector('[data-testid="video_card_donut_badge"]');
         const text = badge ? (badge.getAttribute("aria-label") || "") + " " + badge.textContent : "";
         const n = Number((text.match(/(\d[\d\s]*)\s*(?:руб|₽)/) || [])[1] || 0);
         if (n) donutPrice = Number(String(n).replace(/\s/g, ""));
      }

      // Платные в «Все видео» (если VK их там показывает): плашка «По подписке» на карточке → по названию
      function markPaidFromPage() {
         readDonutPrice();
         document.querySelectorAll('[data-testid="video_card_donut_badge"]').forEach((badge) => {
            const card = badge.closest('[data-testid="catalog_item_video"], [data-testid="grid-item"]');
            const titleEl = card && card.querySelector('[data-testid="video_card_title"] [title]');
            const title = titleEl ? clean(titleEl.getAttribute("title")) : "";
            if (!title) return;
            collected.forEach((stream) => {
               if ((stream.original || stream.title) !== title || stream.paid) return;
               stream.paid = donutPrice || true;
               changedIds.add(stream.id);
            });
         });
      }

      function onApiError(error) {
         lastError = { error_code: error.error_code, error_msg: error.error_msg || "ошибка " + error.error_code };
         console.warn("[zhmil] VK ответил ошибкой " + lastError.error_code + ": " + lastError.error_msg);
      }

      // Счётчик на странице канала: «2 262 видео»
      function readTotal() {
         const el = document.querySelector('[data-testid="community_video_count"]');
         const n = el ? Number(el.textContent.replace(/\D/g, "")) : 0;
         if (n > total) total = n;
      }

      function progressText() {
         const count = collected.size;
         if (section === "donut") return "Платные (VK Донат): собрано " + count + (donutPrice ? ", подписка " + donutPrice + " ₽/мес" : "");
         return (
            "Собрано " + count +
            (total ? " из " + total + " (" + Math.min(100, Math.round((count / total) * 100)) + "%)" : "") +
            ", с таймкодами — " + withChapters.size
         );
      }
   }

   // ================= Записи =================

   // Записи эфиров и обычные видео; клипы и идущий эфир — нет
   function isRecording(video) {
      return video && video.type === "video" && video.id && video.owner_id;
   }

   function toStream(video) {
      const title = clean(video.title);
      const description = clean(video.description, true).slice(0, MAX_DESCRIPTION);
      const duration = Number(video.duration) || 0;
      const chapters = chaptersFromEpisodes(video.episodes, duration);
      return {
         id: video.owner_id + "_" + video.id,
         title,
         original: title,
         date: dateFromTitle(title) || dateFromUnix(video.date),
         duration,
         image: pickImage(video.image),
         hash: (String(video.player || "").match(/[?&]hash=(\w+)/) || [])[1] || "",
         description,
         chapters: chapters.length ? chapters : chaptersFromText(description, duration),
         quality: videoQuality(video),
         live: String(video.live_status || ""),
         paid: paidFromVideo(video),
         ts: Number(video.date) || 0, // у эфира — время начала, у загруженного видео — время загрузки; в файл идёт как start
      };
   }

   // Лучшее качество из файлов плеера VK: mp4_1080 → 1080. Только failover_host — видео нет (эфир не записался) → 0.
   // Файлов в ответе нет — null: качество неизвестно, плеер возьмёт FullHD
   function videoQuality(video) {
      const files = video && video.files;
      if (!files || typeof files !== "object") return null;
      const mp4 = Object.keys(files)
         .map((key) => Number((key.match(/^mp4_(\d+)$/) || [])[1]))
         .filter(Boolean);
      if (mp4.length) return Math.max.apply(null, mp4);
      if (files.hls || files.dash_sep || files.hls_fmp4 || files.dash_uni || files.hls_ondemand) {
         const w = Number(video.width) || 0;
         const h = Number(video.height) || 0;
         return w && h ? Math.min(w, h) : 1080;
      }
      return 0;
   }

   // Платное видео (VK Donut) по полям ответа VK — если они там есть: что-то про donut или ограничение «для донов».
   // Цена — если VK её прислал; иначе true (цену возьмём с плашки на странице)
   function paidFromVideo(video) {
      if (!video) return null;
      const donutKeys = Object.keys(video).filter((key) => /donut/i.test(key) && video[key] && !(typeof video[key] === "object" && !Object.keys(video[key]).length));
      const restriction = video.restriction ? JSON.stringify(video.restriction) : "";
      if (!donutKeys.length && !/donut|дон|подписк/i.test(restriction)) return null;
      const found = JSON.stringify(donutKeys.map((key) => video[key])).match(/"(?:price|amount)"\s*:\s*"?(\d+)/);
      return found ? Number(found[1]) : true;
   }

   // Канал из ответов VK: groups (сообщества) и profiles (люди)
   function rememberOwners(json) {
      const r = json && json.response;
      if (!r) return;
      const groups = Array.isArray(r) ? r : r.groups || [];
      groups.forEach((g) => {
         if (!g || !g.id || !g.name) return;
         owners.set(String(-Math.abs(g.id)), { id: -Math.abs(g.id), name: g.name, photo: g.photo_200 || g.photo_100 || "", screen: g.screen_name || "", members: Number(g.members_count) || 0 });
      });
      (Array.isArray(r) ? [] : r.profiles || []).forEach((p) => {
         if (!p || !p.id || !p.first_name) return;
         owners.set(String(p.id), { id: p.id, name: [p.first_name, p.last_name].filter(Boolean).join(" "), photo: p.photo_200 || p.photo_100 || "", screen: p.screen_name || "", members: 0 });
      });
   }

   // VK присылает таймкоды уже разобранными: [{ time: 3826, text: "Аукцион" }, …]
   function chaptersFromEpisodes(episodes, duration) {
      return withEnds(
         (episodes || []).map((episode) => [Math.round(Number(episode.time) || 0), clean(episode.text)]),
         duration
      );
   }

   // Запасной вариант, если VK таймкоды не разобрал: строки вида «1:23:45 Название»
   function chaptersFromText(description, duration) {
      const list = [];
      String(description || "")
         .split("\n")
         .forEach((line) => {
            const m = line.match(/^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–—:]?\s*(.+)$/);
            if (m) list.push([(Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]), clean(m[4])]);
         });
      return withEnds(list, duration);
   }

   // [[начало, "название"]] → [[начало, конец, "название"]], по порядку и без повторов
   function withEnds(list, duration) {
      const sorted = list
         .filter(([start, text]) => text && start >= 0 && (!duration || start < duration))
         .sort((a, b) => a[0] - b[0])
         .filter((item, i, arr) => i === 0 || item[0] !== arr[i - 1][0]);
      return sorted.map(([start, text], i) => [start, i + 1 < sorted.length ? sorted[i + 1][0] : duration, text]);
   }

   function pickImage(images) {
      const list = (images || []).filter((image) => image && image.url).sort((a, b) => a.width - b.width);
      const good = list.find((image) => image.width >= 480);
      return (good || list[list.length - 1] || {}).url || "";
   }

   // Название записи: переименованное раньше (руками или «К одному стилю») оставляем, пока на VK то же исходное.
   // Новое — как на VK, а если для канала включён один стиль — сразу приводим к нему
   function applyTitle(old, fresh, style) {
      const raw = fresh.original || fresh.title;
      const oldRaw = old ? old.original || old.title : null;
      fresh.original = raw;
      delete fresh.renamed;
      if (old && oldRaw === raw && old.title && (old.title !== raw || old.renamed === "manual")) {
         fresh.title = old.title;
         if (old.renamed) fresh.renamed = old.renamed; // "manual" — руками, "style" — «К одному стилю»
      } else if (style && Titles.normalize(raw, fresh.date) !== raw) {
         fresh.title = Titles.normalize(raw, fresh.date);
         fresh.renamed = "style";
      } else fresh.title = raw;
      return fresh;
   }

   // Всё, что поправлено в «Базе», переживает сбор: название (applyTitle), свои таймкоды, категории частей.
   // Свои таймкоды остаются, пока их не вернут «Как на VK»; таймкоды с VK лежат рядом — в vkChapters
   function applyUser(old, fresh, style) {
      applyTitle(old, fresh, style);
      const vk = fresh.chaptersEdited ? fresh.vkChapters || [] : fresh.chapters || [];
      delete fresh.vkChapters;
      delete fresh.chaptersEdited;
      if (old && old.chaptersEdited) {
         fresh.chapters = old.chapters || [];
         fresh.vkChapters = vk;
         fresh.chaptersEdited = true;
      } else fresh.chapters = vk;
      if (old && old.kinds && Object.keys(old.kinds).length) fresh.kinds = old.kinds;
      else delete fresh.kinds;
      if (!fresh.paid && old && old.paid) fresh.paid = old.paid; // платное узнаём в разделе «VK Донат» — не теряем в «Все видео»
      return fresh;
   }

   // Таймкоды с VK (свои не считаются — они меняются только в «Базе»)
   function vkChaptersOf(stream) {
      return (stream.chaptersEdited ? stream.vkChapters : stream.chapters) || [];
   }

   function sameStream(a, b) {
      if (!a || !("quality" in a) || !("live" in a)) return false; // старые записи — без качества и времени эфира: дописать
      return ["title", "description", "duration", "hash", "quality", "live"].every((key) => a[key] === b[key]) &&
         (a.paid || null) === (b.paid || null) &&
         JSON.stringify(vkChaptersOf(a)) === JSON.stringify(vkChaptersOf(b));
   }

   function mostCommonOwner(videos) {
      const counts = {};
      videos.forEach((v) => (counts[v.owner_id] = (counts[v.owner_id] || 0) + 1));
      return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
   }

   function buildFile(handle, streams) {
      const now = new Date().toLocaleDateString("ru-RU");
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/" + handle + "\n" +
         " * Собрано: " + now + ", видео: " + streams.length + "\n" +
         " * Файл создаёт расширение lite/tools/vk-collector — руками не правь, просто собери ещё раз.\n" +
         " * chapters: [начало, конец, название, что?] в секундах; quality — лучшее качество на VK (0 — видео нет);\n" +
         " * start/end — начало и конец эфира по Москве; original — название на VK, если переименовано.\n" +
         " */\n" +
         "window.STREAMS = [\n" +
         streams
            .map((s) => "   " + JSON.stringify(forFile(s)))
            .join(",\n") +
         "\n];\n"
      );
   }

   // Та же база файлом JSON: массив записей с теми же полями, что в streams.js
   function buildJson(streams) {
      return JSON.stringify(streams.map(forFile), null, 1);
   }

   // В файл: без служебных полей, original — только если название переименовано, время — по Москве
   function forFile(stream) {
      const copy = Object.assign({}, stream);
      ["ts", "renamed", "vkChapters", "chaptersEdited"].forEach((key) => delete copy[key]);
      if (!copy.original || copy.original === copy.title) delete copy.original;
      if (copy.quality == null) delete copy.quality;
      if (!copy.live) delete copy.live;
      if (!copy.kinds || !Object.keys(copy.kinds).length) delete copy.kinds;
      if (!copy.paid) delete copy.paid;
      if (stream.ts) {
         copy.start = mskIso(stream.ts);
         if (stream.live && stream.duration) copy.end = mskIso(stream.ts + stream.duration);
      }
      return copy;
   }

   // 1796979561 → "2026-12-11T09:39:21+03:00"
   function mskIso(seconds) {
      return new Date((Number(seconds) + 3 * 3600) * 1000).toISOString().slice(0, 19) + "+03:00";
   }

   function clean(text, keepLines) {
      const value = String(text || "").replace(/\s*\|\s*VK Видео.*$/i, "").trim();
      return keepLines ? value.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n") : value.replace(/\s+/g, " ");
   }

   // "Стрим (20.11.2025)" → "2025-11-20"
   function dateFromTitle(title) {
      const m = String(title).match(/(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/);
      if (!m) return "";
      const year = m[3].length === 2 ? "20" + m[3] : m[3];
      return year + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
   }

   // Дата загрузки по Москве
   function dateFromUnix(seconds) {
      if (!seconds) return "";
      return new Date((Number(seconds) + 3 * 3600) * 1000).toISOString().slice(0, 10);
   }

   // ================= Страница =================

   function channelHandle() {
      const first = decodeURIComponent(location.pathname.split("/")[1] || "");
      return first.startsWith("@") ? first : "";
   }

   function currentPath() {
      return decodeURIComponent(location.pathname).replace(/\/$/, "");
   }

   function scrollDown() {
      window.scrollTo(0, document.documentElement.scrollHeight);
   }

   // VK не подгружает: чуть вверх и снова вниз; если есть кнопка «Показать ещё» — жмём
   function nudge() {
      window.scrollBy(0, -1500);
      setTimeout(scrollDown, 400);
      const more = [...document.querySelectorAll("button, [role='button']")].find((el) =>
         /^показать (ещё|больше)$/i.test(el.textContent.trim())
      );
      if (more) more.click();
   }

   // Лёгкий режим на время сбора: без картинок, видео и анимаций — вкладка ест меньше памяти
   function addLightStyle() {
      const style = document.createElement("style");
      style.textContent =
         "img,picture,video,canvas,iframe{display:none!important}" +
         "*,*::before,*::after{animation:none!important;transition:none!important}";
      (document.head || document.documentElement).appendChild(style);
      return style;
   }

   function download(name, text, type = "text/javascript") {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type }));
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
   }

   function whenReady(fn) {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn, { once: true });
      else fn();
   }

   function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
   }

   // ================= Хранилище расширения (через bridge.js) =================

   // Сборщик живёт в мире страницы, chrome.storage ему не виден — просим bridge.js через postMessage
   const storeWaiting = new Map();
   let storeSeq = 0;

   window.addEventListener("message", (event) => {
      const data = event.data;
      if (event.source !== window || !data || data.zhmil !== "bridge") return;
      if (data.reply != null) {
         const done = storeWaiting.get(data.reply);
         if (done) done(data.result);
      } else if (data.command) {
         onCommand(data.command)
            .catch((error) => ({ page: "error", error: String(error && error.message || error) }))
            .then((result) => window.postMessage({ zhmil: "main", op: "answer", id: data.id, result }, location.origin));
      }
   });

   function storeCall(op, key, value) {
      return new Promise((resolve) => {
         const id = ++storeSeq;
         const timer = setTimeout(() => {
            storeWaiting.delete(id);
            console.warn("[zhmil] Расширение не отвечает — обнови вкладку (F5). Если не поможет — перезагрузи расширение.");
            resolve(op === "get" ? undefined : false);
         }, 20000);
         storeWaiting.set(id, (result) => {
            clearTimeout(timer);
            storeWaiting.delete(id);
            resolve(result);
         });
         window.postMessage({ zhmil: "main", id, op, key, value }, location.origin);
      });
   }

   function dbGet(key) {
      return storeCall("get", key);
   }

   function dbPut(key, value) {
      return storeCall("put", key, value);
   }

   function dbDelete(key) {
      return storeCall("delete", key);
   }

   // ================= Страница одного видео =================

   const VIDEO_PATH = /\/video(-?\d+_\d+)/;
   const seenVideos = new Map(); // "-170567511_456247046" → видео из ответа VK
   let overlay = null; // { id, el, tiles, key }

   function rememberVideos(json) {
      const items = (json && json.response && json.response.items) || [];
      for (const video of items) {
         if (!video || !video.id || !video.owner_id) continue;
         seenVideos.set(video.owner_id + "_" + video.id, video);
         if (seenVideos.size > 50) seenVideos.delete(seenVideos.keys().next().value);
      }
      if (overlay) overlay.key = ""; // пришли свежие данные — перерисовать плитки
   }

   // Раз в секунду: открыто видео — плитки на месте и свежие; ушли со страницы видео — убираем
   function watchVideoPage() {
      const match = location.pathname.match(VIDEO_PATH);
      const id = match ? match[1] : null;
      if (overlay && (overlay.id !== id || !overlay.el.isConnected)) {
         overlay.el.remove();
         overlay = null;
      }
      if (!id) return;
      if (!overlay) overlay = mountOverlay(id);
      if (!overlay) return; // плеер ещё не нарисован
      const handle = ownerHandle();
      const key = [id, handle, seenVideos.has(id), Boolean(document.querySelector('[data-testid="showmoretext-in"]'))].join("|");
      if (key !== overlay.key) {
         overlay.key = key;
         renderOverlay(overlay, handle);
      }
   }

   // Канал видео — по ссылке на автора под плеером: «/@karelian_balsam» → «@karelian_balsam»
   function ownerHandle() {
      const link = document.querySelector('[data-testid="video_owner"], [data-testid="video_owner_icon"]');
      if (!link) return "";
      try {
         const first = decodeURIComponent(new URL(link.href, location.href).pathname).split("/")[1] || "";
         return first.startsWith("@") ? first : "";
      } catch (e) {
         return "";
      }
   }

   // Видео как запись базы: из ответа VK, а если его не поймали — со страницы (название, описание, длительность)
   function pageStream(id) {
      if (seenVideos.has(id)) return toStream(seenVideos.get(id));
      const titleEl = document.querySelector('[data-testid="video_page_title"]');
      const descEl = document.querySelector('[data-testid="video-page-info"] [data-testid="showmoretext-in"], [data-testid="showmoretext-in"]');
      if (!titleEl) return null;
      const title = clean(titleEl.textContent);
      const description = descEl ? clean(descEl.innerText, true).slice(0, MAX_DESCRIPTION) : "";
      const duration = playerDuration();
      return { id, title, original: title, date: dateFromTitle(title), duration, image: "", hash: "", description, chapters: chaptersFromText(description, duration), ts: 0 };
   }

   // Длительность из плеера VK («14:02:40»), он рисуется в shadow DOM
   function playerDuration() {
      const player = document.querySelector("vk-video-player");
      const root = player && (player.shadowRoot || player.querySelector(".shadow-root-container"));
      const el = root && root.querySelector('[data-testid="video_duration"]');
      const parts = el ? el.textContent.trim().split(":").map(Number) : [];
      return parts.length && parts.every(Number.isFinite) ? parts.reduce((sum, n) => sum * 60 + n, 0) : 0;
   }

   // Новое поверх старого, но пустые поля (нет хэша, обложки) старые не затирают
   function mergeStream(old, fresh) {
      const out = Object.assign({}, old);
      for (const [key, value] of Object.entries(fresh)) {
         const empty = value === "" || value === 0 || value == null || (Array.isArray(value) && !value.length && key !== "chapters");
         if (!empty || !(key in out)) out[key] = value;
      }
      return out;
   }

   const ICONS = {
      db: "M5 12.5c0 .31.46.86 1.53 1.39C7.91 14.59 9.88 15 12 15s4.09-.41 5.47-1.11c1.07-.53 1.53-1.08 1.53-1.39v-2.17C17.35 11.35 14.83 12 12 12s-5.35-.65-7-1.67zm14 2.83C17.35 16.35 14.83 17 12 17s-5.35-.65-7-1.67v2.17c0 .31.46.86 1.53 1.39C7.91 19.59 9.88 20 12 20s4.09-.41 5.47-1.11c1.07-.53 1.53-1.08 1.53-1.39zM3 17.5v-10C3 5.02 7.03 3 12 3s9 2.02 9 4.5v10c0 2.49-4.03 4.5-9 4.5s-9-2.01-9-4.5m9-7.5c2.12 0 4.09-.41 5.47-1.11C18.54 8.36 19 7.81 19 7.5s-.46-.86-1.53-1.39C16.09 5.41 14.12 5 12 5s-4.09.41-5.47 1.11C5.46 6.64 5 7.19 5 7.5s.46.86 1.53 1.39C7.91 9.59 9.88 10 12 10",
      sync: "M5.46 4.43A9.96 9.96 0 0 1 12 2c5.52 0 10 4.48 10 10 0 2.14-.67 4.12-1.81 5.74L17 12h3A8 8 0 0 0 6.46 6.23zm13.08 15.14A9.96 9.96 0 0 1 12 22C6.48 22 2 17.52 2 12c0-2.14.67-4.12 1.81-5.74L7 12H4a8 8 0 0 0 13.54 5.77z",
      download: "M13 10h5l-6 6-6-6h5V3h2zm-9 9h16v-7h2v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-8h2z",
      check: "M10 15.17 19.19 6l1.42 1.41L10 18 3.64 11.64l1.41-1.41z",
   };

   function svg(name, size = 22) {
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';
   }

   // Плитки над плеером справа вверху: 44×44, скругление 8px, тёмное стекло
   function mountOverlay(id) {
      const player = document.querySelector("vk-video-player");
      const host = player && player.parentElement;
      if (!host) return null;
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      const el = document.createElement("div");
      el.dataset.zhmilOverlay = "";
      el.style.cssText = "position:absolute;top:12px;right:12px;z-index:20;display:flex;gap:6px;font:600 12px/1 Arial,sans-serif;color:#fff";
      // Нажатия по плиткам — не в плеер (иначе он ставит паузу)
      ["click", "pointerdown", "mousedown", "dblclick"].forEach((type) => el.addEventListener(type, (e) => e.stopPropagation()));
      const tile = (tag) => {
         const node = document.createElement(tag);
         node.style.cssText =
            "position:relative;width:44px;height:44px;box-sizing:border-box;display:grid;place-items:center;border-radius:8px;" +
            "background:rgba(9,9,11,.72);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);" +
            "color:#fff;padding:0;font:inherit;transition:transform .15s,background-color .2s,border-color .2s";
         if (tag === "button") {
            node.type = "button";
            node.style.cursor = "pointer";
            node.onpointerenter = () => (node.style.background = "rgba(40,40,46,.85)");
            node.onpointerleave = () => (node.style.background = "rgba(9,9,11,.72)");
            node.onpointerdown = () => (node.style.transform = "scale(0.94)");
            node.onpointerup = () => (node.style.transform = "");
         }
         el.appendChild(node);
         return node;
      };
      const tiles = { db: tile("div"), chapters: tile("div"), sync: tile("button"), json: tile("button") };
      tiles.sync.innerHTML = svg("sync");
      tiles.json.innerHTML = '<span style="display:grid;place-items:center;gap:2px">' + svg("download", 18) + '<span style="font-size:9px;letter-spacing:.04em">JSON</span></span>';
      tiles.sync.onclick = () => syncVideo(id);
      tiles.json.onclick = () => downloadJson();
      host.appendChild(el);
      return { id, el, tiles, key: "" };
   }

   // Что известно о видео: есть ли в базе, сколько таймкодов там и на VK, отстаёт ли база
   async function videoStatus(id, handle) {
      const fresh = pageStream(id);
      const saved = handle ? (await dbGet(handle)) || { streams: {} } : { streams: {} };
      const entry = (saved.streams && saved.streams[id]) || null;
      // Описание на VK отличается от базы — пора обновить
      const outdated = Boolean(entry && fresh && (entry.description !== fresh.description || JSON.stringify(vkChaptersOf(entry)) !== JSON.stringify(fresh.chapters)));
      return { fresh, entry, outdated, total: Object.keys(saved.streams || {}).length, vkCount: fresh ? fresh.chapters.length : null };
   }

   // Команды из окна расширения: статус открытого видео и «обновить из VK»
   async function onCommand(command) {
      const match = location.pathname.match(VIDEO_PATH);
      if (!match) return { page: "other" };
      const id = match[1];
      if (command === "sync") await syncVideo(id);
      const handle = ownerHandle();
      const { fresh, entry, outdated, total, vkCount } = await videoStatus(id, handle);
      return {
         page: "video",
         id,
         handle,
         title: entry ? entry.title : fresh ? fresh.title : "",
         inDb: Boolean(entry),
         dbChapters: entry ? entry.chapters.length : 0,
         vkChapters: vkCount,
         outdated,
         total,
         ready: Boolean(handle && fresh),
      };
   }

   async function renderOverlay(state, handle) {
      const { tiles, id } = state;
      if (!handle) {
         setTile(tiles.db, svg("db"), "Жду, пока VK покажет канал видео…", "rgba(255,255,255,.14)", null);
         return;
      }
      const { fresh, entry, outdated, total, vkCount } = await videoStatus(id, handle);
      if (state !== overlay) return; // пока читали базу, открыли другое видео

      setTile(
         tiles.db,
         svg("db"),
         entry ? "Есть в базе " + handle + " (" + total + " видео)" : "Нет в базе " + handle + (total ? " (там " + total + " видео)" : "") + " — нажми ⟳, чтобы добавить",
         entry ? "rgba(59,179,59,.7)" : "rgba(255,255,255,.14)",
         entry ? "#3BB33B" : "#8a8a92"
      );
      const shown = entry ? entry.chapters.length : 0;
      setTile(
         tiles.chapters,
         '<span style="display:grid;place-items:center;gap:3px"><span style="font-size:17px;font-variant-numeric:tabular-nums">' + (entry ? shown : "—") + '</span><span style="font-size:9px;letter-spacing:.06em;opacity:.65">ТК</span></span>',
         (entry ? "Таймкодов в базе: " + shown : "В базе этого видео нет") +
            (vkCount != null ? ". На VK сейчас: " + vkCount : "") +
            (outdated ? " — описание на VK новее, нажми ⟳" : ""),
         outdated ? "rgba(255,153,0,.9)" : entry && shown ? "rgba(59,179,59,.7)" : "rgba(255,255,255,.14)",
         outdated ? "#ff9900" : null
      );
      tiles.sync.title = fresh ? "Взять описание с таймкодами (" + vkCount + ") и обновить базу" : "Жду, пока VK покажет описание…";
      tiles.sync.disabled = !fresh;
      tiles.sync.style.opacity = fresh ? "1" : ".5";
      tiles.json.title = total ? "Скачать базу " + handle + " (" + total + " видео) — streams.json" : "База " + handle + " пока пустая";
   }

   function setTile(node, html, title, border, dot) {
      node.innerHTML = html + (dot ? '<span style="position:absolute;top:5px;right:5px;width:7px;height:7px;border-radius:50%;background:' + dot + '"></span>' : "");
      node.title = title;
      node.setAttribute("aria-label", title);
      node.style.borderColor = border;
   }

   // ⟳ — описание с таймкодами с VK → в базу канала
   async function syncVideo(id) {
      const handle = ownerHandle();
      const fresh = pageStream(id);
      if (!handle || !fresh) return false;
      const saved = (await dbGet(handle)) || { complete: false, streams: {} };
      if (!saved.streams) saved.streams = {};
      const old = saved.streams[id];
      saved.streams[id] = mergeStream(old || {}, applyUser(old, fresh, saved.style));
      const ownerId = id.split("_")[0];
      if (owners.has(ownerId)) saved.channel = Object.assign({}, saved.channel, owners.get(ownerId), { handle });
      const ok = await dbPut(handle, saved);
      console.log("[zhmil] " + (ok ? "В базе " + handle + ": " : "Не удалось сохранить: ") + saved.streams[id].title + " — таймкодов " + fresh.chapters.length, saved.streams[id]);
      if (!overlay || overlay.id !== id) return ok;
      // Галочка на секунду — сохранено
      const button = overlay.tiles.sync;
      button.innerHTML = svg(ok ? "check" : "sync");
      button.style.borderColor = ok ? "rgba(59,179,59,.9)" : "rgba(255,80,80,.9)";
      setTimeout(() => {
         if (!overlay) return;
         button.innerHTML = svg("sync");
         overlay.key = "";
      }, 1200);
      return ok;
   }

   // JSON — вся база канала одним файлом
   async function downloadJson() {
      const handle = ownerHandle();
      if (!handle) return;
      const saved = (await dbGet(handle)) || { streams: {} };
      const streams = Object.values(saved.streams || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0) || String(b.date).localeCompare(String(a.date)));
      if (!streams.length) return;
      download("streams.json", buildJson(streams), "application/json");
   }

   // ================= Панель =================

   function createPanel(channel) {
      const box = document.createElement("div");
      box.style.cssText =
         "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;padding:16px;" +
         "background:#000;color:#fff;border:1px solid #272727;border-radius:8px;" +
         "font:15px/1.4 Arial,sans-serif;box-shadow:0 10px 40px #0008;white-space:pre-line";
      box.innerHTML =
         '<div style="font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;margin-bottom:8px"></div>' +
         "<div data-status></div>" +
         '<div data-buttons style="display:flex;gap:6px;margin-top:12px"></div>';
      box.firstChild.textContent = "Жмилевский.РФ · " + channel;
      document.body.appendChild(box);

      const statusEl = box.querySelector("[data-status]");
      const buttons = box.querySelector("[data-buttons]");

      function button(label, onClick, accent, name) {
         const b = document.createElement("button");
         b.textContent = label;
         if (name) b.dataset.zhmil = name;
         b.style.cssText =
            "flex:1;height:36px;border:none;border-radius:6px;cursor:pointer;font:600 14px Arial,sans-serif;" +
            (accent ? "background:#fe0000;color:#fff" : "background:#212223;color:#eee");
         b.onclick = onClick;
         buttons.appendChild(b);
         return b;
      }

      return {
         status(text) {
            statusEl.textContent = text;
         },
         onStop(handler) {
            button("Стоп, сохранить", handler, false, "stop");
         },
         done(text, fileText, jsonText) {
            statusEl.textContent = text;
            buttons.innerHTML = "";
            if (fileText) button("Скачать ещё раз", () => download("streams.js", fileText), true, "again");
            if (jsonText) button("JSON", () => download("streams.json", jsonText, "application/json"), false, "json");
            button("Закрыть", () => box.remove(), false, "close");
         },
         remove() {
            box.remove();
         },
      };
   }

   // ================= Отчёт «Теста» =================

   // 5025 → «01:23:45» — всегда в одном виде
   function clock(seconds) {
      const s = Math.max(0, Math.round(seconds || 0));
      return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
   }

   function qualityLabel(q) {
      if (q == null) return "FullHD (по умолчанию)";
      if (q === 0) return "видео нет";
      return q >= 2160 ? "4K" : q >= 1440 ? "2K" : q >= 1080 ? "FullHD" : q >= 720 ? "HD" : q >= 360 ? "SD " + q + "p" : "обрабатывается";
   }

   // Окно со всем, что сохранится: сводка сверху, ниже каждое видео — дата, длительность, хэш, описание, таймкоды
   function showReport(channel, sample, total, onDownload) {
      const el = (tag, css, text) => {
         const node = document.createElement(tag);
         if (css) node.style.cssText = css;
         if (text != null) node.textContent = text;
         return node;
      };
      const count = (fn) => sample.filter(fn).length;
      const box = el(
         "div",
         "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:min(760px,calc(100vw - 32px));max-height:min(78vh,900px);" +
            "display:flex;flex-direction:column;background:#09090B;color:#fff;border:1px solid rgba(255,255,255,.08);border-radius:16px;" +
            "font:14px/1.45 Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.6)"
      );
      const head = el("div", "padding:16px 16px 12px;border-bottom:1px solid rgba(255,255,255,.08)");
      head.append(
         el("div", "font-weight:700;letter-spacing:1px;text-transform:uppercase;opacity:.5;font-size:12px", "Тест сборщика · " + channel),
         el("div", "margin-top:6px;font-size:16px;font-weight:700", "Первые " + sample.length + " видео" + (total ? " из " + total : "") + " — так они попадут в streams.js"),
         el(
            "div",
            "margin-top:4px;color:rgba(255,255,255,.65)",
            "с описанием — " + count((s) => s.description) + ", с таймкодами — " + count((s) => s.chapters.length) +
               ", с хэшем для плеера — " + count((s) => s.hash) + ", с обложкой — " + count((s) => s.image) + ". Тест ничего не запоминает."
         ),
         el("div", "margin-top:4px;color:rgba(255,255,255,.45);font-size:12px", "Поля: id, title, date, duration, image, hash, description, chapters [начало, конец, название], quality, live, start, end. Полностью — в консоли (F12).")
      );

      const list = el("div", "overflow-y:auto;padding:8px 16px;display:flex;flex-direction:column;gap:8px");
      for (const s of sample) {
         const card = el("div", "padding:10px 12px;border-radius:12px;background:#121215;border:1px solid rgba(255,255,255,.08)");
         const start = s.ts ? mskIso(s.ts).slice(11, 16) : "";
         const end = s.ts && s.live && s.duration ? mskIso(s.ts + s.duration).slice(11, 16) : "";
         const meta = [s.date || "без даты", start ? (end ? "эфир " + start + "-" + end + " МСК" : "загружено " + start + " МСК") : "", clock(s.duration), qualityLabel(s.quality), s.hash ? "хэш ✓" : "хэша нет", s.image ? "обложка ✓" : "обложки нет", s.description ? "описание " + s.description.length + " симв." : "описания нет"].filter(Boolean);
         card.append(el("div", "font-size:12px;color:rgba(255,255,255,.5);font-variant-numeric:tabular-nums", meta.join(" · ")), el("div", "margin-top:2px;font-weight:700", s.title || "(без названия)"));
         if (s.chapters.length) {
            const chapters = el("div", "margin-top:6px;display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:13px");
            for (const [start, end, name] of s.chapters) {
               chapters.append(el("span", "color:#ff6b61;font-variant-numeric:tabular-nums;white-space:nowrap", clock(start) + " - " + clock(end)), el("span", "color:rgba(255,255,255,.85)", name));
            }
            card.append(chapters);
         } else if (s.description) {
            card.append(el("div", "margin-top:6px;font-size:13px;color:rgba(255,255,255,.55);white-space:pre-wrap", s.description.slice(0, 240) + (s.description.length > 240 ? "…" : "")));
         } else {
            card.append(el("div", "margin-top:6px;font-size:13px;color:rgba(255,255,255,.35)", "Таймкодов нет: в описании видео на VK их нет."));
         }
         list.append(card);
      }

      const foot = el("div", "display:flex;gap:8px;padding:12px 16px;border-top:1px solid rgba(255,255,255,.08)");
      const btn = (label, onClick, accent) => {
         const b = el("button", "flex:1;height:36px;border:none;border-radius:8px;cursor:pointer;font:600 14px Arial,sans-serif;" + (accent ? "background:#fe0000;color:#fff" : "background:#212223;color:#eee"), label);
         b.onclick = onClick;
         foot.append(b);
      };
      btn("Скачать тест-файл", onDownload, true);
      btn("Закрыть", () => box.remove());

      box.append(head, list, foot);
      document.body.appendChild(box);
   }
})();
