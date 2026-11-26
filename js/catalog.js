/*
 * Реакции: что смотрели на стримах — кино, сериалы, аниме, мульты.
 *
 * Откуда берутся:
 *   1. Сами из названий записей (разбор — js/titles.js): «аниме JoJo (6: 11-15)» → ДжоДжо, 6 сезон, серии 11–15.
 *      Серия открывает запись стрима, где её смотрели.
 *   2. Вручную из data/catalog.js — если нужны точные ссылки и тайминги на серии.
 *      Если название совпало с найденным в записях, ручная карточка заменяет автоматическую.
 * Обложки — data/posters.js (создаёт tools/posters.html через API Кинопоиска).
 *
 * Здесь — карточка и окно с выбором серии. Страницу собирает js/content.js.
 */
window.Reactions = (function () {
   const { escapeHtml, plural, toSeconds, formatDate } = window.Zhmil;
   const Parser = window.TitleParser;
   const POSTERS = window.POSTERS || {};

   const TYPES = {
      film: "Кино",
      series: "Сериал",
      anime: "Аниме",
      cartoon: "Мульт",
      animated: "Мультсериал",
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
   const els = {
      cover: modal.querySelector("[data-cover]"),
      name: modal.querySelector("[data-name]"),
      original: modal.querySelector("[data-original]"),
      info: modal.querySelector("[data-info]"),
      seasons: modal.querySelector("[data-seasons]"),
      episodes: modal.querySelector("[data-episodes]"),
   };
   let lastFocus = null;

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
         Parser.parse(stream.title).forEach((item) => {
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
            title.watch.push({ stream, season: item.season, episodes: item.episodes });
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
      const found = POSTERS[title.key];
      if (!found || found.missing) return title;
      return {
         ...title,
         poster: title.poster || found.poster,
         year: title.year || found.year,
         original: title.original || (found.name && found.name !== title.title ? found.name : ""),
         kp: found.kp,
         genres: found.genres || [],
         rating: found.rating || null,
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

   function cardHtml(title) {
      return (
         '<button class="title-card" type="button" data-title-id="' + title.id + '">' +
         coverHtml(title, "title-card__cover") +
         '<span class="title-card__name">' + escapeHtml(title.title) + "</span>" +
         '<span class="title-card__meta">' + metaText(title) + "</span>" +
         "</button>"
      );
   }

   function coverHtml(title, className) {
      const picture = title.poster
         ? '<img src="' + escapeHtml(title.poster) + '" alt="" loading="lazy" referrerpolicy="no-referrer" />'
         : '<span class="cover-placeholder">' + escapeHtml(title.title) + "</span>";
      const draft = title.draft ? '<span class="cover-draft">черновик</span>' : "";
      const rating = title.rating ? '<span class="cover-rating">' + String(title.rating).replace(".", ",") + "</span>" : "";
      return (
         '<span class="' + className + " cover cover--" + title.type + '">' +
         picture + draft + rating +
         '<span class="cover-type">' + TYPES[title.type] + "</span>" +
         "</span>"
      );
   }

   function metaText(title) {
      const parts = [];
      if (title.year) parts.push(title.year);
      const episodes = countEpisodes(title);
      if (episodes) parts.push(episodes + " " + plural(episodes, "серия", "серии", "серий"));
      if (title.watch.length) {
         parts.push(title.watch.length + " " + plural(title.watch.length, "стрим", "стрима", "стримов"));
      }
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

   function seasonButtons(names, active) {
      if (names.length < 2) return "";
      return names
         .map(
            ([value, label]) =>
               '<button class="catalog__filter" type="button" data-season="' + value + '"' +
               ' aria-pressed="' + (value === active) + '">' + escapeHtml(label) + "</button>"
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
                    '<a class="episode" href="#streams/' + stream.id + '" title="' + escapeHtml(stream.title) + '">' +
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
      els.seasons.innerHTML = seasonButtons(title.seasons.map((s, i) => [i, s.name]), active);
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
      return (
         '<div class="links-title title-modal__subtitle">На стримах</div>' +
         '<div class="watch-list">' +
         title.watch
            .map((w) => {
               const what = [];
               if (w.season) what.push(w.season + " сезон");
               if (w.episodes.length) what.push(episodesLabel(w.episodes));
               return (
                  '<a class="watch-row" href="#streams/' + w.stream.id + '">' +
                  '<span class="watch-row__date">' + escapeHtml(formatDate(w.stream.date) || "Дата неизвестна") + "</span>" +
                  (what.length ? '<span class="watch-row__what">' + escapeHtml(what.join(" · ")) + "</span>" : "") +
                  '<span class="watch-row__title">' + escapeHtml(w.stream.title) + "</span>" +
                  "</a>"
               );
            })
            .join("") +
         "</div>"
      );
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
      return m ? m[3] + "." + m[2] + "." + m[1].slice(2) : "";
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
   document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
   });
   // Ушли со страницы (например, открыли серию в плеере) — окно закрываем
   window.addEventListener("hashchange", () => (modal.hidden = true));

   // ================= Ссылки =================

   // Видео с VK — в плеер на сайте, остальное — в новую вкладку
   function linkAttrs(url, time) {
      const vk = String(url).match(/^https?:\/\/(?:[\w-]+\.)?vk(?:video)?\.(?:com|ru)\/.*video(-?\d+_\d+)/);
      const seconds = toSeconds(time);
      if (vk) return 'href="#streams/' + vk[1] + (seconds ? "@" + seconds : "") + '"';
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

   return { TYPES, build, cardHtml, open, close };
})();
