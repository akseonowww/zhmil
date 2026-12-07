/*
 * Реакции: что смотрели на стримах — кино, сериалы, аниме, мульты.
 *
 * Откуда берутся:
 *   1. Сами из названий записей (разбор — js/titles.js): «аниме JoJo (6: 11-15)» → ДжоДжо, 6 сезон, серии 11–15.
 *      Серия открывает запись стрима, где её смотрели.
 *   2. Вручную из data/catalog.js — если нужны точные ссылки и тайминги на серии.
 *      Если название совпало с найденным в записях, ручная карточка заменяет автоматическую.
 * Обложки — data/posters.js (создаёт tools/kp.mjs через API Кинопоиска).
 *
 * Здесь — карточка и окно с выбором серии. Страницу собирает js/content.js.
 */
window.Reactions = (function () {
   const { escapeHtml, plural, toSeconds, formatDate, MEDIA_STATUSES, getMediaStatus, setMediaStatus } = window.Zhmil;
   const Parser = window.TitleParser;
   const POSTERS = window.POSTERS || {};

   const TYPES = {
      film: "Кино",
      series: "Сериал",
      anime: "Аниме",
      cartoon: "Мульт",
      animated: "Мультсериал",
      game: "Игра",
      video: "Видео",
   };

   // Черновики (draft: true) видно только локально или по адресу с ?drafts
   const showDrafts =
      location.protocol === "file:" ||
      ["localhost", "127.0.0.1"].includes(location.hostname) ||
      new URLSearchParams(location.search).has("drafts");

   const manual = (window.CATALOG || [])
      .filter((t) => t && t.title && (showDrafts || !t.draft))
      .map((t, i) => normalizeManual(t, i));

   const modal = document.querySelector("[data-modal]");
   const sourceModal = document.querySelector("[data-source-modal]");
   const els = {
      cover: modal.querySelector("[data-cover]"),
      name: modal.querySelector("[data-name]"),
      original: modal.querySelector("[data-original]"),
      info: modal.querySelector("[data-info]"),
      seasons: modal.querySelector("[data-seasons]"),
      episodes: modal.querySelector("[data-episodes]"),
   };
   let lastFocus = null;
   const sourceTitles = new Map();

   // ================= Данные =================

   // Ручная карточка: video / episodes / seasons приводим к одному виду — seasons
   function normalizeManual(title, index) {
      let seasons = [];
      if (Array.isArray(title.seasons)) {
         seasons = title.seasons.map((s, i) => ({ name: s.name || i + 1 + " сезон", episodes: s.episodes || [] }));
      } else if (Array.isArray(title.episodes)) {
         seasons = [{ name: "", episodes: title.episodes }];
      }
      return withPoster({
         ...title,
         id: "manual-" + index,
         key: Parser.key(title.title),
         type: TYPES[title.type] ? title.type : "film",
         seasons,
         watch: [],
      });
   }

   // Карточки из названий записей стримов. streams — от новых к старым
   function build(streams) {
      const auto = new Map();
      streams.forEach((stream) => {
         // Строки Google Таблицы (js/sheet.js), если запись там есть, иначе — разбор названия
         Parser.forStream(stream, stream.streamer).forEach((item) => {
            let title = auto.get(item.key);
            if (!title) {
               title = {
                  id: "auto-" + auto.size,
                  key: item.key,
                  title: item.name,
                  type: item.type,
                  year: item.year,
                  seasons: [],
                  watch: [],
               };
               auto.set(item.key, title);
            }
            if (!title.year && item.year) title.year = item.year;
            if (item.kp && !title.kpId) title.kpId = item.kp; // номер КП из таблицы
            if (item.url && !title.url) title.url = item.url; // оригинал ролика
            if (item.rating != null && title.zhmilRating == null) title.zhmilRating = item.rating;
            // Не с Кинопоиска: IMDb / Кинориум и вписанное вручную
            if (item.imdb && !title.imdb) title.imdb = item.imdb;
            if (item.kinorium && !title.kinorium) title.kinorium = item.kinorium;
            if (item.poster && !title.sheetPoster) title.sheetPoster = item.poster;
            if (item.genres && !title.sheetGenres) title.sheetGenres = item.genres;
            if (item.extRating != null && title.extRating == null) title.extRating = item.extRating;
            title.watch.push({ stream, season: item.season, episodes: item.episodes, start: item.start || 0, end: item.end || 0, sources: item.sources || [] });
         });
      });

      // Ручные карточки заменяют автоматические с тем же названием, но забирают их стримы
      manual.forEach((title) => {
         const twin = auto.get(title.key);
         if (twin) {
            title.watch = twin.watch;
            auto.delete(title.key);
         }
      });

      return manual.concat(Array.from(auto.values()).map(withPoster));
   }

   function withPoster(title) {
      let found = POSTERS[title.key];
      // Номер КП из таблицы главнее найденного поиском: другой номер — данных поиска не берём
      if (title.kpId && (!found || found.kp !== title.kpId)) found = { kp: title.kpId };
      if (!found || found.missing) {
         // Нет на Кинопоиске — то, что вписано в Google Таблицу вручную (постер, жанры, рейтинг IMDb / Кинориума)
         const rating = title.rating ?? title.extRating;
         return {
            ...title,
            poster: title.poster || title.sheetPoster,
            genres: title.genres || title.sheetGenres || [],
            rating: rating ?? 7,
            ratingDemo: rating == null,
            zhmilRating: title.zhmilRating ?? 7,
            zhmilRatingDemo: title.zhmilRating == null,
         };
      }
      const rating = title.rating ?? found.rating ?? 7;
      const zhmilRating = title.zhmilRating ?? found.zhmilRating ?? 7;
      return {
         ...title,
         poster: title.poster || found.poster || title.sheetPoster,
         year: title.year || found.year,
         original: title.original || (found.name && found.name !== title.title ? found.name : ""),
         kp: found.kp,
         genres: found.genres && found.genres.length ? found.genres : title.sheetGenres || [],
         rating,
         ratingDemo: title.rating == null && found.rating == null,
         zhmilRating,
         zhmilRatingDemo: title.zhmilRating == null && found.zhmilRating == null,
      };
   }

   // Сезоны с сериями из записей: { 1: Map(серия → запись), ... }
   function watchedSeasons(title) {
      const seasons = new Map();
      title.watch.forEach((w) => {
         if (!w.episodes.length) return;
         const number = w.season || 1;
         if (!seasons.has(number)) seasons.set(number, new Map());
         const episodes = seasons.get(number);
         w.episodes.forEach((ep) => {
            if (!episodes.has(ep)) episodes.set(ep, w.stream);
         });
      });
      return new Map([...seasons.entries()].sort((a, b) => a[0] - b[0]));
   }

   function countEpisodes(title) {
      if (title.seasons.length) return title.seasons.reduce((n, s) => n + s.episodes.length, 0);
      let n = 0;
      watchedSeasons(title).forEach((eps) => (n += eps.size));
      return n;
   }

   // ================= Карточка =================

   function cardHtml(title, featured) {
      featured = featured === true;
      if (featured) {
         const image = (title.watch.find((item) => item.stream.image) || {}).stream;
         const poster = (image && image.image) || title.poster;
         const ratings =
            (title.rating
               ? '<span class="title-card__featured-rating title-card__featured-rating--kp">КП-' +
               escapeHtml(String(title.rating).replace(".", ",")) + "</span>"
               : "") +
            (title.zhmilRating !== null && title.zhmilRating !== undefined && title.zhmilRating !== ""
               ? '<span class="title-card__featured-rating title-card__featured-rating--zhmil">Ж-' +
               escapeHtml(String(title.zhmilRating)) + "</span>"
               : "");
         return (
            '<button class="title-card title-card--featured" type="button" aria-expanded="false" data-title-id="' + title.id + '">' +
            '<span class="title-card__featured-art">' +
            (poster
               ? '<img src="' + escapeHtml(poster) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
               : '<span class="title-card__featured-placeholder">' + escapeHtml(title.title) + "</span>") +
            "</span>" +
            '<span class="title-card__featured-scrim"></span>' +
            progressHtml(title) +
            '<span class="title-card__featured-body">' +
            '<span class="title-card__featured-type">' + escapeHtml(TYPES[title.type]) +
            (title.year ? " · " + escapeHtml(title.year) : "") + "</span>" +
            '<span class="title-card__name">' + escapeHtml(title.title) + "</span>" +
            (ratings ? '<span class="title-card__featured-ratings">' + ratings + "</span>" : "") +
            (title.original ? '<span class="title-card__featured-original">' + escapeHtml(title.original) + "</span>" : "") +
            (title.genres && title.genres.length
               ? '<span class="title-card__featured-genres">' + escapeHtml(title.genres.slice(0, 3).join(" · ")) + "</span>"
               : "") +
            '<span class="title-card__featured-action">Смотреть</span>' +
            "</span></button>"
         );
      }
      const content = '<span class="title-card__name">' + escapeHtml(title.title) + "</span>" +
         '<span class="title-card__meta">' + metaText(title) + "</span>";
      return (
         '<button class="title-card" type="button" aria-expanded="false" data-title-id="' + title.id + '">' +
         coverHtml(title, "title-card__cover") +
         content +
         "</button>"
      );
   }

   function featuredCardHtml(title) {
      return cardHtml(title, true);
   }

   function progressHtml(title) {
      const history = new Set(window.StreamPlayer.getHistory().map((entry) => entry.id));
      const episodes = new Map();
      const streams = new Set();
      const videoId = (url) => (String(url || "").match(/video(-?\d+_\d+)/) || [])[1];

      title.watch.forEach((watch) => {
         const id = watch.stream && watch.stream.id;
         if (!id) return;
         streams.add(id);
         watch.episodes.forEach((episode) => {
            const key = (watch.season || 1) + ":" + episode;
            if (!episodes.has(key)) episodes.set(key, id);
         });
      });

      if (title.seasons.length) {
         title.seasons.forEach((season, seasonIndex) =>
            season.episodes.forEach((episode, episodeIndex) => {
               const key = (seasonIndex + 1) + ":" + (episodeIndex + 1);
               const id = videoId(episode.url);
               if (!episodes.has(key) || id) episodes.set(key, id || episodes.get(key) || "");
            })
         );
      }

      if (episodes.size) {
         const watched = [...episodes.values()].filter((id) => id && history.has(id)).length;
         if (!watched) return "";
         return progressBadge(watched, episodes.size);
      }

      const directId = videoId(title.video && title.video.url);
      if (directId) streams.add(directId);
      if (!streams.size) return "";
      const watched = [...streams].filter((id) => history.has(id)).length;
      if (!watched) return "";
      return progressBadge(watched, streams.size);
   }

   function progressBadge(watched, total) {
      const percent = Math.min(100, Math.round((watched / total) * 100));
      return (
         '<span class="title-card__progress" aria-label="Просмотрено ' + percent + '%">' +
         percent + "%</span>"
      );
   }

   function statusSelectHtml(key) {
      const active = getMediaStatus(key);
      return '<label class="media-status"><select data-media-status="' + escapeHtml(key) + '">' +
         '<option value="">библиотека</option>' +
         MEDIA_STATUSES.map((status) =>
            '<option value="' + status.id + '"' + (active === status.id ? " selected" : "") + '>' +
            escapeHtml(status.label) + "</option>"
         ).join("") +
         "</select></label>";
   }

   function coverHtml(title, className) {
      const picture = title.poster
         ? '<img src="' + escapeHtml(title.poster) + '" alt="" loading="lazy" referrerpolicy="no-referrer" />'
         : '<span class="cover-placeholder">' + escapeHtml(title.title) + "</span>";
      const draft = title.draft ? '<span class="cover-draft">черновик</span>' : "";
      const ratings =
         (title.rating
            ? '<span class="cover-rating" title="' + (title.ratingDemo ? "Демо-оценка КП" : "Рейтинг Кинопоиска") + '">КП-' + escapeHtml(String(title.rating).replace(".", ",")) + "</span>"
            : "") +
         (title.zhmilRating !== null && title.zhmilRating !== undefined && title.zhmilRating !== ""
            ? '<span class="cover-rating cover-rating--zhmil" title="' + (title.zhmilRatingDemo ? "Демо-оценка Жмиля" : "Оценка Жмиля") + '">Ж-' +
            escapeHtml(String(title.zhmilRating)) + "</span>"
            : "");
      return (
         '<span class="' + className + " cover cover--" + title.type + '">' +
         picture + draft + ratings + progressHtml(title) +
         '<span class="cover-type">' + TYPES[title.type] + "</span>" +
         "</span>"
      );
   }

   function metaText(title) {
      const parts = [];
      if (title.year) parts.push(title.year);
      const episodes = countEpisodes(title);
      if (episodes) parts.push(episodes + " " + plural(episodes, "серия", "серии", "серий"));
      return parts.join(" · ");
   }

   // ================= Окно =================

   function open(title) {
      lastFocus = document.activeElement;
      els.cover.innerHTML = coverHtml(title, "book__cover title-modal__cover");
      els.name.textContent = title.title;
      els.original.textContent = title.original || "";
      els.original.hidden = !title.original;

      const info = [["Тип", TYPES[title.type]]];
      if (title.year) info.push(["Год", title.year]);
      if (title.genres && title.genres.length) info.push(["Жанр", title.genres.slice(0, 3).join(", ")]);
      if (title.rating) info.push(["Рейтинг КП", String(title.rating).replace(".", ",")]);
      if (title.zhmilRating !== null && title.zhmilRating !== undefined && title.zhmilRating !== "") {
         info.push(["Оценка Жмиля", String(title.zhmilRating)]);
      }
      const episodes = countEpisodes(title);
      if (episodes) info.push(["Серий", episodes]);
      if (title.watch.length) info.push(["Стримов", title.watch.length]);
      els.info.innerHTML =
         info
            .map(
               ([key, value]) =>
                  '<div class="book-dop__item"><div class="book-dop__title">' + key +
                  ':</div><div class="book-dop__value">' + escapeHtml(value) + "</div></div>"
            )
            .join("") +
         (title.kp
            ? '<a class="title-modal__kp" href="https://www.kinopoisk.ru/film/' + title.kp +
            '/" target="_blank" rel="noopener">Кинопоиск ↗</a>'
            : "");

      if (title.video) {
         els.seasons.innerHTML = "";
         els.episodes.innerHTML = videoHtml(title.video) + watchListHtml(title);
      } else if (title.seasons.length) {
         renderManualSeason(title, 0);
      } else {
         renderWatchedSeason(title, null);
      }

      modal.hidden = false;
      modal.querySelector(".title-modal__close").focus();
   }

   function close() {
      if (modal.hidden) return;
      modal.hidden = true;
      if (lastFocus && lastFocus.isConnected) lastFocus.focus();
   }

   /*
    * Блок фильма/игры под рядом. anchor — нажатая обложка или место вверху каталога ([data-route-slot]).
    * options.episode — что включить: { season, episode } (s2e24) или { part } (7-я часть / 7-я запись)
    */
   function openInline(title, anchor, options) {
      if (!title) return;
      const wanted = (options && options.episode) || null;
      const atSlot = Boolean(anchor && anchor.matches && anchor.matches("[data-route-slot]"));
      if (atSlot) {
         document.querySelectorAll(".title-inline").forEach((panel) => panel.remove());
         document.querySelectorAll(".title-card.is-open").forEach((card) => {
            card.classList.remove("is-open");
            card.setAttribute("aria-expanded", "false");
         });
      }
      const section = anchor && anchor.closest(".catalog-section");
      if (section) {
         section.querySelectorAll(".title-card.is-open").forEach((card) => {
            card.classList.remove("is-open");
            card.setAttribute("aria-expanded", "false");
         });
         const existing = section.nextElementSibling;
         if (existing && existing.classList.contains("title-inline")) existing.remove();
         section.querySelectorAll(".title-inline").forEach((panel) => panel.remove());
      }

      const panel = document.createElement("section");
      panel.className = "title-inline";
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-label", title.title);
      if (anchor && anchor.matches(".title-card")) {
         anchor.classList.add("is-open");
         anchor.setAttribute("aria-expanded", "true");
      }
      panel.innerHTML =
         '<button class="title-inline__close" type="button" data-inline-close aria-label="Закрыть">×</button>' +
         '<div class="title-inline__top">' +
         '<div class="title-inline__media">' +
         '<div class="title-inline__player">' +
         '<div class="title-inline__loading" data-inline-loading>Загрузка плеера…</div>' +
         '<div data-inline-player></div>' +
         '</div>' +
         '</div>' +
         '<div class="title-inline__body">' +
         '<div class="title-inline__caption">' +
         '<h2 class="title-inline__name">' + escapeHtml(title.title) + "</h2>" +
         '<div class="title-inline__subcaption">' +
         '<div class="title-inline__badges">' +
         (title.rating ? '<span class="title-inline__rating" title="' + (title.ratingDemo ? "Демо-оценка КП" : "Рейтинг Кинопоиска") + '"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 0L5.26429 7.88572L12.9429 0H8.68571L3.45714 7.25714V0H0V20H3.45714V12.7571L8.68571 20H12.9429L5.46429 12.3571L20 20V16.2857L6.74286 10.9643L20 11.8571V8.14286L6.82143 9L20 3.71429V0Z" fill="#D26111"/></svg>' + escapeHtml(String(title.rating).replace(".", ",")) + "</span>" : "") +
         (title.zhmilRating !== null && title.zhmilRating !== undefined ? '<span class="title-inline__zhmil" title="' + (title.zhmilRatingDemo ? "Демо-оценка Жмиля" : "Оценка Жмиля") + '"><svg width="26" height="17" viewBox="0 0 26 17" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15.2163 0V17H10.7837V0H15.2163ZM0 17L5.19338 7.96875L0.0661578 0H5.75572L9.16285 6.64062H16.9695L20.2112 0H25.8677L20.972 7.90234L26 17H20.4427L17.5318 10.8906H8.56743L5.52417 17H0Z" fill="#A989FF"/></svg>' + escapeHtml(String(title.zhmilRating)) + "</span>" : "") +
         (title.original ? '<div class="title-inline__original">' + escapeHtml(title.original) : "") +
         "</div>" +
         (title.year ? '<span class="title-inline__year"><b>Год</b>' + escapeHtml(title.year) + "</span>" : "") +
         '<span class="title-inline__type"><b></b>' + escapeHtml(TYPES[title.type]) + "</span>" +
         (title.genres && title.genres.length ? '<span class="title-inline__genres"><b>Жанр</b>' + escapeHtml(title.genres.slice(0, 3).join(", ")) + "</span>" : "") +
         '<div class="title-inline__watch" data-inline-watch>' + watchListHtml(title) + "</div>" +
         "</div>" +
         '<div class="title-inline__facts">Чуваки решил поебаться с Жмильстронг... и победили хнык-хнык' +
         "</div>" +
         statusSelectHtml("title:" + title.key) +
         "</div>" +
         "</div>" +
         "</div>" +
         '<div class="title-inline__bottom">' +
         '<div class="title-inline__seasons" data-inline-seasons></div>' +
         '<div class="title-inline__episodes" data-inline-episodes></div>' +
         "</div>";

      if (atSlot) anchor.appendChild(panel);
      else if (!window.Zhmil.placeInline(anchor, panel)) {
         (anchor && anchor.parentNode ? anchor.parentNode : document.body).appendChild(panel);
      }

      if (title.video) {
         panel.querySelector("[data-inline-episodes]").innerHTML = videoHtml(title.video);
         loadInlineEpisode(panel, title.video.url, title.video.time);
      } else if (title.seasons.length) {
         const index = wanted && wanted.season ? Math.min(title.seasons.length - 1, Math.max(0, wanted.season - 1)) : 0;
         renderInlineManualSeason(panel, title, index, true, wanted);
      } else {
         renderInlineWatchedSeason(panel, title, wanted && wanted.season ? wanted.season : null, true, wanted);
      }

      panel.querySelector("[data-inline-close]").addEventListener("click", () => {
         if (anchor && anchor.isConnected) {
            anchor.classList.remove("is-open");
            anchor.setAttribute("aria-expanded", "false");
         }
         panel.remove();
         window.dispatchEvent(new CustomEvent("zhmil:inline-panel-close", { detail: { title } }));
      });
      panel.querySelector("[data-media-status]").addEventListener("change", (event) => {
         setMediaStatus(event.currentTarget.dataset.mediaStatus, event.currentTarget.value);
      });
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
   }

   // Выбранная серия/часть → в адрес (?e=s2e24, ?e=7) — это делает js/content.js
   function announceEpisode(title, episode) {
      window.dispatchEvent(new CustomEvent("zhmil:inline-episode", { detail: { title, episode } }));
   }

   function renderInlineWatchedSeason(panel, title, active, autoPlay, wanted) {
      const seasons = watchedSeasons(title);
      if (!seasons.size) {
         renderInlineRecords(panel, title, autoPlay, wanted);
         return;
      }
      const numbers = Array.from(seasons.keys());
      if (active === null || !seasons.has(active)) active = numbers[0];
      const seasonBox = panel.querySelector("[data-inline-seasons]");
      seasonBox.innerHTML = seasonButtons(numbers.map((n) => [n, n + " сезон"]), active);
      seasonBox.onclick = (event) => {
         const button = event.target.closest("[data-season]");
         if (button) renderInlineWatchedSeason(panel, title, Number(button.dataset.season), true);
      };
      const episodes = seasons.get(active);
      const playlist = episodes
         ? [...new Map(Array.from(episodes.entries()).sort((a, b) => a[0] - b[0])
            .map(([, stream]) => [stream.id, stream])).values()]
         : [];
      panel.querySelector("[data-inline-episodes]").innerHTML = episodes
         ? '<div class="episodes">' +
         Array.from(episodes.entries()).sort((a, b) => a[0] - b[0]).map(([ep, stream]) =>
            '<button class="episode" type="button" data-inline-stream="' + escapeHtml(stream.id) + '" data-ep="' + ep + '" title="' + escapeHtml(stream.title) + '">' +
            '<span class="episode__num">' + ep + "</span>" +
            '<span class="episode__time">' + escapeHtml(shortDate(stream.date) || "стрим") + "</span>" +
            '</button>'
         ).join("") +
         "</div>"
         : '<p class="title-modal__empty">Серии скоро появятся</p>';
      const buttons = [...panel.querySelectorAll("[data-inline-stream]")];
      buttons.forEach((button) => {
         button.addEventListener("click", () => {
            playInlineStreamAt(panel, playlist, buttons, playlist.findIndex((stream) => stream.id === button.dataset.inlineStream));
            announceEpisode(title, { season: active, episode: Number(button.dataset.ep) });
         });
      });
      // Серия из адреса (?e=s2e24) — с неё, иначе с первой
      const wantedButton = wanted && wanted.episode ? buttons.find((button) => Number(button.dataset.ep) === wanted.episode) : null;
      const start = wantedButton ? playlist.findIndex((stream) => stream.id === wantedButton.dataset.inlineStream) : 0;
      if (autoPlay && playlist.length) playInlineStreamAt(panel, playlist, buttons, Math.max(0, start));
   }

   function playInlineStreamAt(panel, playlist, buttons, index) {
      if (index < 0 || index >= playlist.length) return;
      const stream = playlist[index];
      buttons.forEach((button) => {
         button.classList.toggle("is-active", button.dataset.inlineStream === stream.id);
      });
      loadInlineStream(panel, stream.id, () => {
         window.Zhmil.setMediaStatus("stream:" + stream.id, "finished");
         playInlineStreamAt(panel, playlist, buttons, index + 1);
      });
   }

   // Записи, где смотрели (фильм) или части прохождения (игра). Часть N — N-я по времени: 1 — самая первая
   function renderInlineRecords(panel, title, autoPlay, wanted) {
      const streams = [...new Map(title.watch.map((item) => [item.stream.id, item.stream])).values()]
         .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
      const seasonBox = panel.querySelector("[data-inline-seasons]");
      const episodesBox = panel.querySelector("[data-inline-episodes]");
      seasonBox.innerHTML = "";
      episodesBox.innerHTML = streams.length
         ? '<div class="episodes">' +
         streams.map((stream, index) =>
            '<button class="episode" type="button" data-inline-stream="' + escapeHtml(stream.id) + '"' +
            ' title="' + escapeHtml(stream.title) + '">' +
            // У игры — номер части прохождения (#1 — первый стрим), у фильма — «Смотреть»
            '<span class="episode__num">' + (title.type === "game" ? "#" + (streams.length - index) : "Смотреть") + "</span>" +
            '<span class="episode__time">' + escapeHtml(shortDate(stream.date) || "Запись") + "</span>" +
            '</button>'
         ).join("") +
         "</div>"
         : '<p class="title-modal__empty">Ссылка на просмотр скоро появится</p>';
      const buttons = [...episodesBox.querySelectorAll("[data-inline-stream]")];
      buttons.forEach((button, index) => {
         button.addEventListener("click", () => {
            playInlineStreamAt(panel, streams, buttons, index);
            announceEpisode(title, { part: streams.length - index });
         });
      });
      const part = wanted && (wanted.part || wanted.episode);
      const start = part ? Math.min(streams.length - 1, Math.max(0, streams.length - part)) : 0;
      if (autoPlay && streams.length) playInlineStreamAt(panel, streams, buttons, start);
   }

   function renderInlineManualSeason(panel, title, active, autoPlay, wanted) {
      const seasonBox = panel.querySelector("[data-inline-seasons]");
      seasonBox.innerHTML = seasonButtons(title.seasons.map((season, index) => [index, String(index + 1)]), active);
      seasonBox.onclick = (event) => {
         const button = event.target.closest("[data-season]");
         if (button) renderInlineManualSeason(panel, title, Number(button.dataset.season), true);
      };
      const episodes = (title.seasons[active] || { episodes: [] }).episodes;
      panel.querySelector("[data-inline-episodes]").innerHTML =
         episodes.length
            ? '<div class="episodes">' +
            episodes.map((episode, index) =>
               '<button class="episode" type="button" data-inline-url="' + escapeHtml(episode.url || "") + '"' +
               ' data-inline-time="' + escapeHtml(episode.time || "") + '">' +
               '<span class="episode__num">' + escapeHtml(episode.title || String(index + 1)) + "</span>" +
               '<span class="episode__time">' + escapeHtml(episode.time || "смотреть") + "</span></button>"
            ).join("") +
            "</div>"
            : '<p class="title-modal__empty">Серии скоро появятся</p>';
      const buttons = [...panel.querySelectorAll("[data-inline-url]")];
      buttons.forEach((button, index) => {
         button.addEventListener("click", () => {
            playManualEpisodeAt(panel, buttons, index);
            announceEpisode(title, { season: active + 1, episode: index + 1 });
         });
      });
      if (autoPlay) {
         const start = wanted && wanted.episode ? Math.min(buttons.length - 1, Math.max(0, wanted.episode - 1)) : 0;
         if (buttons.length) playManualEpisodeAt(panel, buttons, start);
      }
   }

   function playManualEpisodeAt(panel, buttons, index) {
      const button = buttons[index];
      if (!button || !button.dataset.inlineUrl) return;
      buttons.forEach((item) => item.classList.toggle("is-active", item === button));
      loadInlineEpisode(panel, button.dataset.inlineUrl, button.dataset.inlineTime, () =>
         playManualEpisodeAt(panel, buttons, index + 1)
      );
   }

   function loadInlineStream(panel, streamId, onEnded) {
      const stream = (window.CATALOG_STREAMS || window.STREAMS || []).find((item) => item.id === streamId);
      const hash = stream && stream.hash ? "&hash=" + encodeURIComponent(stream.hash) : "";
      loadInlinePlayer(panel,
         "https://vk.ru/video_ext.php?oid=" + String(streamId).split("_")[0] +
         "&id=" + String(streamId).split("_")[1] +
         hash + "&hd=3&autoplay=1&js_api=1" +
         "",
         onEnded
      );
   }

   function loadInlineEpisode(panel, url, time, onEnded) {
      const vk = String(url || "").match(/video(-?\d+_\d+)/);
      const seconds = toSeconds(time);
      if (vk) {
         const [oid, vid] = vk[1].split("_");
         loadInlinePlayer(panel,
            "https://vk.ru/video_ext.php?oid=" + oid + "&id=" + vid +
            "&hd=3&autoplay=1&js_api=1" +
            (seconds ? "&t=" + seconds : ""),
            onEnded
         );
         return;
      }
      try {
         const link = new URL(url);
         let embed = "";
         if (link.hostname.includes("youtube.com") || link.hostname.includes("youtu.be")) {
            const videoId = link.hostname.includes("youtu.be") ? link.pathname.slice(1) : link.searchParams.get("v");
            embed = videoId ? "https://www.youtube.com/embed/" + encodeURIComponent(videoId) + (seconds ? "?start=" + seconds : "") : "";
         } else if (link.hostname.includes("rutube.ru")) {
            const id = link.pathname.match(/\/video\/([a-f0-9]+)/i);
            embed = id ? "https://rutube.ru/play/embed/" + id[1] : "";
         }
         if (embed) loadInlinePlayer(panel, embed);
         else panel.querySelector("[data-inline-player]").innerHTML =
            '<a class="episode" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">Открыть запись/серию ↗</a>';
      } catch (e) {
         panel.querySelector("[data-inline-player]").innerHTML =
            '<a class="episode" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">Открыть запись/серию ↗</a>';
      }
   }

   function loadInlinePlayer(panel, src, onEnded) {
      const host = panel.querySelector("[data-inline-player]");
      const loading = panel.querySelector("[data-inline-loading]");
      if (loading) loading.hidden = false;
      host.innerHTML =
         '<iframe src="' + escapeHtml(src) + '" title="Плеер" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe>';
      const frame = host.querySelector("iframe");
      frame.addEventListener("load", () => {
         if (loading) loading.hidden = true;
      });
      if (onEnded && src.includes("js_api=1")) window.StreamPlayer.attachEnded(frame, onEnded);
   }

   function seasonButtons(names, active) {
      if (names.length < 2) return "";
      // return '<span class="season-picker__label"></span>' + names
      return names
         .map(
            ([value, label]) =>
               '<button class="catalog__filter" type="button" data-season="' + value + '"' +
               ' aria-pressed="' + (value === active) + '">' +
               escapeHtml(String(label).replace(/^\s*сезон\s*/i, "")) + "</button>"
         )
         .join("");
   }

   // Серии из записей стримов: каждая ведёт на стрим, где её смотрели
   function renderWatchedSeason(title, active) {
      const seasons = watchedSeasons(title);
      const numbers = Array.from(seasons.keys());
      if (active === null) active = numbers[0];

      els.seasons.innerHTML = seasonButtons(numbers.map((n) => [n, n + " сезон"]), active);
      els.seasons.onclick = (e) => {
         const button = e.target.closest("[data-season]");
         if (button) renderWatchedSeason(title, Number(button.dataset.season));
      };

      const episodes = seasons.get(active);
      const grid = episodes
         ? '<div class="episodes">' +
         Array.from(episodes.entries())
            .sort((a, b) => a[0] - b[0])
            .map(
               ([ep, stream]) =>
                  '<a class="episode" href="' + escapeHtml(streamHref(stream.id)) + '" title="' + escapeHtml(stream.title) + '">' +
                  '<span class="episode__num">' + ep + "</span>" +
                  '<span class="episode__time">' + escapeHtml(shortDate(stream.date) || "стрим") + "</span></a>"
            )
            .join("") +
         "</div>"
         : "";

      els.episodes.innerHTML = grid + watchListHtml(title);
      els.episodes.scrollTop = 0;
   }

   // Ручные серии из data/catalog.js — со ссылками и таймингами
   function renderManualSeason(title, active) {
      els.seasons.innerHTML = seasonButtons(title.seasons.map((s, i) => [i, String(i + 1)]), active);
      els.seasons.onclick = (e) => {
         const button = e.target.closest("[data-season]");
         if (button) renderManualSeason(title, Number(button.dataset.season));
      };

      const episodes = (title.seasons[active] || { episodes: [] }).episodes;
      els.episodes.innerHTML =
         (episodes.length
            ? '<div class="episodes">' + episodes.map(manualEpisodeHtml).join("") + "</div>"
            : '<p class="title-modal__empty">Серии скоро появятся</p>') + watchListHtml(title);
      els.episodes.scrollTop = 0;
   }

   // Список стримов, где смотрели
   function watchListHtml(title) {
      if (!title.watch.length) return "";
      sourceTitles.set(title.id, title);
      return '<button class="source-link" type="button" data-source-open="' + escapeHtml(title.id) + '">Источник</button>';
   }

   function openSource(title) {
      if (!title || !sourceModal) return;
      sourceModal.querySelector("[data-source-list]").innerHTML = title.watch
         .map((w) => {
            const what = [];
            if (w.season) what.push(w.season + " сезон");
            if (w.episodes.length) what.push(episodesLabel(w.episodes));
            return (
               '<a class="watch-row" href="' + escapeHtml(streamHref(w.stream.id, w.start || 0)) + '">' +
               '<span class="watch-row__date">' + escapeHtml(formatDate(w.stream.date) || "Дата неизвестна") + "</span>" +
               (what.length ? '<span class="watch-row__what">' + escapeHtml(what.join(" · ")) + "</span>" : "") +
               '<span class="watch-row__title">' + escapeHtml(w.stream.title) + "</span>" +
               "</a>"
            );
         })
         .join("");
      if (!sourceModal.open) sourceModal.showModal();
   }

   // [5,6,7,9] → "серии 5–7, 9"
   function episodesLabel(list) {
      const sorted = Array.from(new Set(list)).sort((a, b) => a - b);
      const parts = [];
      let start = sorted[0];
      let prev = sorted[0];
      sorted.slice(1).concat(null).forEach((n) => {
         if (n === prev + 1) {
            prev = n;
            return;
         }
         parts.push(start === prev ? String(start) : start + "–" + prev);
         start = prev = n;
      });
      return (sorted.length === 1 ? "серия " : "серии ") + parts.join(", ");
   }

   function shortDate(date) {
      const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      // return m ? m[3] + "." + m[2] + "." + m[1].slice(2) : "";
      return m ? m[1] : "";
   }

   function manualEpisodeHtml(episode, index) {
      const label = escapeHtml(episode.title || String(index + 1));
      if (!episode.url) {
         return (
            '<span class="episode is-empty" title="Ссылка скоро">' +
            '<span class="episode__num">' + label + '</span><span class="episode__time">скоро</span></span>'
         );
      }
      return (
         '<a class="episode" ' + linkAttrs(episode.url, episode.time) + ">" +
         '<span class="episode__num">' + label + "</span>" +
         '<span class="episode__time">' + (episode.time ? escapeHtml(episode.time) : "смотреть") + "</span></a>"
      );
   }

   function videoHtml(video) {
      if (!video.url) return '<p class="title-modal__empty">Ссылка на реакцию скоро появится</p>';
      return (
         '<div class="book-btns"><a class="btn-play" ' + linkAttrs(video.url, video.time) + ">" +
         '<svg width="24" height="24"><use href="#icon-youtube" /></svg>Смотреть реакцию</a></div>' +
         (video.time ? '<p class="title-modal__time">с ' + escapeHtml(video.time) + " в записи стрима</p>" : "")
      );
   }

   modal.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) close();
   });
   document.addEventListener("click", (e) => {
      const button = e.target.closest("[data-source-open]");
      if (button) openSource(sourceTitles.get(button.dataset.sourceOpen));
   });
   sourceModal.addEventListener("click", (e) => {
      if (e.target.closest("[data-source-close]")) sourceModal.close();
      if (e.target.closest("a.watch-row")) sourceModal.close();
   });
   document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
   });
   // Ушли со страницы (например, открыли серию в плеере) — окно закрываем
   window.addEventListener("hashchange", () => (modal.hidden = true));

   // ================= Ссылки =================

   // Адрес записи: /cat/@Жмиль/s/<id>?t=… (js/streamer.js)
   function streamHref(id, seconds) {
      return window.LiteLinks ? window.LiteLinks.stream(id, seconds) : "#streams/" + id + (seconds ? "@" + seconds : "");
   }

   // Видео с VK — в плеер на сайте, остальное — в новую вкладку
   function linkAttrs(url, time) {
      const vk = String(url).match(/^https?:\/\/(?:[\w-]+\.)?vk(?:video)?\.(?:com|ru)\/.*video(-?\d+_\d+)/);
      const seconds = toSeconds(time);
      if (vk) return 'href="' + escapeHtml(streamHref(vk[1], seconds)) + '"';
      return 'href="' + escapeHtml(linkWithTime(url, seconds)) + '" target="_blank" rel="noopener"';
   }

   // YouTube понимает t=1h23m45s, Rutube — секунды
   function linkWithTime(url, seconds) {
      if (!seconds) return url;
      try {
         const link = new URL(url);
         if (link.searchParams.has("t")) return url;
         const h = Math.floor(seconds / 3600);
         const m = Math.floor((seconds % 3600) / 60);
         const s = seconds % 60;
         link.searchParams.set(
            "t",
            link.hostname.includes("rutube") ? String(seconds) : (h ? h + "h" : "") + (m ? m + "m" : "") + s + "s"
         );
         return link.toString();
      } catch (e) {
         return url;
      }
   }

   return { TYPES, build, cardHtml, featuredCardHtml, open, openInline, close };
})();
