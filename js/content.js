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

   // Ряды постеров на главной странице каталога
   const TYPE_ROWS = [
      ["anime", "Аниме"],
      ["film", "Кино"],
      ["series", "Сериалы"],
      ["cartoon", "Мультфильмы"],
      ["animated", "Мультсериалы"],
   ];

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

   const els = {
      list: root.querySelector("[data-list]"),
      search: root.querySelector("[data-search]"),
      browse: root.querySelector("[data-browse]"),
      results: root.querySelector("[data-results]"),
      filterBar: root.querySelector("[data-filter-bar]"),
      empty: root.querySelector("[data-empty]"),
   };

   // Пустой фильтр = обычный каталог с рядами
   const filter = { tag: null, person: null, query: "", streamsOnly: false, shownTitles: GRID_PAGE, shownStreams: GRID_PAGE };

   route();
   window.addEventListener("hashchange", route);
   document.addEventListener("tabchange", (e) => {
      if (e.detail === "streams") route();
      else Player.pause();
   });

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
            const script = document.createElement("script");
            script.src = DATA_URL;
            script.onload = done;
            script.onerror = done;
            document.head.appendChild(script);
         });
      }
      return loading;
   }

   function prepare(rawStreams) {
      streams = rawStreams.map(normalizeStream).filter(Boolean);
      streamById = new Map(streams.map((s) => [s.id, s]));
      titles = Reactions.build(streams).map(tagTitle);
      titleById = new Map(titles.map((t) => [t.id, t]));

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
      return !filter.tag && !filter.person && !filter.query && !filter.streamsOnly;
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
      els.filterBar.hidden = isBrowsing();
   }

   // ---------- Каталог рядами ----------

   function renderBrowse() {
      const html = [];

      if (people.some((p) => p.count)) {
         html.push(
            section(
               "Персоны",
               null,
               '<div class="row row--people">' +
                  people
                     .filter((p) => p.count)
                     .map(personHtml)
                     .join("") +
                  "</div>"
            )
         );
      }

      if (genres.length) {
         html.push(
            section(
               "Жанры",
               null,
               '<div class="genres">' + genres.map((g, i) => genreHtml(g, i)).join("") + "</div>"
            )
         );
      }

      TYPE_ROWS.forEach(([type, label]) => {
         const list = titles.filter((t) => t.type === type);
         if (!list.length) return;
         const tag = rules.find((r) => r.types.includes(type));
         html.push(
            section(
               label,
               tag ? { tag: tag.name } : null,
               '<div class="row">' + list.slice(0, ROW_SIZE).map(Reactions.cardHtml).join("") + "</div>",
               list.length
            )
         );
      });

      html.push(
         section(
            "Записи стримов",
            { streamsOnly: true },
            '<div class="row row--streams">' + streams.slice(0, ROW_SIZE).map(Player.cardHtml).join("") + "</div>",
            streams.length
         )
      );

      els.browse.innerHTML = html.join("");
   }

   // Заголовок ряда: «Аниме ›» — открывает всё
   function section(title, open, body, count) {
      const head = open
         ? '<button class="row-head" type="button" data-open=\'' + escapeHtml(JSON.stringify(open)) + "'>" +
           escapeHtml(title) + (count ? " <span>" + count + "</span>" : "") + ' <i aria-hidden="true">›</i></button>'
         : '<div class="row-head">' + escapeHtml(title) + "</div>";
      return '<section class="catalog-section">' + head + body + "</section>";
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
         '<button class="row-head row-head--back" type="button" data-reset>← Весь каталог</button>' +
         chips
            .map(
               ([key, label]) =>
                  '<button class="person-chip" type="button" aria-pressed="true" data-drop="' + key + '">' +
                  escapeHtml(label) + " ✕</button>"
            )
            .join("");

      const visibleTitles = filter.streamsOnly ? [] : titles.filter(matches);
      const visibleStreams = streams.filter(matches);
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
               visibleStreams.slice(0, filter.shownStreams).map(Player.cardHtml).join("") +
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
      const target = e.target.closest("button");
      if (!target) return;

      if (target.dataset.open) setFilter(JSON.parse(target.dataset.open));
      else if (target.dataset.tag) setFilter({ tag: target.dataset.tag });
      else if (target.dataset.person) setFilter({ person: target.dataset.person });
      else if (target.dataset.titleId) Reactions.open(titleById.get(target.dataset.titleId));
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
      filter.query = simplify(els.search.value);
      filter.shownTitles = filter.shownStreams = GRID_PAGE;
      render();
   });

   // ================= Адреса =================

   function route() {
      // Вкладку переключает js/tabs.js — работаем, только если открыт «Каталог»
      if (root.closest(".tab-panel").getAttribute("aria-hidden") !== "false") return;

      ensureStreams().then(() => {
         const match = location.hash.match(/^#streams\/(-?\d+_\d+)(?:@(\d+))?/);
         if (match) {
            const stream = streamById.get(match[1]) || { id: match[1], title: "Запись стрима", tags: [] };
            els.list.hidden = true;
            root.classList.add("is-watching");
            Reactions.close();
            Player.open(stream, match[2] !== undefined ? Number(match[2]) : null);
         } else {
            Player.close();
            root.classList.remove("is-watching");
            els.list.hidden = false;
            render(); // обновить полоски «досмотрел до…»
         }
      });
   }
})();
