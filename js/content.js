/*
 * Вкладка «Каталог»: как на Кинопоиске — персоны, плитки жанров, ряды «Аниме ›», «Кино ›»…
 * и записи стримов. Нажал на жанр, персону, «›» или ищешь — открывается сетка со всем найденным.
 *
 * Адреса:
 *   #streams                 — каталог
 *   #streams/-123_456        — запись (продолжит с того места, где остановился)
 *   #streams/-123_456@5025   — запись с 1:23:45
 *
 * Записи — data/streams.js (подгружается при первом открытии вкладки).
 * Теги и персоны — data/tags.js. Реакции — из названий записей (js/catalog.js, js/titles.js).
 * Жанры, обложки, рейтинг — data/posters.js (node tools/kp.mjs). Плеер — js/streams.js.
 */
(function () {
   const root = document.getElementById("streams");
   if (!root) return;

   const { simplify, escapeHtml } = window.Zhmil;
   const Player = window.StreamPlayer;
   const Reactions = window.Reactions;
   const POSTERS = window.POSTERS || {};

   const DATA_URL = "./data/streams.js";
   const GRID_PAGE = 48;
   const ROW_SIZE = 20;

   // Жанры Кинопоиска → как подписывать плитку (как на КП — во множественном числе)
   const GENRE_LABELS = {
      комедия: "Комедии",
      драма: "Драмы",
      фэнтези: "Фэнтези",
      боевик: "Боевики",
      ужасы: "Ужасы",
      фантастика: "Фантастика",
      триллер: "Триллеры",
      криминал: "Криминал",
      приключения: "Приключения",
      семейный: "Семейные",
      детектив: "Детективы",
      мелодрама: "Мелодрамы",
      военный: "Военные",
      история: "Исторические",
      документальный: "Документальные",
      биография: "Биографии",
      спорт: "Про спорт",
      музыка: "Музыкальные",
      мюзикл: "Мюзиклы",
      вестерн: "Вестерны",
      детский: "Детские",
   };

   const rules = (window.STREAM_TAGS || []).map((rule) => ({
      name: rule.name,
      group: rule.group === "people" ? "people" : "content",
      avatar: rule.avatar || "",
      types: rule.types || (rule.type ? [rule.type] : []),
      words: (rule.words || []).map(parseWord),
   }));
   const people = rules.filter((r) => r.group === "people");

   let streams = null; // появятся после загрузки data/streams.js
   let streamById = new Map();
   let titles = [];
   let titleById = new Map();
   let genres = []; // плитки: [{ name, count, kind }]
   let loading = null;
   let mineRefreshPending = false;

   const els = {
      list: root.querySelector("[data-list]"),
      search: root.querySelector("[data-search]"),
      browse: root.querySelector("[data-browse]"),
      results: root.querySelector("[data-results]"),
      filterBar: root.querySelector("[data-filter-bar]"),
      context: root.querySelector("[data-context]"),
      count: root.querySelector("[data-catalog-count]"),
      mode: root.querySelector("[data-catalog-mode]"),
      searchMenu: root.querySelector("[data-search-menu]"),
      empty: root.querySelector("[data-empty]"),
   };

   // Пустой фильтр = обычный каталог с рядами
   const filter = { tag: null, person: null, query: "", streamsOnly: false, shownTitles: GRID_PAGE, shownStreams: GRID_PAGE };
   let catalogMode = "all";

   route();
   window.addEventListener("hashchange", route);
   document.addEventListener("tabchange", (e) => {
      if (e.detail === "streams") route();
      else Player.pause();
   });

   els.list.addEventListener("scroll", (event) => {
      if (event.target.matches(".row")) updateCarouselControls(event.target.parentElement);
   }, true);
   window.addEventListener("resize", () => updateCarouselControls());

   function updateCarouselControls(scope = els.list) {
      scope.querySelectorAll("[data-carousel]").forEach((carousel) => {
         const row = carousel.querySelector(".row");
         const previous = carousel.querySelector('[data-scroll="-1"]');
         const next = carousel.querySelector('[data-scroll="1"]');
         const canScroll = row.scrollWidth > row.clientWidth + 1;
         previous.hidden = next.hidden = !canScroll;
         previous.disabled = row.scrollLeft <= 1;
         next.disabled = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      });
   }

   // ================= Данные =================

   function ensureStreams() {
      if (streams) return Promise.resolve();
      if (!loading) {
         els.empty.hidden = false;
         els.empty.textContent = "Загружаю каталог…";
         loading = new Promise((resolve) => {
            const done = () => {
               prepare(window.STREAMS || []);
               render();
               resolve();
            };
            if (window.STREAMS) return done();
            if (window.__zhmilStreamsPromise) {
               window.__zhmilStreamsPromise.then(done).catch(() => {
                  els.empty.hidden = false;
                  els.empty.textContent = "Не удалось загрузить каталог.";
                  resolve();
               });
               return;
            }
            const existing = document.querySelector("script[data-streams-data]");
            const script = existing || document.createElement("script");
            script.addEventListener("load", done, { once: true });
            script.addEventListener("error", () => {
               els.empty.hidden = false;
               els.empty.textContent = "Не удалось загрузить каталог.";
               resolve();
            }, { once: true });
            if (!existing) {
               script.src = DATA_URL;
               script.dataset.streamsData = "true";
               document.head.appendChild(script);
            }
         });
      }
      return loading;
   }

   function carousel(content, label, className) {
      return (
         '<div class="catalog-row' + (className ? " " + className : "") + '" data-carousel>' +
         '<button class="catalog-row__control catalog-row__control--prev" type="button" data-scroll="-1" aria-label="Листать «' +
         escapeHtml(label) +
         '» назад">‹</button>' +
         content +
         '<button class="catalog-row__control catalog-row__control--next" type="button" data-scroll="1" aria-label="Листать «' +
         escapeHtml(label) +
         '» вперёд">›</button>' +
         "</div>"
      );
   }

   function prepare(rawStreams) {
      streams = rawStreams.map(normalizeStream).filter(Boolean);
      streamById = new Map(streams.map((s) => [s.id, s]));
      titles = Reactions.build(streams).map(tagTitle);
      titleById = new Map(titles.map((t) => [t.id, t]));
      if (els.count) els.count.textContent =
         streams.length.toLocaleString("ru-RU") + " записей · " +
         titles.length + " материалов";

      // Запись получает жанры того, что на ней смотрели
      titles.forEach((title) =>
         title.watch.forEach((w) => {
            w.stream.tags = unique(w.stream.tags.concat(title.genreTags));
         })
      );

      // Плитки: сначала наши теги («Аниме», «Подкаст»…), потом жанры Кинопоиска
      const items = titles.concat(streams);
      const count = (name) => items.filter((item) => item.tags.includes(name)).length;
      genres = rules
         .filter((r) => r.group === "content")
         .map((r) => ({ name: r.name, count: count(r.name) }))
         .concat(
            unique(titles.flatMap((t) => t.genreTags))
               .map((name) => ({ name, count: count(name) }))
               .sort((a, b) => b.count - a.count)
         )
         .filter((g) => g.count > 0);
      people.forEach((p) => (p.count = count(p.name)));
   }

   function normalizeStream(raw) {
      if (!/^-?\d+_\d+$/.test(String(raw.id || ""))) return null;
      const text = (raw.title || "") + " " + (raw.description || "");
      return {
         id: raw.id,
         title: raw.title || "Запись стрима",
         date: raw.date || "",
         duration: Number(raw.duration) || 0,
         image: raw.image || "",
         hash: raw.hash || "",
         description: raw.description || "",
         tags: detectTags(text),
         search: simplify(text),
      };
   }

   // Реакция: тег своего типа (аниме → «Аниме»), теги по названию и жанры с Кинопоиска
   function tagTitle(title) {
      const text = title.title + " " + (title.original || "");
      const byType = rules.filter((r) => r.types.includes(title.type)).map((r) => r.name);
      const kp = POSTERS[title.key] || {};
      const genreTags = (kp.genres || []).map((g) => GENRE_LABELS[g]).filter(Boolean);
      return {
         ...title,
         genreTags,
         tags: unique(detectTags(text).concat(byType, genreTags)),
         search: simplify(text),
      };
   }

   // "штеф*" → начало слова, "стас" → слово целиком, "х/ф" → фраза
   function parseWord(word) {
      const prefix = /\*$/.test(word);
      const text = simplify(word.replace(/\*$/, ""));
      return { text, prefix, phrase: text.includes(" ") };
   }

   function detectTags(text) {
      const clean = simplify(text);
      const padded = " " + clean + " ";
      const words = clean.split(" ");
      return rules
         .filter((rule) =>
            rule.words.some((w) =>
               w.phrase
                  ? padded.includes(" " + w.text + (w.prefix ? "" : " "))
                  : words.some((x) => (w.prefix ? x.startsWith(w.text) : x === w.text))
            )
         )
         .map((rule) => rule.name);
   }

   function unique(list) {
      return Array.from(new Set(list));
   }

   // ================= Что показывать =================

   function isBrowsing() {
      return catalogMode === "all" && !filter.tag && !filter.person && !filter.query && !filter.streamsOnly;
   }

   function matches(item) {
      if (filter.tag && !item.tags.includes(filter.tag)) return false;
      if (filter.person && !item.tags.includes(filter.person)) return false;
      if (filter.query && !item.search.includes(filter.query)) return false;
      return true;
   }

   function setFilter(changes) {
      Object.assign(filter, changes, { shownTitles: GRID_PAGE, shownStreams: GRID_PAGE });
      render();
      root.scrollTop = 0;
   }

   function render() {
      if (!streams) return;
      els.empty.hidden = true;
      if (isBrowsing()) renderBrowse();
      else renderResults();
      els.browse.hidden = !isBrowsing();
      els.results.hidden = isBrowsing();
      els.filterBar.hidden = isBrowsing() || catalogMode === "mine";
      renderContext();
      updateCarouselControls();
      if (!document.querySelector(".title-inline")) mineRefreshPending = false;
   }

   // ---------- Каталог рядами ----------

   function renderBrowse() {
      const html = [];

      const recentWorks = titles
         .filter((title) => title.type === "anime" || title.type === "film")
         .slice()
         .sort((a, b) => latestWorkDate(b).localeCompare(latestWorkDate(a)))
         .slice(0, 10);
      if (recentWorks.length) {
         html.push(
            section(
               "Последние 10 работ",
               null,
               carousel(
                  '<div class="row row--featured" tabindex="0" aria-label="Последние работы">' +
                     recentWorks.map(Reactions.featuredCardHtml).join("") +
                     "</div>",
                  "Последние 10 работ",
                  "catalog-row--featured"
               ),
               recentWorks.length,
               "catalog-section--featured"
            )
         );
      }

      const recent = Player.getHistory()
         .filter((entry) => streamById.has(entry.id))
         .slice(0, 10);
      if (recent.length) {
         html.push(
            section(
               "История просмотров",
               null,
               carousel(
                  '<div class="row row--streams" tabindex="0" aria-label="История просмотров">' +
                     recent
                        .map((entry) => streamCardHtml(streamById.get(entry.id), entry.openedAt, "history"))
                        .join("") +
                     "</div>",
                  "История просмотров"
               )
            )
         );
      }

      const films = titles.filter((title) => title.type === "film");
      const filmSplit = Math.ceil(films.length / 2);
      [films.slice(0, filmSplit), films.slice(filmSplit)].forEach((list, index) => {
         if (!list.length) return;
         html.push(
            section(
               index ? "Кино · ещё" : "Кино",
               null,
               carousel(
                  '<div class="row" tabindex="0" aria-label="Кино">' +
                     list.map(Reactions.cardHtml).join("") +
                     "</div>",
                  "Кино"
               ),
               list.length
            )
         );
      });

      if (genres.length) {
         html.push(
            section(
               "Жанры",
               null,
               carousel(
                  '<div class="row row--genres" tabindex="0" aria-label="Жанры">' +
                     genres.map((genre, index) => genreHtml(genre, index)).join("") +
                     "</div>",
                  "Жанры"
               )
            )
         );
      }

      const anime = titles.filter((title) => title.type === "anime");
      if (anime.length) {
         html.push(
            section(
               "Аниме",
               null,
               carousel(
                  '<div class="row" tabindex="0" aria-label="Аниме">' +
                     anime.map(Reactions.cardHtml).join("") +
                     "</div>",
                  "Аниме"
               ),
               anime.length
            )
         );
      }

      const otherReviews = titles.filter((title) =>
         title.type === "series" || title.type === "cartoon" || title.type === "animated"
      );
      if (otherReviews.length) {
         html.push(
            section(
               "Другие обзоры",
               null,
               carousel(
                  '<div class="row" tabindex="0" aria-label="Другие обзоры">' +
                     otherReviews.map(Reactions.cardHtml).join("") +
                     "</div>",
                  "Другие обзоры"
               ),
               otherReviews.length
            )
         );
      }

      html.push(
         section(
            "Записи стримов",
            { streamsOnly: true },
            carousel(
               '<div class="row row--streams" tabindex="0" aria-label="Записи стримов">' +
                  streams.slice(0, ROW_SIZE).map((stream) => streamCardHtml(stream, null, "recordings")).join("") +
                  "</div>",
               "Записи стримов"
            ),
            streams.length
         )
      );

      html.push(
         '<section class="catalog-statistics">' +
            '<div class="catalog-statistics__head"><h2>Статистика каталога</h2><span>по годам и месяцам</span></div>' +
            '<div class="catalog-statistics__grid">' +
               '<div class="catalog-statistics__chart" data-stat-year></div>' +
               '<div class="catalog-statistics__chart" data-stat-month></div>' +
               '<div class="catalog-statistics__chart catalog-statistics__chart--people" data-stat-people></div>' +
            '</div>' +
         '</section>'
      );

      els.browse.innerHTML = html.join("");
      renderStatistics();
   }

   function latestWorkDate(title) {
      const dates = title.watch
         .map((watch) => String(watch.stream && watch.stream.date || ""))
         .filter(Boolean)
         .sort();
      return dates[dates.length - 1] || String(title.year || "0000");
   }

   function renderStatistics() {
      const yearCounts = {};
      const monthCounts = {};
      streams.forEach((stream) => {
         const match = String(stream.date || "").match(/^(\d{4})-(\d{2})/);
         if (!match) return;
         yearCounts[match[1]] = (yearCounts[match[1]] || 0) + 1;
         monthCounts[match[2]] = (monthCounts[match[2]] || 0) + 1;
      });
      const personCounts = people.map((person) => ({
         name: person.name,
         count: person.count || 0,
      })).sort((a, b) => b.count - a.count).slice(0, 8);

      const yearEl = els.browse.querySelector("[data-stat-year]");
      const monthEl = els.browse.querySelector("[data-stat-month]");
      const peopleEl = els.browse.querySelector("[data-stat-people]");
      if (yearEl) yearEl.innerHTML = miniBars("По годам", Object.entries(yearCounts).sort(), "год");
      if (monthEl) monthEl.innerHTML = miniBars("По месяцам", Object.entries(monthCounts).sort((a,b) => a[0].localeCompare(b[0])), "мес.");
      if (peopleEl) peopleEl.innerHTML = miniBars("Чаще всего в кадре", personCounts.map((person) => [person.name, person.count]), "упомин.");
   }

   function miniBars(title, entries, unit) {
      const max = Math.max(...entries.map(([, value]) => value), 1);
      return '<h3>' + escapeHtml(title) + '</h3><div class="mini-bars">' +
         entries.map(([label, value]) =>
            '<div class="mini-bars__item">' +
               '<span>' + escapeHtml(label) + '</span>' +
               '<div class="mini-bars__track"><i style="width:' + Math.max(3, value / max * 100).toFixed(1) + '%"></i></div>' +
               '<strong>' + value + ' ' + escapeHtml(unit) + '</strong>' +
            '</div>'
         ).join("") +
         '</div>';
   }

   // Заголовок ряда: «Аниме ›» — открывает всё
   function section(title, open, body, count, className) {
      const head = open
         ? '<button class="row-head" type="button" data-open=\'' + escapeHtml(JSON.stringify(open)) + "'>" +
           escapeHtml(title) + (count ? " <span>" + count + "</span>" : "") + ' <i aria-hidden="true">›</i></button>'
         : '<div class="row-head">' + escapeHtml(title) + "</div>";
      return '<section class="catalog-section' + (className ? " " + className : "") + '">' + head + body + "</section>";
   }

   function streamCardHtml(stream, openedAt, rowKey) {
      let titleHtml;
      const category = filter.person || filter.tag;
      if (category) {
         const clean = Player.formatStreamTitle(stream.title);
         const segments = clean
            .split(/,(?![^()]*\))/)
            .map((segment) => segment.trim())
            .filter(Boolean);
         const segment = segments.find((part) => detectTags(part).includes(category));
         if (segment) {
            titleHtml = escapeHtml(
               segment
                  .replace(/^(Жмиль\s+(Подкаст|Докаст)\s*)/i, "")
                  .replace(/^(Жмиль\s+(смотрит|общается\s+с)\s*)/i, "")
                  .replace(/^(аниме|сериал|т\/с|х\/ф|д\/ф|к\/ф|м\/ф|мультсериал|мультфильм|мульт|игра|интервью)\s*/i, "")
                  .replace(/\bЖмуз[- ]?ТВ\b/gi, "")
                  .replace(/\s*\([^)]*\)\s*/g, "")
                  .replace(/\s*[-–—]\s*$/, "")
                  .replace(/\s+/g, " ")
                  .trim()
            );
         }
      }
      return Player.cardHtml(stream, {
         titleHtml,
         openedAt,
         hideTags: !isBrowsing(),
         rowKey: rowKey || "filtered:" + (filter.tag || filter.person || "streams"),
      });
   }

   function renderContext() {
      const name = filter.person || filter.tag;
      if (!name) {
         els.context.hidden = true;
         els.context.innerHTML = "";
         return;
      }

      const person = people.find((item) => item.name === name);
      const relatedTitle = titles.find((title) => title.tags.includes(name) && title.poster);
      let artwork;
      if (person && person.avatar) {
         artwork =
            "<span>" +
            escapeHtml(name.charAt(0)) +
            '</span><img src="' +
            escapeHtml(person.avatar) +
            '" alt="" onerror="this.remove()" />';
      } else if (relatedTitle) {
         artwork =
            "<span>" +
            escapeHtml(name.charAt(0)) +
            '</span><img src="' +
            escapeHtml(relatedTitle.poster) +
            '" alt="" onerror="this.remove()" />';
      } else {
         artwork = '<span>' + escapeHtml(name.slice(0, 1)) + "</span>";
      }
      els.context.innerHTML =
         '<span class="catalog-head__context-art' + (person ? " is-person" : "") + '">' +
         artwork +
         "</span><span>" +
         escapeHtml(name) +
         "</span>";
      els.context.hidden = false;
   }

   function personHtml(person) {
      const letter = escapeHtml(person.name.charAt(0));
      const photo = person.avatar
         ? '<img src="' + escapeHtml(person.avatar) + '" alt="" loading="lazy" onerror="this.remove()" />'
         : "";
      return (
         '<button class="person" type="button" data-person="' + escapeHtml(person.name) + '">' +
         '<span class="person__avatar">' + letter + photo + "</span>" +
         '<span class="person__name">' + escapeHtml(person.name) + "</span>" +
         '<span class="person__count">' + person.count + "</span>" +
         "</button>"
      );
   }

   // Плитка жанра: у каждого жанра свой «леттеринг», как на Кинопоиске
   function genreHtml(genre, index) {
      const longest = Math.max(...genre.name.split(/\s+/).map((w) => w.length));
      return (
         '<button class="genre genre--' + genreStyle(genre.name, index) + '" type="button" style="--len:' + longest +
         '" data-tag="' + escapeHtml(genre.name) + '">' +
         '<span class="genre__name">' + escapeHtml(genre.name) + "</span>" +
         '<span class="genre__count">' + genre.count + "</span>" +
         "</button>"
      );
   }

   const GENRE_STYLES = {
      Аниме: "anime",
      Кино: "vcr",
      Сериалы: "serif",
      Мультфильмы: "outline",
      Комедии: "heavy",
      Фэнтези: "gothic",
      Драмы: "condensed",
      "Про спорт": "college",
      Семейные: "outline",
      Ужасы: "horror",
   };
   const FALLBACK_STYLES = ["condensed", "heavy", "serif", "vcr", "outline", "college", "gothic", "thin"];

   function genreStyle(name, index) {
      return GENRE_STYLES[name] || FALLBACK_STYLES[index % FALLBACK_STYLES.length];
   }

   // ---------- Сетка по фильтру ----------

   function renderResults() {
      const chips = [];
      if (filter.tag) chips.push(["tag", filter.tag]);
      if (filter.person) chips.push(["person", filter.person]);
      if (filter.streamsOnly) chips.push(["streamsOnly", "Записи стримов"]);
      if (filter.query) chips.push(["query", "«" + els.search.value.trim() + "»"]);

      els.filterBar.innerHTML =
         '<button class="row-head row-head--back" type="button" data-reset>← Назад</button>' +
         chips
            .filter(([key]) => key !== "tag" && key !== "person")
            .map(
               ([key, label]) =>
                  '<button class="person-chip" type="button" aria-pressed="true" data-drop="' + key + '">' +
                  escapeHtml(label) + " ✕</button>"
            )
            .join("");

      let visibleTitles = filter.streamsOnly ? [] : titles.filter(matches);
      let visibleStreams = streams.filter(matches);
      if (catalogMode === "mine") {
         const favorites = window.Zhmil.readStore("zhmil.favorites");
         const groups = window.Zhmil.MEDIA_STATUSES.map((status) => {
            const groupTitles = titles.filter((title) =>
               window.Zhmil.getMediaStatus("title:" + title.key) === status.id
            );
            const groupStreams = streams.filter((stream) => {
               const savedStatus = window.Zhmil.getMediaStatus("stream:" + stream.id);
               return savedStatus === status.id || (!savedStatus && status.id === "liked" && favorites[stream.id]);
            });
            return '<section class="catalog-section my-list-section"><h2 class="row-head">' +
               escapeHtml(status.label) + ' <span>' + (groupTitles.length + groupStreams.length) + "</span></h2>" +
               (groupTitles.length ? '<div class="catalog__grid">' + groupTitles.map(Reactions.cardHtml).join("") + "</div>" : "") +
               (groupStreams.length ? '<div class="streams__grid">' +
                  groupStreams.map((stream) => streamCardHtml(stream, null, "my:" + status.id)).join("") + "</div>" : "") +
               (!groupTitles.length && !groupStreams.length
                  ? '<p class="my-list-empty">Нажми на карточку и выбери этот статус.</p>'
                  : "") +
               "</section>";
         });
         els.results.innerHTML = groups.join("");
         return;
      } else if (catalogMode === "other") {
         const historyIds = new Set(Player.getHistory().map((entry) => entry.id));
         visibleStreams = visibleStreams.filter((stream) => !historyIds.has(stream.id));
         visibleTitles = [];
      }
      const html = [];

      if (visibleTitles.length) {
         html.push(
            '<section class="catalog-section"><div class="row-head">Что смотрели <span>' + visibleTitles.length + "</span></div>" +
               '<div class="catalog__grid">' +
               visibleTitles.slice(0, filter.shownTitles).map(Reactions.cardHtml).join("") +
               "</div>" +
               (visibleTitles.length > filter.shownTitles
                  ? '<div class="streams__more"><button class="auction-btn" type="button" data-more="titles">Показать ещё</button></div>'
                  : "") +
               "</section>"
         );
      }
      if (visibleStreams.length) {
         html.push(
            '<section class="catalog-section"><div class="row-head">Записи стримов <span>' + visibleStreams.length + "</span></div>" +
               '<div class="streams__grid">' +
               visibleStreams.slice(0, filter.shownStreams).map((stream) => streamCardHtml(stream, null, "filtered")).join("") +
               "</div>" +
               (visibleStreams.length > filter.shownStreams
                  ? '<div class="streams__more"><button class="auction-btn" type="button" data-more="streams">Показать ещё</button></div>'
                  : "") +
               "</section>"
         );
      }
      if (!html.length) html.push('<p class="catalog__empty">Ничего не нашлось</p>');
      els.results.innerHTML = html.join("");
   }

   // ================= Нажатия =================

   els.list.addEventListener("click", (e) => {
      const target = e.target.closest("button, a.stream-card");
      if (!target) return;

      if (target.matches("a.stream-card")) {
         e.preventDefault();
         const stream = streamById.get(target.dataset.streamId);
         if (!stream) return;
         const row = target.closest(".catalog-section");
         let rowKey = target.dataset.rowKey || "row";
         const rowTitle = row && row.querySelector(".row-head");
         if (rowTitle) rowKey = "row:" + simplify(rowTitle.textContent);
         const related = row
            ? [...row.querySelectorAll(".stream-card")].map((card) => streamById.get(card.dataset.streamId)).filter(Boolean)
            : [stream];
         Player.open(stream, null, rowKey, related, target);
      } else if (target.dataset.open) setFilter(JSON.parse(target.dataset.open));
      else if (target.dataset.tag) setFilter({ tag: target.dataset.tag });
      else if (target.dataset.person) setFilter({ person: target.dataset.person });
      else if (target.dataset.scroll) {
         const row = target.closest("[data-carousel]").querySelector(".row");
         row.scrollBy({ left: Number(target.dataset.scroll) * row.clientWidth * 0.8, behavior: "smooth" });
      }
      else if (target.dataset.titleId) Reactions.openInline(titleById.get(target.dataset.titleId), target);
      else if (target.hasAttribute("data-reset")) {
         els.search.value = "";
         setFilter({ tag: null, person: null, query: "", streamsOnly: false });
      } else if (target.dataset.drop) {
         if (target.dataset.drop === "query") els.search.value = "";
         setFilter({ [target.dataset.drop]: target.dataset.drop === "streamsOnly" ? false : target.dataset.drop === "query" ? "" : null });
      } else if (target.dataset.more === "titles") {
         filter.shownTitles += GRID_PAGE;
         render();
      } else if (target.dataset.more === "streams") {
         filter.shownStreams += GRID_PAGE;
         render();
      }
   });

   els.search.addEventListener("input", () => {
      renderSearchMenu();
   });

   els.search.addEventListener("blur", () => setTimeout(() => {
      if (!els.searchMenu.contains(document.activeElement)) els.searchMenu.hidden = true;
   }, 120));

   els.searchMenu.addEventListener("mousedown", (event) => event.preventDefault());

   function renderSearchMenu() {
      const query = simplify(els.search.value);
      if (!query) {
         els.searchMenu.hidden = true;
         return;
      }
      if (!streams) return;
      const titleMatches = titles.filter((title) => title.search.includes(query)).slice(0, 5);
      const streamMatches = streams.filter((stream) => stream.search.includes(query)).slice(0, 5);
      const html = [];
      titleMatches.forEach((title) =>
         html.push('<button class="search-result search-result--title" type="button" data-search-title="' + escapeHtml(title.id) + '">' +
            '<span class="search-result__poster">' +
               (title.poster
                  ? '<img src="' + escapeHtml(title.poster) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
                  : '<span>' + escapeHtml(title.title) + "</span>") +
            "</span><span class=\"search-result__info\"><span>" + escapeHtml(Reactions.TYPES[title.type] || "Фильм") +
               (title.year ? " · " + escapeHtml(title.year) : "") + "</span><strong>" + escapeHtml(title.title) +
            "</strong></span></button>")
      );
      streamMatches.forEach((stream) =>
         html.push('<button class="search-result search-result--stream" type="button" data-search-stream="' + escapeHtml(stream.id) + '">' +
            '<span class="search-result__poster">' +
               (stream.image
                  ? '<img src="' + escapeHtml(stream.image) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
                  : '<span>' + escapeHtml(Player.formatStreamTitle(stream.title)) + "</span>") +
            "</span><span class=\"search-result__info\"><span>Запись стрима" +
               (stream.date ? " · " + escapeHtml(String(stream.date).slice(0, 4)) : "") + "</span><strong>" +
               escapeHtml(Player.formatStreamTitle(stream.title)) +
            "</strong></span></button>")
      );
      els.searchMenu.innerHTML = html.length ? html.join("") : '<p>Ничего не найдено</p>';
      els.searchMenu.hidden = false;
   }

   els.searchMenu.addEventListener("click", (event) => {
      const titleButton = event.target.closest("[data-search-title]");
      const streamButton = event.target.closest("[data-search-stream]");
      if (titleButton) Reactions.openInline(titleById.get(titleButton.dataset.searchTitle), els.searchMenu);
      if (streamButton) {
         const stream = streamById.get(streamButton.dataset.searchStream);
         if (stream) {
            const related = [...els.searchMenu.querySelectorAll("[data-search-stream]")]
               .map((button) => streamById.get(button.dataset.searchStream))
               .filter(Boolean);
            Player.open(stream, null, "search:" + simplify(els.search.value), related, null);
         }
      }
      els.searchMenu.hidden = true;
   });

   els.mode.addEventListener("click", (event) => {
      const button = event.target.closest("[data-mode]");
      if (!button) return;
      catalogMode = button.dataset.mode;
      els.mode.querySelectorAll("[data-mode]").forEach((item) =>
         item.setAttribute("aria-pressed", String(item === button))
      );
      if (catalogMode === "mine") setFilter({ streamsOnly: false, tag: null, person: null, query: "" });
      else setFilter({ streamsOnly: false, tag: null, person: null, query: "" });
   });

   window.addEventListener("zhmil:media-status-change", () => {
      if (catalogMode !== "mine" || !streams) return;
      if (document.querySelector(".title-inline")) {
         mineRefreshPending = true;
         return;
      }
      render();
   });

   window.addEventListener("zhmil:inline-panel-close", () => {
      if (catalogMode === "mine" && mineRefreshPending) {
         mineRefreshPending = false;
         render();
      }
   });

   root.querySelector("[data-catalog-settings]").addEventListener("click", openCatalogSettings);

   function openCatalogSettings() {
      let panel = document.querySelector(".catalog-settings-modal");
      if (!panel) {
         panel = document.createElement("div");
         panel.className = "catalog-settings-modal";
         panel.innerHTML =
            '<button class="catalog-settings-modal__close" type="button" data-settings-close aria-label="Закрыть">×</button>' +
            '<h2>Настройки каталога</h2>' +
            '<p class="catalog-settings-modal__hint">Чтобы загрузить постеры, добавь KP_TOKEN из @poiskkinodev_bot в .env и запусти node tools/kp.mjs. Результаты сохраняются в data/posters.js.</p>' +
            '<label><input type="checkbox" data-show-posters checked> Показывать постеры Кинопоиска</label>' +
            '<label><input type="checkbox" data-show-stream-titles checked> Показывать названия на обложках стримов</label>' +
            '<label>Формат длительности <select data-duration-format><option value="full">14:12:23</option><option value="hours">14 ч</option><option value="human">14 ч 12 мин</option></select></label>' +
            '<button class="catalog-settings-modal__save" type="button" data-settings-save>Сохранить</button>';
         document.body.appendChild(panel);
         panel.querySelector("[data-settings-close]").addEventListener("click", () => panel.remove());
         panel.querySelector("[data-settings-save]").addEventListener("click", () => {
            const saved = {
               showPosters: panel.querySelector("[data-show-posters]").checked,
               showStreamTitles: panel.querySelector("[data-show-stream-titles]").checked,
               durationFormat: panel.querySelector("[data-duration-format]").value,
            };
            localStorage.setItem("zhmil.catalog.settings", JSON.stringify(saved));
            panel.remove();
            render();
         });
      }
      const saved = window.Zhmil.readStore("zhmil.catalog.settings");
      panel.querySelector("[data-show-posters]").checked = saved.showPosters !== false;
      panel.querySelector("[data-show-stream-titles]").checked = saved.showStreamTitles !== false;
      panel.querySelector("[data-duration-format]").value = saved.durationFormat || "human";
      panel.classList.add("is-open");
   }

   // ================= Адреса =================

   function route() {
      // Вкладку переключает js/tabs.js — работаем, только если открыт «Каталог»
      if (root.closest(".tab-panel").getAttribute("aria-hidden") !== "false") return;

      ensureStreams().then(() => {
         const match = location.hash.match(/^#streams\/(-?\d+_\d+)(?:@(\d+))?/);
         if (match) {
            const stream = streamById.get(match[1]) || { id: match[1], title: "Запись стрима", tags: [] };
            Reactions.close();
            const anchor = [...els.list.querySelectorAll("[data-stream-id]")]
               .find((card) => card.dataset.streamId === stream.id);
            const relatedTitle = titles.find((title) => title.watch.some((item) => item.stream.id === stream.id));
            const related = relatedTitle
               ? [...new Map(relatedTitle.watch.map((item) => [item.stream.id, item.stream])).values()]
                  .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")))
               : [stream];
            Player.open(
               stream,
               match[2] !== undefined ? Number(match[2]) : null,
               "address:" + stream.id,
               related,
               anchor
            );
         } else {
            render(); // обновить полоски «досмотрел до…»
         }
      });
   }
})();
