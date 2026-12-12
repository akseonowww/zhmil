/*
 * Окно «База» расширения: всё, что сборщик сохранил, по каналам.
 *
 * — Сверху в фильтрах — канал: лого, название, @имя, id, сколько видео на VK и в базе. Клик — список каналов с поиском
 *   (удобно, когда их 10+). Рядом «Статистика», «Идеи» и «Словарь».
 * — Словарь — группы имён: «Жмиль» (Жмиль, Жмилевский, Карельский бальзам), «Хесус», … со склонениями. В поиске любое
 *   имя группы находит все. Группа стримера не считается темой, когда таймкоды сопоставляются с названием.
 *   Слово в словарь — выдели его в списке мышью и нажми «+ в словарь».
 * — Идеи: похожие слова (Префаер ≈ Префайр, Штефанов ≈ Штефик) и частые имена, которых нет в словаре.
 * — «Что смотрели»: у каждой части названия и таймкода категория (х/ф, аук, видосы, м/ф, сериал, шоу, игра,
 *   аниме, клип). Определяется сама, в подробностях записи её можно указать руками. Фильтр и статистика — по ним.
 * — Статистика — за все годы, год или месяц: что смотрели (в часах), когда стример запускает эфир, тенденции по годам
 *   (гладкий график) и таблица по годам/месяцам.
 * — Найденное поиском подсвечивается. Платные (VK Donut) — с плашкой «подписка» и фильтром.
 * — Название делится на части, у каждой свой цвет; под ним — линия таймкодов. Наведение на часть подсвечивает её куски.
 * — Названия без тем («Live: Карельский бальзам») — красным. «К одному стилю» — titles.js.
 * — Клик по строке — подробности: правка названия, «что смотрели», свои таймкоды (начало, конец, название, что это),
 *   описание. ▶ и клик по таймкоду — плеер VK справа внизу, качество — лучшее на VK (по умолчанию FullHD).
 * — Время везде в одном виде: 00:00:00 - 00:00:00, цифры одной ширины. Время эфира — по Москве.
 *
 * Данные — chrome.storage.local, ключ = канал («@karelian_balsam»):
 *   { complete, style, names: [словарь], channel: { id, name, photo, screen, total }, streams: { id: запись } }.
 */
(() => {
   const Titles = window.ZhmilTitles;
   const PAGE = 120;
   const PALETTE = ["#7dd3fc", "#f9a8d4", "#86efac", "#fcd34d", "#c4b5fd", "#fdba74", "#5eead4", "#bef264", "#f0abfc", "#a5b4fc"];
   const DEFAULT_NAMES = { "@karelian_balsam": "Жмиль" }; // подпись канала, если в окне расширения не задана
   // Словарь по умолчанию: группы имён. streamer — сам стример (не тема, снимается перед категорией)
   const DEFAULT_DICT = {
      "@karelian_balsam": [
         { name: "Жмиль", words: ["Жмиль", "Жмилевский", "Карельский бальзам"], streamer: true },
         { name: "Хесус", words: ["Хесус", "JesusAVGN"] },
      ],
   };
   const OTHER = Titles.OTHER; // «другое»
   const KINDS = Titles.KINDS; // х/ф, аук, видосы, м/ф, сериал, шоу, игра, аниме, клип
   // Цвета категорий — проверенная палитра для тёмного фона (8 цветов различимы и при дальтонизме); клип и другое — серые
   const KIND_COLORS = {
      "х/ф": "#338ced",
      "м/ф": "#e76624",
      аниме: "#00a888",
      сериал: "#d28e05",
      игра: "#e24d8b",
      видосы: "#0aac23",
      аук: "#9887ef",
      шоу: "#eb6263",
      клип: "#a1a1aa",
      другое: "#52525b",
   };
   const CHART_KINDS = ["х/ф", "м/ф", "аниме", "сериал", "игра", "видосы", "аук", "шоу"]; // не больше 8 линий
   const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
   // Качество плеера VK: hd=4 — 1920×1080, 3 — 1280×720, 2 — 853×480, 1 — 640×360
   const QUALITIES = [
      { q: 1080, hd: 4, label: "FullHD 1080p" },
      { q: 720, hd: 3, label: "HD 720p" },
      { q: 480, hd: 2, label: "480p" },
      { q: 360, hd: 1, label: "360p" },
   ];
   const LIVE = new Set(["postlive", "failed", "started"]);
   const FILTERS = [
      { id: "all", label: "Все", test: () => true },
      { id: "notopics", label: "Без тем", dot: "var(--bad)", test: (e, i) => !i.topics, hint: "Название без тем — например, «Live: Карельский бальзам»" },
      { id: "nochapters", label: "Без таймкодов", dot: "var(--warn)", test: (e) => !e.chapters || !e.chapters.length },
      { id: "offstyle", label: "Не в одном стиле", dot: "var(--muted)", test: (e, i) => i.topics && e.title !== i.styled && e.renamed !== "manual", hint: "«К одному стилю» поменяет их" },
      { id: "renamed", label: "Переименованы", dot: "var(--ok)", test: (e, i) => e.title !== i.original, hint: "Название отличается от VK — исходное сохранено" },
      { id: "own", label: "Свои таймкоды", dot: "var(--info)", test: (e) => Boolean(e.chaptersEdited), hint: "Таймкоды поправлены здесь — сборщик их не трогает" },
      { id: "novideo", label: "Видео нет", dot: "var(--bad)", test: (e) => e.quality === 0, hint: "Эфир не записался на VK (failed) — смотреть нечего" },
      { id: "paid", label: "Платные", dot: "var(--donut)", test: (e) => Boolean(e.paid), hint: "По подписке VK Donut — уже нарезанное, можно предлагать подписку" },
   ];
   const OPTIONAL_FILTERS = new Set(["own", "novideo", "paid"]); // показываем, только если такие есть

   const $ = (id) => document.getElementById(id);
   const listEl = $("list");
   const emptyEl = $("empty");
   const tipEl = $("tip");
   const searchEl = $("search");
   const styleBtn = $("style");
   const autoStyle = $("autostyle");
   const panelEl = $("panel");
   const dockEl = $("dock");

   const state = {
      channels: new Map(), // handle → { name, record }
      current: "",
      filter: "all",
      kind: "", // фильтр «что смотрели»
      query: "",
      open: new Set(),
      editing: new Set(), // записи, у которых открыт редактор таймкодов
      drafts: new Map(), // id → строки редактора таймкодов (не теряются, если база обновилась)
      titleDrafts: new Map(), // id → недописанное название
      focusTitle: "",
      panel: "", // "stats" | "ideas" | "dict"
      rows: [],
      shown: 0,
      terms: [], // что подсвечивать: слова поиска и их синонимы из словаря
      player: null, // { entry, start }
      quality: 0, // выбранное в плеере качество (0 — лучшее у видео, не выше FullHD)
      full: false, // плеер развёрнут
      period: { year: "", month: "" }, // статистика: год и месяц
      hiddenLines: new Set(["видосы", "аук", "шоу"]), // скрытые линии на графике тенденций
      picker: false, // открыт список каналов
   };
   const infoCache = new WeakMap();
   let dictCache = { record: null, value: null };
   let ideasCache = { record: null, value: null };

   init();

   async function init() {
      const [all, sync] = await Promise.all([chrome.storage.local.get(null), chrome.storage.sync.get("channels")]);
      const names = Object.assign({}, DEFAULT_NAMES);
      (sync.channels || []).forEach((c) => c && c.handle && c.name && (names[c.handle] = c.name));
      Object.keys(all)
         .filter(isChannelKey)
         .forEach((handle) => state.channels.set(handle, { name: names[handle] || handle, record: all[handle] }));
      const wanted = decodeURIComponent(location.hash.slice(1));
      state.current = state.channels.has(wanted) ? wanted : biggestChannel();
      bind();
      render();

      // Сборщик или другая вкладка поменяли базу — обновляемся на месте
      chrome.storage.onChanged.addListener((changes, area) => {
         if (area !== "local") return;
         let touched = false;
         Object.entries(changes).forEach(([key, change]) => {
            if (!isChannelKey(key)) return;
            touched = true;
            if (change.newValue) {
               const known = state.channels.get(key);
               state.channels.set(key, { name: known ? known.name : names[key] || key, record: change.newValue });
            } else state.channels.delete(key);
         });
         if (!touched) return;
         if (!state.channels.has(state.current)) state.current = biggestChannel();
         render(true);
      });
   }

   function isChannelKey(key) {
      return key.startsWith("@");
   }

   function biggestChannel() {
      let best = "";
      let size = -1;
      state.channels.forEach((c, handle) => {
         const n = Object.keys((c.record && c.record.streams) || {}).length;
         if (n > size) {
            best = handle;
            size = n;
         }
      });
      return best;
   }

   function record() {
      const c = state.channels.get(state.current);
      return (c && c.record) || { streams: {} };
   }

   function channelLabel() {
      const c = state.channels.get(state.current);
      return c && c.name !== state.current ? c.name : "";
   }

   function entries() {
      return Object.values(record().streams || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0) || String(b.date).localeCompare(String(a.date)));
   }

   // ---------- Словарь канала ----------

   // Группы словаря: свои из базы; старый словарь (names) — одной группой стримера; иначе по умолчанию
   function dictGroups(rec) {
      if (Array.isArray(rec.dict)) return rec.dict;
      if (Array.isArray(rec.names)) return [{ name: rec.names[0] || "Стример", words: rec.names, streamer: true }];
      if (DEFAULT_DICT[state.current]) return DEFAULT_DICT[state.current];
      const names = [channelLabel(), rec.channel && rec.channel.name].filter(Boolean).filter((n, i, a) => a.indexOf(n) === i);
      return names.length ? [{ name: names[0], words: names, streamer: true }] : [];
   }

   function dict() {
      const rec = record();
      if (dictCache.record === rec) return dictCache.value;
      const groups = dictGroups(rec).map((g) => {
         const forms = Titles.forms(g.words || []);
         const lower = forms.map(norm);
         const tokens = new Set(lower.flatMap((f) => f.split(/[^a-zа-я0-9]+/)).filter((w) => w.length > 1));
         return { name: g.name, words: g.words || [], streamer: Boolean(g.streamer), forms, lower, tokens };
      });
      const wordGroup = new Map(); // слово или форма → номер группы
      groups.forEach((g, index) => {
         g.lower.forEach((f) => wordGroup.has(f) || wordGroup.set(f, index));
         g.tokens.forEach((t) => t.length > 2 && !wordGroup.has(t) && wordGroup.set(t, index));
      });
      const streamer = groups.filter((g) => g.streamer).flatMap((g) => g.lower);
      dictCache = { record: rec, value: { groups, wordGroup, lower: streamer } };
      return dictCache.value;
   }

   function norm(text) {
      return String(text || "").toLowerCase().replace(/ё/g, "е");
   }

   // ---------- Что известно о записи (считаем один раз на объект) ----------

   function info(entry) {
      let i = infoCache.get(entry);
      if (i) return i;
      const d = dict();
      const original = entry.original || entry.title;
      const split = Titles.split(entry.title);
      const chapters = entry.chapters || [];
      const autoKinds = split.parts.map((part) => Titles.kindOf(part, d.lower) || "");
      const partKinds = split.parts.map((part, index) => Titles.fixKind(entry.kinds && entry.kinds[Titles.partKey(part)]) || autoKinds[index]);
      const match = Titles.matchChapters(split.parts, chapters, d.lower);
      const chapterKinds = chapters.map((chapter, index) => {
         const fromPart = match[index] >= 0 ? partKinds[match[index]] : "";
         return Titles.fixKind(chapter[3]) || (fromPart && fromPart !== OTHER ? fromPart : Titles.kindOf(chapter[2], d.lower)) || "";
      });
      const topics = Titles.hasTopics(entry.title);
      const kinds = new Set(partKinds.concat(chapterKinds).filter((k) => k && k !== OTHER));
      if (topics && partKinds.some((k) => !k || k === OTHER)) kinds.add(OTHER);
      i = {
         original,
         parts: split.parts,
         seps: split.seps,
         topics,
         styled: Titles.normalize(original, entry.date),
         match,
         autoKinds,
         partKinds,
         chapterKinds,
         kinds,
         search: norm([entry.title, original, entry.description, chapters.map((c) => c[2]).join(" ")].join("\n")),
      };
      infoCache.set(entry, i);
      return i;
   }

   function isLive(entry) {
      if ("live" in entry && entry.live !== undefined) return LIVE.has(entry.live);
      return /^live\s*:/i.test(entry.original || entry.title || "");
   }

   // ---------- Отрисовка ----------

   function render(keepPlace) {
      const all = entries();
      const filter = FILTERS.find((f) => f.id === state.filter) || FILTERS[0];
      const words = norm(state.query).split(/\s+/).filter(Boolean);
      const d = dict();
      state.terms = searchTerms(words, d);
      const counts = {};
      const kindCounts = {};
      FILTERS.forEach((f) => (counts[f.id] = 0));
      state.rows = all.filter((entry) => {
         const i = info(entry);
         FILTERS.forEach((f) => f.test(entry, i) && counts[f.id]++);
         i.kinds.forEach((k) => (kindCounts[k] = (kindCounts[k] || 0) + 1));
         return filter.test(entry, i) && (!state.kind || i.kinds.has(state.kind)) && words.every((w) => matches(i.search, w, d));
      });
      renderFilters(counts, kindCounts, all);
      renderActions(counts);
      renderPanel(all);

      const scroll = window.scrollY;
      const shown = keepPlace ? Math.max(state.shown, PAGE) : PAGE;
      listEl.textContent = "";
      state.shown = 0;
      more(shown);
      if (keepPlace) window.scrollTo(0, scroll);

      emptyEl.hidden = state.rows.length > 0;
      emptyEl.textContent = "";
      if (!state.channels.size) {
         emptyEl.append(h("b", {}, "База пока пустая"), "Открой окно расширения и нажми «Обновить» у канала — или ⟳ над плеером на странице видео.");
      } else if (!state.rows.length) {
         emptyEl.append(h("b", {}, "Ничего не нашлось"), state.query ? "Попробуй другие слова." : "В этом фильтре пусто.");
      }

      if (state.focusTitle) {
         const input = listEl.querySelector('.row[data-id="' + cssEscape(state.focusTitle) + '"] .edit input');
         state.focusTitle = "";
         if (input) {
            input.focus();
            input.select();
         }
      }
   }

   // Слово поиска: если оно из словаря (в любом склонении) — подходит любое имя этой группы
   function matches(text, word, d) {
      const g = d.wordGroup.get(word);
      if (g == null) return text.includes(word);
      const group = d.groups[g];
      return group.lower.some((form) => text.includes(form)) || [...group.tokens].some((t) => t.length > 3 && text.includes(t));
   }

   // Что подсвечивать: слова поиска, а для слов из словаря — все формы их группы
   function searchTerms(words, d) {
      const out = new Set();
      words.forEach((w) => {
         out.add(w);
         const g = d.wordGroup.get(w);
         if (g != null) {
            d.groups[g].lower.forEach((f) => out.add(f));
            d.groups[g].tokens.forEach((t) => t.length > 3 && out.add(t));
         }
      });
      return [...out].filter(Boolean).sort((a, b) => b.length - a.length);
   }

   // Текст с подсветкой найденного (<mark>), ё и е — одно и то же
   function marked(text, terms) {
      const value = String(text == null ? "" : text);
      terms = terms || state.terms;
      if (!terms.length || !value) return document.createTextNode(value);
      const pattern = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/е/g, "[её]")).join("|");
      const re = new RegExp(pattern, "gi");
      const fragment = document.createDocumentFragment();
      let last = 0;
      value.replace(re, (m, offset) => {
         if (!m) return m;
         if (offset > last) fragment.append(value.slice(last, offset));
         fragment.appendChild(h("mark", {}, m));
         last = offset + m.length;
         return m;
      });
      if (last < value.length) fragment.append(value.slice(last));
      return fragment;
   }

   function more(count) {
      const next = state.rows.slice(state.shown, state.shown + count);
      const fragment = document.createDocumentFragment();
      next.forEach((entry) => fragment.appendChild(row(entry)));
      listEl.appendChild(fragment);
      state.shown += next.length;
   }

   function rerenderRow(id) {
      const entry = record().streams[id];
      const old = listEl.querySelector('.row[data-id="' + cssEscape(id) + '"]');
      if (entry && old) old.replaceWith(row(entry));
   }

   // Список каналов: открывается кликом по карточке канала, с поиском — удобно, когда каналов 10+
   function channelPicker() {
      const box = h("div", { class: "picker", role: "dialog", "aria-label": "Каналы" });
      const input = h("input", { placeholder: "Канал: название или @имя", "aria-label": "Найти канал", spellcheck: "false" });
      const list = h("div", { class: "picker-list", role: "listbox" });
      let active = 0;
      let items = [];
      const choose = (handle) => {
         state.picker = false;
         if (handle !== state.current) {
            state.current = handle;
            state.open.clear();
            state.editing.clear();
            state.kind = "";
            state.period = { year: "", month: "" };
            history.replaceState(null, "", "#" + encodeURIComponent(handle));
            window.scrollTo(0, 0);
         }
         render();
      };
      const paint = () => {
         const q = norm(input.value.trim());
         const all = [...state.channels.entries()]
            .map(([handle, c]) => ({ handle, c, ch: (c.record && c.record.channel) || {}, n: Object.keys((c.record && c.record.streams) || {}).length }))
            .sort((a, b) => b.n - a.n);
         items = all.filter((x) => !q || norm([x.handle, x.c.name, x.ch.name].join(" ")).includes(q));
         active = Math.min(active, Math.max(0, items.length - 1));
         list.textContent = "";
         items.forEach((x, index) => {
            const name = x.ch.name || x.c.name || x.handle;
            const label = x.c.name && x.c.name !== x.handle && x.c.name !== name ? x.c.name : "";
            const item = h(
               "button",
               { class: "picker-item" + (index === active ? " active" : "") + (x.handle === state.current ? " current" : ""), type: "button", role: "option", "aria-selected": String(x.handle === state.current) },
               avatar(x.ch.photo, name),
               h("span", { class: "ch-text" }, h("span", { class: "ch-name" }, h("b", {}, name), label ? h("span", {}, label) : null), h("span", { class: "ch-meta" }, x.handle + " · в базе " + fmt(x.n) + (x.ch.total ? " · на VK " + fmt(x.ch.total) : "")))
            );
            item.onclick = () => choose(x.handle);
            list.appendChild(item);
         });
         if (!items.length) list.appendChild(h("div", { class: "note pad" }, "Нет такого канала. Новый добавляется в окне расширения."));
      };
      input.oninput = () => {
         active = 0;
         paint();
      };
      input.onkeydown = (e) => {
         if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length);
            paint();
            const el = list.children[active];
            if (el) el.scrollIntoView({ block: "nearest" });
         } else if (e.key === "Enter" && items[active]) choose(items[active].handle);
         else if (e.key === "Escape") {
            state.picker = false;
            render(true);
         }
      };
      paint();
      box.append(input, list);
      setTimeout(() => input.focus(), 0);
      return box;
   }

   function avatar(photo, name) {
      return photo
         ? h("img", { class: "avatar", src: photo, alt: "", referrerpolicy: "no-referrer" })
         : h("span", { class: "avatar letter" }, (String(name || "?").replace(/^@/, "")[0] || "?").toUpperCase());
   }

   // Канал — первым в фильтрах: лого, название, @имя, id, сколько видео на VK и в базе. Клик — список каналов
   function channelCard(all) {
      const rec = record();
      const ch = rec.channel || {};
      const ownerId = ch.id || (all[0] && String(all[0].id).split("_")[0]) || "";
      const label = channelLabel();
      const name = ch.name || label || state.current;
      const withChapters = all.filter((e) => e.chapters && e.chapters.length).length;
      const paid = all.filter((e) => e.paid).length;
      const total = Number(ch.total) || 0;
      const meta = [
         state.current,
         ownerId ? "id " + ownerId : "",
         "на VK " + (total ? fmt(total) : "—"),
         "в базе " + fmt(all.length),
         "с ТК " + fmt(withChapters),
         paid ? "платных " + fmt(paid) + (ch.donut && ch.donut.price ? " · подписка " + ch.donut.price + " ₽/мес" : "") : "",
      ].filter(Boolean);
      const wrap = h("div", { class: "channel-wrap" });
      const button = h(
         "button",
         { class: "channel", type: "button", "aria-expanded": String(state.picker), title: (state.channels.size > 1 ? "Другой канал (" + state.channels.size + ")" : "Канал") + (ch.updatedAt ? " · данные канала от " + new Date(ch.updatedAt).toLocaleString("ru-RU") : "") },
         avatar(ch.photo, name),
         h("span", { class: "ch-text" }, h("span", { class: "ch-name" }, h("b", {}, name), label && label !== name ? h("span", {}, label) : null), h("span", { class: "ch-meta" }, meta.join(" · ")))
      );
      if (total && all.length < total) button.appendChild(h("span", { class: "badge warn", title: "На VK больше видео, чем в базе — нажми «Обновить» в окне расширения" }, "+" + fmt(total - all.length)));
      if (!rec.complete) button.appendChild(h("span", { class: "badge muted", title: "Сбор не дошёл до конца канала" }, "не весь"));
      if (state.channels.size > 1) button.appendChild(h("span", { class: "caret", "aria-hidden": "true" }, "▾"));
      button.onclick = () => {
         state.picker = !state.picker;
         render(true);
      };
      const vk = link("https://vkvideo.ru/" + state.current, "Канал на VK");
      wrap.append(button, vk);
      if (state.picker) wrap.appendChild(channelPicker());
      return wrap;
   }

   function renderFilters(counts, kindCounts, all) {
      const box = $("filters");
      box.textContent = "";
      if (state.channels.size) box.append(channelCard(all), h("span", { class: "divider" }));
      FILTERS.forEach((f) => {
         if (OPTIONAL_FILTERS.has(f.id) && !counts[f.id] && state.filter !== f.id) return;
         const chip = h(
            "button",
            { class: "chip", type: "button", "aria-pressed": String(state.filter === f.id), title: f.hint || "" },
            f.dot ? h("span", { class: "dot", style: "background:" + f.dot }) : null,
            f.label,
            h("b", {}, fmt(counts[f.id]))
         );
         chip.onclick = () => {
            state.filter = state.filter === f.id && f.id !== "all" ? "all" : f.id;
            render();
         };
         box.appendChild(chip);
      });
      const tools = h("span", { class: "tools" });
      const d = dict();
      const tool = (id, label, iconName, extra, title) => {
         const b = h("button", { class: "btn small" + (state.panel === id ? " on" : ""), type: "button", "aria-pressed": String(state.panel === id), title: title || "" }, icon(iconName), label, extra);
         b.onclick = () => togglePanel(id);
         return b;
      };
      tools.append(
         tool("stats", "Статистика", "stats"),
         tool("ideas", "Идеи", "idea", null, "Похожие слова и частые имена — что добавить в словарь"),
         tool("dict", "Словарь", "dict", h("span", { class: "count" }, String(d.groups.length)), d.groups.map((g) => g.name).join(", "))
      );
      if (state.channels.size) box.appendChild(tools);

      // Что смотрели: х/ф, аук, видосы…
      const kindsBox = $("kinds");
      kindsBox.textContent = "";
      if (!state.channels.size) return;
      kindsBox.appendChild(h("span", { class: "label" }, "Что смотрели"));
      KINDS.concat(OTHER).forEach((kind) => {
         const n = kindCounts[kind] || 0;
         if (!n && state.kind !== kind) return;
         const chip = h(
            "button",
            { class: "chip", type: "button", "aria-pressed": String(state.kind === kind), title: kind === OTHER ? "Части названия без категории: подкасты, общение, новости…" : "Записи, где есть " + kind },
            h("span", { class: "dot", style: "background:" + KIND_COLORS[kind] }),
            kind,
            h("b", {}, fmt(n))
         );
         chip.onclick = () => {
            state.kind = state.kind === kind ? "" : kind;
            render();
         };
         kindsBox.appendChild(chip);
      });
   }

   function togglePanel(name) {
      state.panel = state.panel === name ? "" : name;
      render(true);
   }

   function renderActions(counts) {
      const n = counts.offstyle;
      styleBtn.textContent = "";
      styleBtn.append("К одному стилю", h("span", { class: "count" }, String(n)));
      styleBtn.disabled = !n;
      styleBtn.title = n ? "Привести " + n + " " + plural(n, "название", "названия", "названий") + " к одному виду. Исходные с VK сохранятся, можно отменить" : "Все названия уже в одном стиле";
      autoStyle.checked = Boolean(record().style);
      autoStyle.disabled = !state.channels.size;
      $("json").disabled = $("js").disabled = !state.channels.size;
   }

   // ---------- Панель: статистика и словарь ----------

   function renderPanel(all) {
      panelEl.hidden = !state.panel || !state.channels.size;
      panelEl.textContent = "";
      if (panelEl.hidden) return;
      if (state.panel === "stats") panelEl.appendChild(statsView(all));
      else if (state.panel === "ideas") panelEl.appendChild(ideasView(all));
      else panelEl.appendChild(dictView(all));
   }

   function statsView(allEntries) {
      const wrap = h("div", { class: "stats" });
      const years = [...new Set(allEntries.map((e) => String(e.date || "").slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort();
      const { year, month } = state.period;
      const all = allEntries.filter((e) => {
         const d = String(e.date || "");
         return (!year || d.startsWith(year)) && (!month || d.slice(5, 7) === month);
      });

      // Период: за какие годы статистика, выбор года и месяца
      const range = year ? (month ? MONTHS[Number(month) - 1] + " " + year : year + " год") : years.length ? (years.length > 1 ? years[0] + "–" + years[years.length - 1] : years[0]) : "—";
      const head = h("div", { class: "stats-head" }, h("h2", {}, "Статистика за " + range), h("span", { class: "dim" }, fmt(all.length) + " " + plural(all.length, "запись", "записи", "записей")));
      const yearsRow = h("div", { class: "period" });
      const periodChip = (label, active, onClick, title) => {
         const b = h("button", { class: "chip", type: "button", "aria-pressed": String(active), title: title || "" }, label);
         b.onclick = onClick;
         return b;
      };
      yearsRow.appendChild(periodChip("Все годы", !year, () => setPeriod("", "")));
      years
         .slice()
         .reverse()
         .forEach((y) => yearsRow.appendChild(periodChip(y, year === y, () => setPeriod(year === y ? "" : y, ""), fmt(allEntries.filter((e) => String(e.date).startsWith(y)).length) + " записей")));
      wrap.append(head, yearsRow);
      if (year) {
         const monthsRow = h("div", { class: "period" });
         monthsRow.appendChild(periodChip("Весь год", !month, () => setPeriod(year, "")));
         MONTHS.forEach((name, index) => {
            const m = pad(index + 1);
            const n = allEntries.filter((e) => String(e.date).startsWith(year + "-" + m)).length;
            if (n) monthsRow.appendChild(periodChip(name, month === m, () => setPeriod(year, month === m ? "" : m), fmt(n) + " записей"));
         });
         wrap.appendChild(monthsRow);
      }

      const grid = h("div", { class: "stats-grid" });

      // Что смотрели: записей, частей, часов по таймкодам
      const byKind = {};
      KINDS.concat(OTHER).forEach((k) => (byKind[k] = { streams: 0, parts: 0, seconds: 0 }));
      let chapterSeconds = 0;
      all.forEach((entry) => {
         const i = info(entry);
         i.kinds.forEach((k) => byKind[k] && byKind[k].streams++);
         if (i.topics) i.partKinds.forEach((k) => byKind[k || OTHER].parts++);
         (entry.chapters || []).forEach((c, index) => {
            const seconds = Math.max(0, (c[1] || entry.duration || 0) - c[0]);
            chapterSeconds += seconds;
            byKind[i.chapterKinds[index] || OTHER].seconds += seconds;
         });
      });
      const maxSeconds = Math.max(1, ...Object.values(byKind).map((v) => v.seconds));
      const table = h("div", { class: "table kind-table", role: "table" });
      table.append(...["", "что", "записей", "частей", "часов", ""].map((t, i) => h("span", { class: "th" + (i >= 2 && i <= 4 ? " num" : "") }, t)));
      KINDS.concat(OTHER).forEach((k) => {
         const v = byKind[k];
         const pick = () => {
            state.kind = state.kind === k ? "" : k;
            render(true);
         };
         const cells = [
            h("span", { class: "dot-cell" }, h("i", { style: "background:" + KIND_COLORS[k] })),
            h("span", { class: "name" }, k),
            h("span", { class: "num" }, fmt(v.streams)),
            h("span", { class: "num" }, fmt(v.parts)),
            h("span", { class: "num mono" }, hoursText(v.seconds)),
            h("span", { class: "meter" }, h("i", { style: "width:" + pct(v.seconds / maxSeconds) + ";background:" + KIND_COLORS[k] })),
         ];
         cells.forEach((cell) => {
            cell.classList.add("cell");
            if (state.kind === k) cell.classList.add("on");
            cell.onclick = pick;
            cell.title = k + ": " + fmt(v.streams) + " записей, " + fmt(v.parts) + " частей, " + hoursText(v.seconds) + " по таймкодам";
         });
         table.append(...cells);
      });
      grid.appendChild(
         card(
            "Что смотрели",
            table,
            h("div", { class: "note" }, "Часы — по таймкодам, всего " + hoursText(chapterSeconds) + ". Клик по строке — фильтр. Категорию части можно поправить в подробностях записи.")
         )
      );

      // Когда стример запускает эфир (по Москве)
      const lives = all.filter((e) => e.ts && isLive(e));
      const who = (dict().groups.find((g) => g.streamer) || {}).name || channelLabel() || "стример";
      const when = h("div", { class: "when-stats" });
      if (lives.length) {
         const hours = new Array(24).fill(0);
         const startMinutes = [];
         const endMinutes = [];
         let durationSum = 0;
         lives.forEach((e) => {
            const start = minutesOfDay(e.ts);
            hours[Math.floor(start / 60)]++;
            startMinutes.push(start);
            if (e.duration) {
               endMinutes.push(minutesOfDay(e.ts + e.duration));
               durationSum += e.duration;
            }
         });
         const peak = hours.indexOf(Math.max(...hours));
         const max = Math.max(...hours);
         const bars = h("div", { class: "hours" });
         hours.forEach((n, hour) => {
            bars.appendChild(
               h("span", { class: "hour" + (hour === peak ? " peak" : ""), title: pad(hour) + ":00-" + pad((hour + 1) % 24) + ":00 — " + n + " " + plural(n, "эфир", "эфира", "эфиров") }, h("i", { style: "height:" + pct(n / max) }), h("small", {}, hour % 3 === 0 ? pad(hour) : ""))
            );
         });
         const last = h("div", { class: "table last", role: "table" });
         lives.slice(0, 8).forEach((e) => {
            const s = msk(e.ts);
            last.append(
               h("span", { class: "mono" }, s.date),
               h("span", { class: "mono" }, s.time.slice(0, 5), chevron(), e.duration ? msk(e.ts + e.duration).time.slice(0, 5) : "…"),
               h("span", { class: "mono dim" }, clockNode(e.duration)),
               h("span", { class: "dim cut", title: e.title }, e.title)
            );
         });
         when.append(
            bars,
            h("div", { class: "facts" },
               fact("Чаще всего начинает", pad(peak) + ":00-" + pad((peak + 1) % 24) + ":00"),
               fact("В среднем начало", hhmm(circularMean(startMinutes))),
               endMinutes.length ? fact("В среднем конец", hhmm(circularMean(endMinutes))) : null,
               durationSum ? fact("Средний эфир", clock(durationSum / endMinutes.length)) : null
            ),
            last,
            h("div", { class: "note" }, "По " + fmt(lives.length) + " " + plural(lives.length, "эфиру", "эфирам", "эфирам") + ", время по Москве. Начало — когда VK запустил эфир, конец — начало + длительность записи. " + (all.some((e) => !("live" in e)) ? "У части старых записей не известно, эфир это или загруженное видео: «Обновить» в окне расширения допишет." : ""))
         );
      } else {
         when.appendChild(h("div", { class: "note" }, "Пока не знаю время эфиров" + (year ? " за этот период" : "") + ": нажми «Обновить» в окне расширения — сборщик допишет начало и конец у каждой записи эфира."));
      }
      grid.appendChild(card("Когда " + who + " запускает стрим", when));

      // База: сколько чего и какое качество
      const q = { FullHD: 0, HD: 0, SD: 0, обработка: 0, "видео нет": 0, "не знаю": 0 };
      all.forEach((e) => q[qualityGroup(e.quality)]++);
      const base = h(
         "div",
         { class: "facts" },
         fact("Всего", fmt(all.length)),
         fact("Эфиров", fmt(lives.length)),
         fact("С таймкодами", fmt(all.filter((e) => e.chapters && e.chapters.length).length)),
         fact("Свои таймкоды", fmt(all.filter((e) => e.chaptersEdited).length)),
         fact("Платные", fmt(all.filter((e) => e.paid).length)),
         fact("Без тем", fmt(all.filter((e) => !info(e).topics).length)),
         fact("Часов записей", fmt(Math.round(all.reduce((sum, e) => sum + (e.duration || 0), 0) / 3600)))
      );
      const quality = h("div", { class: "facts" }, ...Object.entries(q).filter(([, n]) => n).map(([label, n]) => fact(label, fmt(n))));
      grid.appendChild(card("База", base, h("div", { class: "label sub" }, "Качество на VK"), quality, h("div", { class: "note" }, "«Видео нет» — эфир не записался (VK: failed). «Не знаю» — записи старше этой версии сборщика, плеер для них берёт FullHD.")));

      // Тенденции: сколько х/ф, м/ф, аниме… по годам (или по месяцам выбранного года) — гладкие линии + таблица
      // Годы подряд — от первого, где записей хотя бы 5 (одиночные даты вроде 1992 — опечатки в названиях)
      const solidYears = years.filter((y) => allEntries.filter((e) => String(e.date).startsWith(y)).length >= 5);
      const chartYears = [];
      if (solidYears.length) for (let y = Number(solidYears[0]); y <= Number(solidYears[solidYears.length - 1]); y++) chartYears.push(String(y));
      const buckets = year
         ? MONTHS.map((name, index) => ({ key: year + "-" + pad(index + 1), label: name }))
         : chartYears.map((y) => ({ key: y, label: y }));
      const series = {};
      CHART_KINDS.forEach((k) => (series[k] = buckets.map(() => 0)));
      const rowsByBucket = buckets.map(() => ({ records: 0, lives: 0, seconds: 0, kinds: {} }));
      allEntries.forEach((entry) => {
         const d = String(entry.date || "");
         const index = buckets.findIndex((b) => d.startsWith(b.key));
         if (index < 0) return;
         const i = info(entry);
         const r = rowsByBucket[index];
         r.records++;
         if (isLive(entry)) r.lives++;
         r.seconds += entry.duration || 0;
         if (i.topics) i.partKinds.forEach((k) => {
            if (series[k]) series[k][index]++;
            r.kinds[k] = (r.kinds[k] || 0) + 1;
         });
      });
      const trend = card(year ? "Тенденции по месяцам " + year : "Тенденции по годам", h("div", { class: "note" }, "Сколько частей каждой категории в названиях записей. Наведи — числа за " + (year ? "месяц" : "год") + "; линии включаются кнопками ниже."), trendChart(buckets, series), legend(series));
      trend.classList.add("wide");
      grid.appendChild(trend);

      // Таблица по годам / месяцам — те же числа, что на графике
      const cols = ["х/ф", "м/ф", "аниме", "сериал", "игра"];
      const yt = h("div", { class: "table years-table", role: "table", style: "--cols:" + (4 + cols.length) });
      yt.append(h("span", { class: "th" }, year ? "месяц" : "год"), h("span", { class: "th num" }, "записей"), h("span", { class: "th num" }, "эфиров"), h("span", { class: "th num" }, "часов"), ...cols.map((k) => h("span", { class: "th num" }, k)));
      buckets.forEach((b, index) => {
         const r = rowsByBucket[index];
         if (!r.records) return;
         const active = year ? month === b.key.slice(5) : year === b.key;
         const cells = [
            h("span", { class: "name" }, b.label),
            h("span", { class: "num" }, fmt(r.records)),
            h("span", { class: "num" }, fmt(r.lives)),
            h("span", { class: "num" }, fmt(Math.round(r.seconds / 3600))),
            ...cols.map((k) => h("span", { class: "num" + (r.kinds[k] ? "" : " dim") }, fmt(r.kinds[k] || 0))),
         ];
         cells.forEach((cell) => {
            cell.classList.add("cell");
            if (active) cell.classList.add("on");
            cell.onclick = () => (year ? setPeriod(year, month === b.key.slice(5) ? "" : b.key.slice(5)) : setPeriod(b.key, ""));
         });
         yt.append(...cells);
      });
      const yearsCard = card(year ? "По месяцам" : "По годам", yt, h("div", { class: "note" }, "Те же числа, что на графике, плюс записи, эфиры и часы. Клик по строке — статистика за " + (year ? "месяц" : "год") + "."));
      yearsCard.classList.add("wide");
      grid.appendChild(yearsCard);

      wrap.appendChild(grid);
      return wrap;
   }

   function setPeriod(year, month) {
      state.period = { year, month };
      render(true);
   }

   function legend(series) {
      const box = h("div", { class: "legend" });
      Object.keys(series).forEach((k) => {
         const total = series[k].reduce((a, b) => a + b, 0);
         const b = h("button", { class: "legend-item", type: "button", "aria-pressed": String(!state.hiddenLines.has(k)), title: (state.hiddenLines.has(k) ? "Показать " : "Скрыть ") + k }, h("i", { style: "background:" + KIND_COLORS[k] }), k, h("b", {}, fmt(total)));
         b.onclick = () => {
            if (state.hiddenLines.has(k)) state.hiddenLines.delete(k);
            else state.hiddenLines.add(k);
            render(true);
         };
         box.appendChild(b);
      });
      return box;
   }

   // Гладкий линейный график (монотонная кривая — без выбросов ниже нуля), перекрестие и подсказка со всеми линиями
   function trendChart(buckets, series) {
      const box = h("div", { class: "chart" });
      if (buckets.length < 2) {
         box.appendChild(h("div", { class: "note" }, "Для графика нужно хотя бы два " + (buckets.length ? "периода" : "года") + " с записями."));
         return box;
      }
      // Рисуем, когда известна ширина, и перерисовываем при изменении размера — текст не растягивается
      let lastWidth = 0;
      const draw = () => {
         const width = Math.round(box.clientWidth);
         if (!width || width === lastWidth) return;
         lastWidth = width;
         box.textContent = "";
         drawTrend(box, width, buckets, series);
      };
      requestAnimationFrame(draw);
      if (window.ResizeObserver) new ResizeObserver(draw).observe(box);
      return box;
   }

   function drawTrend(box, W, buckets, series) {
      const H = 240;
      const pad = { l: 40, r: 16, t: 12, b: 26 };
      const visible = Object.keys(series).filter((k) => !state.hiddenLines.has(k));
      const max = Math.max(1, ...visible.flatMap((k) => series[k]));
      const step = niceStep(max / 4);
      const top = Math.ceil(max / step) * step;
      const x = (i) => pad.l + (i * (W - pad.l - pad.r)) / (buckets.length - 1);
      const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / top);
      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.setAttribute("width", W);
      svg.setAttribute("height", H);
      svg.setAttribute("class", "trend");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Сколько частей каждой категории по " + (buckets.length > 12 ? "годам" : "периодам"));
      const el = (tag, attrs) => {
         const node = document.createElementNS(NS, tag);
         Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
         svg.appendChild(node);
         return node;
      };
      for (let v = 0; v <= top; v += step) {
         el("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "grid" });
         el("text", { x: pad.l - 6, y: y(v) + 3.5, class: "tick", "text-anchor": "end" }).textContent = fmt(v);
      }
      const every = Math.ceil(buckets.length / 12);
      buckets.forEach((b, i) => {
         if (i % every === 0 || i === buckets.length - 1) el("text", { x: x(i), y: H - 6, class: "tick", "text-anchor": "middle" }).textContent = b.label;
      });
      visible.forEach((k) => {
         const points = series[k].map((v, i) => [x(i), y(v)]);
         el("path", { d: monotonePath(points), class: "series", stroke: KIND_COLORS[k] });
      });
      const cross = el("line", { x1: 0, x2: 0, y1: pad.t, y2: H - pad.b, class: "cross", visibility: "hidden" });
      const dots = visible.map((k) => el("circle", { r: 4, fill: KIND_COLORS[k], class: "dot", visibility: "hidden" }));
      const hit = el("rect", { x: pad.l - 10, y: 0, width: W - pad.l - pad.r + 20, height: H, fill: "transparent", tabindex: "0" });
      const tip = h("div", { class: "chart-tip", hidden: "" });
      const show = (i) => {
         cross.setAttribute("x1", x(i));
         cross.setAttribute("x2", x(i));
         cross.setAttribute("visibility", "visible");
         visible.forEach((k, n) => {
            dots[n].setAttribute("cx", x(i));
            dots[n].setAttribute("cy", y(series[k][i]));
            dots[n].setAttribute("visibility", "visible");
         });
         tip.textContent = "";
         tip.appendChild(h("div", { class: "tip-head" }, buckets[i].label));
         visible
            .map((k) => [k, series[k][i]])
            .sort((a, b) => b[1] - a[1])
            .forEach(([k, v]) => tip.appendChild(h("div", { class: "tip-row" }, h("i", { style: "background:" + KIND_COLORS[k] }), h("b", {}, fmt(v)), h("span", {}, k))));
         tip.hidden = false;
         const left = (x(i) / W) * 100;
         tip.style.left = left + "%";
         tip.style.transform = left > 60 ? "translateX(calc(-100% - 12px))" : "translateX(12px)";
      };
      const hide = () => {
         cross.setAttribute("visibility", "hidden");
         dots.forEach((d) => d.setAttribute("visibility", "hidden"));
         tip.hidden = true;
      };
      let focused = buckets.length - 1;
      hit.addEventListener("pointermove", (event) => {
         const rect = svg.getBoundingClientRect();
         const px = ((event.clientX - rect.left) / rect.width) * W;
         focused = Math.max(0, Math.min(buckets.length - 1, Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (buckets.length - 1))));
         show(focused);
      });
      hit.addEventListener("pointerleave", hide);
      hit.addEventListener("focus", () => show(focused));
      hit.addEventListener("blur", hide);
      hit.addEventListener("keydown", (event) => {
         if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
         event.preventDefault();
         focused = Math.max(0, Math.min(buckets.length - 1, focused + (event.key === "ArrowRight" ? 1 : -1)));
         show(focused);
      });
      box.append(svg, tip);
      if (!visible.length) box.appendChild(h("div", { class: "note" }, "Все линии скрыты — включи нужные ниже."));
   }

   // Монотонная кубическая кривая (Fritsch–Carlson) через точки [[x, y], …]
   function monotonePath(points) {
      const n = points.length;
      if (n < 2) return "";
      const dx = [];
      const slope = [];
      for (let i = 0; i < n - 1; i++) {
         dx[i] = points[i + 1][0] - points[i][0];
         slope[i] = (points[i + 1][1] - points[i][1]) / dx[i];
      }
      const m = [slope[0]];
      for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
      m[n - 1] = slope[n - 2];
      for (let i = 0; i < n - 1; i++) {
         if (slope[i] === 0) {
            m[i] = 0;
            m[i + 1] = 0;
            continue;
         }
         const a = m[i] / slope[i];
         const b = m[i + 1] / slope[i];
         const t = a * a + b * b;
         if (t > 9) {
            const k = 3 / Math.sqrt(t);
            m[i] = k * a * slope[i];
            m[i + 1] = k * b * slope[i];
         }
      }
      let d = "M" + points[0][0].toFixed(1) + "," + points[0][1].toFixed(1);
      for (let i = 0; i < n - 1; i++) {
         const [x0, y0] = points[i];
         const [x1, y1] = points[i + 1];
         const h3 = dx[i] / 3;
         d += "C" + (x0 + h3).toFixed(1) + "," + (y0 + m[i] * h3).toFixed(1) + " " + (x1 - h3).toFixed(1) + "," + (y1 - m[i + 1] * h3).toFixed(1) + " " + x1.toFixed(1) + "," + y1.toFixed(1);
      }
      return d;
   }

   function niceStep(raw) {
      const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw))));
      const n = raw / p;
      return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
   }

   function card(title, ...children) {
      return h("section", { class: "card" }, h("h3", {}, title), ...children);
   }

   function fact(label, value) {
      return h("div", { class: "fact" }, h("span", {}, label), h("b", { class: "mono" }, value));
   }

   function dictView(all) {
      const d = dict();
      const rec = record();
      const box = h("div", { class: "dict" });
      box.appendChild(
         h("div", { class: "note" }, "Группы имён: в поиске любое слово группы находит все записи с любым другим (и в любом склонении — они добавляются сами). Группа стримера ещё и не считается темой, когда таймкоды сопоставляются с названием. Быстро добавить слово — выдели его мышью в списке и нажми «+ в словарь».")
      );
      const groups = h("div", { class: "groups" });
      const counts = d.groups.map((g) => all.filter((e) => g.lower.some((f) => info(e).search.includes(f))).length);
      d.groups.forEach((g, index) => {
         const remove = h("button", { class: "vk", type: "button", title: "Удалить группу «" + g.name + "»", "aria-label": "Удалить группу" }, "✕");
         remove.onclick = () => saveDict(d.groups.filter((_, i) => i !== index).map(plainGroup), "Группа «" + g.name + "» удалена.");
         const streamer = h("button", { class: "badge " + (g.streamer ? "info" : "muted") + " toggle", type: "button", title: g.streamer ? "Это стример канала — не считается темой. Клик — обычная группа" : "Клик — отметить как стримера канала" }, g.streamer ? "стример" : "человек");
         streamer.onclick = () => saveDict(d.groups.map((x, i) => Object.assign(plainGroup(x), i === index ? { streamer: !x.streamer } : {})));
         const search = h("button", { class: "link", type: "button", title: "Найти записи" }, h("b", {}, g.name));
         search.onclick = () => setQuery(g.name);
         const words = h("div", { class: "name-chips" });
         g.words.forEach((word, w) => {
            const x = h("button", { class: "x", type: "button", title: "Убрать «" + word + "»", "aria-label": "Убрать " + word }, "✕");
            x.onclick = () => saveDict(d.groups.map((grp, i) => (i === index ? Object.assign(plainGroup(grp), { words: grp.words.filter((_, k) => k !== w) }) : plainGroup(grp))).filter((grp) => grp.words.length));
            const forms = Titles.forms([word]).filter((f) => f.toLowerCase() !== word.toLowerCase());
            words.appendChild(h("span", { class: "chip static", title: forms.length ? "Склонения: " + forms.join(", ") : "Не склоняется" }, word, x));
         });
         const input = h("input", { class: "inline-add", placeholder: "+ слово — Enter", "aria-label": "Добавить слово в группу " + g.name, spellcheck: "false" });
         input.onkeydown = (e) => {
            if (e.key !== "Enter") return;
            const value = input.value.replace(/\s+/g, " ").trim();
            if (value) addWord(index, value);
         };
         words.appendChild(input);
         groups.appendChild(
            h(
               "section",
               { class: "group" },
               h("div", { class: "group-head" }, search, streamer, h("span", { class: "dim mono" }, fmt(counts[index]) + " " + plural(counts[index], "запись", "записи", "записей")), h("span", { class: "grow" }), remove),
               words,
               h("div", { class: "forms" }, g.forms.filter((f) => !g.words.some((w) => w.toLowerCase() === f.toLowerCase())).join(", "))
            )
         );
      });
      if (!d.groups.length) groups.appendChild(h("div", { class: "note" }, "Словарь пуст."));
      const input = h("input", { placeholder: "Новая группа: имя, ник — Enter", "aria-label": "Новая группа", spellcheck: "false" });
      const add = h("button", { class: "btn contained small", type: "button" }, "Новая группа");
      add.onclick = () => {
         const value = input.value.replace(/\s+/g, " ").trim();
         if (value) addGroup(value, [value]);
      };
      input.onkeydown = (e) => e.key === "Enter" && add.click();
      const edit = h("div", { class: "edit" }, input, add);
      if (Array.isArray(rec.dict) && DEFAULT_DICT[state.current]) {
         const reset = h("button", { class: "btn outlined small", type: "button", title: DEFAULT_DICT[state.current].map((g) => g.name).join(", ") }, "Как было");
         reset.onclick = () => saveDict(null, "Словарь — как было.");
         edit.appendChild(reset);
      }
      box.append(groups, edit);
      return box;
   }

   function plainGroup(g) {
      const out = { name: g.name, words: g.words.slice() };
      if (g.streamer) out.streamer = true;
      return out;
   }

   async function saveDict(groups, message) {
      await update((rec) => {
         delete rec.names; // старый словарь (одна группа) — больше не нужен
         if (groups) rec.dict = groups;
         else delete rec.dict;
      });
      snack(message || "Словарь сохранён.");
   }

   function addWord(index, word) {
      const d = dict();
      const g = d.groups[index];
      if (!g) return;
      if (g.words.some((w) => norm(w) === norm(word))) return snack("«" + word + "» уже в группе «" + g.name + "».");
      saveDict(d.groups.map((grp, i) => (i === index ? Object.assign(plainGroup(grp), { words: grp.words.concat(word) }) : plainGroup(grp))), "«" + word + "» → «" + g.name + "».");
   }

   function addGroup(name, words) {
      const d = dict();
      const known = d.wordGroup.get(norm(name));
      if (known != null) return snack("«" + name + "» уже в группе «" + d.groups[known].name + "».");
      saveDict(d.groups.map(plainGroup).concat({ name, words }), "Новая группа словаря: «" + name + "».");
   }

   // Быстро в словарь: выделил слово в списке — над ним кнопка «+ в словарь», дальше выбор группы
   function selectionAdd() {
      const pop = $("addpop");
      const sel = window.getSelection();
      const text = sel && !sel.isCollapsed ? sel.toString().replace(/\s+/g, " ").trim().replace(/^[«"(\[]+|[»")\],.;:!?]+$/g, "") : "";
      if (!text || text.length < 2 || text.length > 40 || !sel.anchorNode || !listEl.contains(sel.anchorNode) || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
         pop.hidden = true;
         return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      pop.textContent = "";
      const main = h("button", { class: "btn contained small", type: "button" }, "+ в словарь «" + text + "»");
      const menu = h("div", { class: "addpop-menu", hidden: "" });
      const d = dict();
      d.groups.forEach((g, index) => {
         const b = h("button", { class: "picker-item", type: "button" }, h("span", {}, "в «" + g.name + "»"), h("span", { class: "dim" }, g.words.slice(0, 3).join(", ")));
         b.onclick = () => {
            pop.hidden = true;
            addWord(index, text);
         };
         menu.appendChild(b);
      });
      const fresh = h("button", { class: "picker-item", type: "button" }, h("b", {}, "Новая группа «" + text + "»"));
      fresh.onclick = () => {
         pop.hidden = true;
         addGroup(text, [text]);
      };
      menu.appendChild(fresh);
      main.onmousedown = (e) => e.preventDefault(); // не снимать выделение
      main.onclick = () => (menu.hidden = !menu.hidden);
      pop.append(main, menu);
      pop.hidden = false;
      pop.style.left = Math.max(8, Math.min(window.innerWidth - 280, rect.left)) + "px";
      pop.style.top = Math.max(8, rect.top - 40) + "px";
   }

   // ---------- Идеи: похожие слова и частые имена ----------

   // Имена и названия из заголовков и таймкодов: слова с заглавной, которых нет строчными (значит, это имя, а не слово).
   // Склонения склеиваются: Путина, Путиным → «Путин»
   function ideas() {
      const rec = record();
      if (ideasCache.record === rec) return ideasCache.value;
      const all = entries();
      const lowerWords = new Set();
      const texts = all.map((e) => [e.title].concat((e.chapters || []).map((c) => c[2])));
      texts.forEach((list) =>
         list.forEach((text) => (String(text).match(/(?:^|[^A-Za-zА-Яа-яЁё])([a-zа-яё][a-zа-яё]{3,})/g) || []).forEach((m) => lowerWords.add(norm(m.replace(/^[^a-zа-яё]+/i, "")))))
      );
      const entities = new Map();
      texts.forEach((list) => {
         const seen = new Set();
         list.forEach((text) => {
            const segments = String(text).split(/[,;]| feat\. /i);
            segments.forEach((segment) => {
               (segment.match(/[A-ZА-ЯЁ][a-zа-яё]{3,}/g) || []).forEach((word, index) => {
                  const n = norm(word);
                  if (lowerWords.has(n)) return;
                  const key = nameStem(n);
                  let e = entities.get(key);
                  if (!e) {
                     e = { key, forms: new Map(), records: 0, starts: 0, total: 0 };
                     entities.set(key, e);
                  }
                  e.forms.set(word, (e.forms.get(word) || 0) + 1);
                  e.total++;
                  if (index === 0 && segment.trim().startsWith(word)) e.starts++;
                  if (!seen.has(key)) {
                     seen.add(key);
                     e.records++;
                  }
               });
            });
         });
      });
      const d = dict();
      const groupOf = (e) => {
         for (const word of e.forms.keys()) {
            const g = d.wordGroup.get(norm(word));
            if (g != null) return g;
         }
         return null;
      };
      const list = [...entities.values()]
         // «Завершение», «Общаемся» в начале таймкода — не имена
         .filter((e) => e.records >= 2 && ![...e.forms.keys()].every((w) => COMMON.test(norm(w))))
         .map((e) => {
            const forms = [...e.forms.entries()].sort((a, b) => b[1] - a[1]);
            const top = forms[0][1];
            const name = nominativeOf(forms) || forms[0][0];
            return Object.assign(e, { name, group: groupOf(e) });
         });
      const hidden = new Set(rec.ideasHidden || []);
      const pairs = [];
      const byPrefix = new Map();
      list.forEach((e) => {
         const p = norm(e.name).slice(0, 2);
         if (!byPrefix.has(p)) byPrefix.set(p, []);
         byPrefix.get(p).push(e);
      });
      byPrefix.forEach((group) => {
         for (let i = 0; i < group.length; i++)
            for (let j = i + 1; j < group.length; j++) {
               const a = group[i];
               const b = group[j];
               if (a.group != null && a.group === b.group) continue;
               // Донбасс / Донбасский — одно слово в разных видах, а не два имени
               const [short, long] = a.key.length <= b.key.length ? [a.key, b.key] : [b.key, a.key];
               if (long.startsWith(short) && long.length - short.length <= 2) continue;
               const score = jaroWinkler(norm(a.name), norm(b.name));
               if (score < 0.83) continue;
               const [x, y] = a.records >= b.records ? [a, b] : [b, a];
               const id = x.key + "|" + y.key;
               if (!hidden.has(id)) pairs.push({ id, a: x, b: y, score });
            }
      });
      // Выше — пары, где оба слова встречаются часто (опечатка или прозвище, а не случайное сходство)
      const weight = (p) => p.score * Math.log(3 + Math.min(p.a.records, p.b.records));
      pairs.sort((p, q) => weight(q) - weight(p));
      const frequent = list.filter((e) => e.group == null && e.records >= 10 && !hidden.has("name|" + e.key)).sort((a, b) => b.records - a.records);
      ideasCache = { record: rec, value: { pairs: pairs.slice(0, 40), frequent: frequent.slice(0, 40) } };
      return ideasCache.value;
   }

   const COMMON = /(ение|ание|ения|ания|ость|ости|ция|ции|ство|ства|ешь|ете|ают|яют|ится|ется|ться|ался|ился|ались|ились|ует|уем|аем|яем|ием)$/;

   // Имя в именительном: та форма, чьи склонения покрывают больше всего найденного (Путина, Путиным, Путину → «Путин»)
   function nominativeOf(forms) {
      const counts = new Map(forms.map(([w, n]) => [norm(w), n]));
      const candidates = new Map();
      forms.forEach(([w]) => {
         candidates.set(w, true);
         const stem = w.replace(/(ым|ом|ем|им|ой|ей|а|я|у|ю|е|ы|и)$/i, "");
         if (stem.length >= 3) [stem, stem + "ь", stem + "й", stem + "а"].forEach((c) => candidates.has(c) || candidates.set(c, false));
      });
      let best = "";
      let bestScore = -1;
      candidates.forEach((seen, c) => {
         const score = Titles.forms([c]).reduce((sum, f) => sum + (counts.get(norm(f)) || 0), 0) + (seen ? 0.5 : 0);
         if (score > bestScore || (score === bestScore && c.length < best.length)) {
            best = c;
            bestScore = score;
         }
      });
      return best;
   }

   // Грубая основа имени: Штефанова, Штефановым → «штефанов»; Путина, Путину → «путин»
   function nameStem(word) {
      let s = word;
      const cut = s.replace(/(ыми|ими|ого|его|ому|ему|ий|ый|ой|ей|ом|ем|ым|им|ую|юю|ая|яя|ах|ях|ам|ям|а|я|у|ю|е|ы|и|ь|й)$/, "");
      if (cut.length >= 3) s = cut;
      if (s.length > 4 && /[аеиоуыэюяйь]$/.test(s)) s = s.slice(0, -1); // Сергей / Сергея → «серг»
      return s.slice(0, 8);
   }

   function jaroWinkler(a, b) {
      if (a === b) return 1;
      const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
      const am = new Array(a.length).fill(false);
      const bm = new Array(b.length).fill(false);
      let matches = 0;
      for (let i = 0; i < a.length; i++) {
         for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
            if (bm[j] || a[i] !== b[j]) continue;
            am[i] = bm[j] = true;
            matches++;
            break;
         }
      }
      if (!matches) return 0;
      let t = 0;
      let k = 0;
      for (let i = 0; i < a.length; i++) {
         if (!am[i]) continue;
         while (!bm[k]) k++;
         if (a[i] !== b[k]) t++;
         k++;
      }
      const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
      let prefix = 0;
      while (prefix < 4 && a[prefix] === b[prefix]) prefix++;
      return jaro + prefix * 0.1 * (1 - jaro);
   }

   function ideasView(all) {
      const box = h("div", { class: "stats-grid ideas" });
      const { pairs, frequent } = ideas();
      const d = dict();

      // Похожие слова
      const pairList = h("div", { class: "table idea-table", role: "table" });
      pairs.forEach((p) => {
         const where = p.a.group != null ? d.groups[p.a.group].name : p.b.group != null ? d.groups[p.b.group].name : "";
         const join = h("button", { class: "btn small", type: "button", title: where ? "Добавить «" + (p.a.group != null ? p.b.name : p.a.name) + "» в группу «" + where + "»" : "Новая группа словаря: " + p.a.name + " = " + p.b.name }, where ? "В «" + where + "»" : "Объединить");
         join.onclick = () => {
            if (p.a.group != null) addWord(p.a.group, p.b.name);
            else if (p.b.group != null) addWord(p.b.group, p.a.name);
            else addGroup(p.a.name, [p.a.name, p.b.name]);
         };
         const skip = h("button", { class: "vk", type: "button", title: "Это разное — не предлагать", "aria-label": "Скрыть" }, "✕");
         skip.onclick = () => hideIdea(p.id);
         const search = h("button", { class: "link", type: "button", title: "Найти обе" }, p.a.name, h("span", { class: "dim" }, " " + fmt(p.a.records)), h("span", { class: "approx" }, " ≈ "), p.b.name, h("span", { class: "dim" }, " " + fmt(p.b.records)));
         search.onclick = () => setQuery(p.b.name);
         pairList.append(h("span", { class: "cell" }, search), h("span", { class: "cell num dim mono" }, Math.round(p.score * 100) + "%"), h("span", { class: "cell end" }, join, skip));
      });
      if (!pairs.length) pairList.appendChild(h("div", { class: "note pad" }, "Похожих слов не нашлось."));
      box.appendChild(card("Похожие слова — может, одно и то же", h("div", { class: "note" }, "Опечатки и прозвища: «Префаер ≈ Префайр», «Штефанов ≈ Штефик». Объедини — и поиск по одному найдёт все."), pairList));

      // Частые имена не из словаря
      const names = h("div", { class: "name-chips" });
      frequent.forEach((e) => {
         const chip = h("span", { class: "chip static" }, h("button", { class: "link", type: "button", title: "Найти" }, e.name), h("b", {}, fmt(e.records)));
         chip.firstChild.onclick = () => setQuery(e.name);
         const add = h("button", { class: "x plus", type: "button", title: "В словарь — новой группой «" + e.name + "»", "aria-label": "В словарь" }, "+");
         add.onclick = () => addGroup(e.name, [e.name]);
         const skip = h("button", { class: "x", type: "button", title: "Не предлагать", "aria-label": "Не предлагать" }, "✕");
         skip.onclick = () => hideIdea("name|" + e.key);
         chip.append(add, skip);
         names.appendChild(chip);
      });
      if (!frequent.length) names.appendChild(h("div", { class: "note" }, "Все частые имена уже в словаре."));
      box.appendChild(card("Часто встречаются — добавить в словарь?", h("div", { class: "note" }, "Имена из названий и таймкодов (в 10+ записях), которых нет в словаре. Число — сколько записей."), names));

      // Порядок в базе
      const counts = {};
      FILTERS.forEach((f) => (counts[f.id] = all.filter((e) => f.test(e, info(e))).length));
      const todo = h("div", { class: "facts" });
      [
         ["notopics", "Без тем — переименовать"],
         ["offstyle", "Не в одном стиле"],
         ["nochapters", "Без таймкодов"],
         ["novideo", "Видео нет на VK"],
      ].forEach(([id, label]) => {
         if (!counts[id]) return;
         const b = h("button", { class: "fact link-fact", type: "button" }, h("span", {}, label), h("b", { class: "mono" }, fmt(counts[id])));
         b.onclick = () => {
            state.filter = id;
            state.panel = "";
            render();
         };
         todo.appendChild(b);
      });
      box.appendChild(card("Порядок в базе", todo, h("div", { class: "note" }, "Клик — показать такие записи.")));
      return box;
   }

   function setQuery(text) {
      searchEl.value = text;
      state.query = text;
      render();
      window.scrollTo({ top: 0 });
   }

   async function hideIdea(id) {
      await update((rec) => {
         rec.ideasHidden = (rec.ideasHidden || []).concat(id).slice(-500);
      });
   }

   // ---------- Строка списка ----------

   function row(entry) {
      const i = info(entry);
      const color = (index) => PALETTE[index % PALETTE.length];
      const el = h("article", { class: "row" + (i.topics ? "" : " bad") + (state.open.has(entry.id) ? " open" : ""), "data-id": entry.id });

      // Название по частям, каждая своим цветом; в подсказке — что это
      const title = h("div", { class: "title" });
      if (i.topics) {
         i.parts.forEach((part, index) => {
            if (index) title.appendChild(h("span", { class: "sep" }, i.seps[index] === " feat. " ? " feat. " : ", "));
            const kind = i.partKinds[index];
            title.appendChild(h("span", { class: "part", "data-p": index, style: "--c:" + color(index), title: kind ? kind + (entry.kinds && entry.kinds[Titles.partKey(part)] ? " (указано руками)" : "") : "" }, marked(part)));
         });
      } else {
         title.append(marked(entry.title || "(без названия)"), h("span", { class: "badge bad" }, "без тем"));
      }
      if (entry.title !== i.original) title.appendChild(h("span", { class: "badge muted", title: "На VK: " + i.original }, "переименовано"));
      if (entry.chaptersEdited) title.appendChild(h("span", { class: "badge info", title: "Таймкоды поправлены здесь" }, "свои ТК"));
      if (entry.paid) title.appendChild(h("span", { class: "badge donut", title: "По подписке VK Donut — уже нарезанное" }, "подписка" + (paidPrice(entry) ? " " + paidPrice(entry) + " ₽" : "")));
      if (entry.quality === 0) title.appendChild(h("span", { class: "badge bad", title: "Эфир не записался на VK — смотреть нечего" }, "видео нет"));
      else if (entry.quality > 0 && entry.quality < 360) title.appendChild(h("span", { class: "badge warn", title: "VK ещё обрабатывает запись" }, "обрабатывается"));

      // Линия таймкодов
      const line = h("div", { class: "line" });
      const duration = entry.duration || ((entry.chapters || []).length ? entry.chapters[entry.chapters.length - 1][1] : 0);
      (entry.chapters || []).forEach((chapter, index) => {
         if (!duration) return;
         const [start, end] = chapter;
         const p = i.match[index];
         const seg = h("span", {
            class: "seg",
            "data-c": index,
            "data-p": p,
            style: "left:" + pct(start / duration) + ";width:" + pct(Math.max(0, (end || duration) - start) / duration) + (p >= 0 ? ";--c:" + color(p) : ""),
         });
         line.appendChild(seg);
      });

      const tk = (entry.chapters || []).length;
      el.append(
         whenCell(entry),
         h("div", { class: "body" }, title, line),
         h("div", { class: "tk" + (tk ? "" : " zero"), title: tk ? "Таймкодов: " + tk : "Таймкодов нет" }, String(tk), h("small", {}, "ТК")),
         h(
            "div",
            { class: "acts" },
            iconButton("play", entry.quality === 0 ? "Видео нет на VK" : "Смотреть здесь", "play", entry.quality === 0),
            iconButton("edit", "Править название и таймкоды", "edit"),
            link(vkUrl(entry.id), "Открыть на VK")
         )
      );
      if (state.open.has(entry.id)) el.appendChild(details(entry));
      return el;
   }

   // Дата сверху; ниже, мельче — время эфира по Москве (начало › конец) и длительность
   function whenCell(entry) {
      const cell = h("div", { class: "when" }, h("span", { class: "date" }, entry.date || "—"));
      const bottom = h("span", { class: "bottom" });
      if (entry.ts) {
         const s = msk(entry.ts);
         const live = isLive(entry);
         const known = "live" in entry;
         const e = live && entry.duration ? msk(entry.ts + entry.duration) : null;
         const hint = e
            ? "Эфир по Москве: " + s.date + " " + s.time + " › " + e.date + " " + e.time
            : known
               ? "Загружено " + s.date + " " + s.time + " МСК"
               : "Начало или загрузка: " + s.date + " " + s.time + " МСК (обнови базу, чтобы знать, эфир ли это)";
         bottom.appendChild(h("span", { class: "time" + (e ? "" : " dim"), title: hint }, s.time.slice(0, 5), e ? chevron() : null, e ? e.time.slice(0, 5) : null));
      }
      bottom.appendChild(h("span", { class: "dur", title: "Длительность" }, clockNode(entry.duration)));
      cell.appendChild(bottom);
      return cell;
   }

   function paidPrice(entry) {
      const ch = record().channel || {};
      return typeof entry.paid === "number" ? entry.paid : ch.donut && ch.donut.price ? ch.donut.price : 0;
   }

   function chevron() {
      const span = h("span", { class: "chev", "aria-label": "до" });
      span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.17 12 8.22 7.05l1.42-1.41L16 12l-6.36 6.36-1.42-1.41z"/></svg>';
      return span;
   }

   // 00:57:36 → «00:»57:36 — ведущие нули бледнее; 01:00:22 → «0»1:00:22
   function clockNode(seconds) {
      const text = clock(seconds);
      const first = text.search(/[1-9]/);
      const dim = first < 0 ? text.slice(0, -1) : text.slice(0, first);
      return h("span", { class: "clock" }, dim ? h("span", { class: "z" }, dim) : null, text.slice(dim.length));
   }

   function rangeNode(a, b) {
      return h("span", { class: "range" }, clockNode(a), h("span", { class: "dash" }, " - "), clockNode(b));
   }

   function link(href, title) {
      const a = h("a", { class: "vk", href, target: "_blank", rel: "noopener", title });
      a.innerHTML = ICONS.external;
      return a;
   }

   function iconButton(name, title, action, disabled) {
      const b = h("button", { class: "vk", type: "button", title, "aria-label": title, "data-act": action });
      b.innerHTML = ICONS[name];
      if (disabled) b.disabled = true;
      return b;
   }

   function icon(name) {
      const span = h("span", { class: "ico" });
      span.innerHTML = ICONS[name];
      return span;
   }

   // ---------- Подробности ----------

   function details(entry) {
      const i = info(entry);
      const box = h("section", { class: "details" });

      // Название: правка, один стиль, как на VK
      const draft = state.titleDrafts.get(entry.id);
      const input = h("input", { value: draft != null ? draft : entry.title, "aria-label": "Название", spellcheck: "false" });
      input.oninput = () => state.titleDrafts.set(entry.id, input.value);
      const save = h("button", { class: "btn contained small", type: "button" }, "Сохранить");
      save.onclick = () => rename(entry, input.value.trim() || i.original, "manual");
      input.onkeydown = (e) => {
         if (e.key === "Enter") save.click();
         if (e.key === "Escape") {
            state.titleDrafts.delete(entry.id);
            input.value = entry.title;
         }
      };
      const edit = h("div", { class: "edit" }, input, save);
      if (i.topics && i.styled !== entry.title) {
         const b = h("button", { class: "btn small", type: "button", title: i.styled }, "К одному стилю");
         b.onclick = () => rename(entry, i.styled, "style");
         edit.appendChild(b);
      }
      if (entry.title !== i.original) {
         const b = h("button", { class: "btn outlined small", type: "button", title: i.original }, "Как на VK");
         b.onclick = () => rename(entry, i.original, record().style ? "manual" : "");
         edit.appendChild(b);
      }
      const notes = h("div", { class: "field" }, h("div", { class: "label" }, "Название"), edit);
      if (entry.title !== i.original) notes.appendChild(h("div", { class: "note" }, "На VK: ", h("b", {}, marked(i.original))));
      if (i.topics && i.styled !== entry.title) notes.appendChild(h("div", { class: "note" }, "В одном стиле: ", h("span", { class: "styled" }, i.styled)));
      if (entry.renamed === "manual") notes.appendChild(h("div", { class: "note" }, "Переименовано руками — «К одному стилю» и сборщик его не трогают."));
      box.appendChild(notes);

      // Что смотрели: категория каждой части — сама или руками
      if (i.topics) {
         const list = h("div", { class: "kinds-edit" });
         i.parts.forEach((part, index) => {
            const key = Titles.partKey(part);
            const own = entry.kinds && entry.kinds[key];
            const select = kindSelect(own || "", i.autoKinds[index], "Что это: " + part);
            select.onchange = () => setPartKind(entry.id, key, select.value);
            list.appendChild(
               h("div", { class: "kind-row" + (own ? " own" : "") }, h("span", { class: "part-name", style: "--c:" + PALETTE[index % PALETTE.length] }, marked(part)), select)
            );
         });
         box.appendChild(h("div", { class: "field" }, h("div", { class: "label" }, "Что смотрели"), list));
      }

      // Таймкоды: просмотр или свой редактор
      box.appendChild(state.editing.has(entry.id) ? chapterEditor(entry) : chapterList(entry));

      if (entry.description) box.appendChild(h("div", { class: "field" }, h("div", { class: "label" }, "Описание"), h("pre", { class: "desc" }, marked(entry.description))));

      const meta = h("div", { class: "meta" }, h("span", {}, entry.id));
      if (entry.ts) {
         const s = msk(entry.ts);
         const live = isLive(entry);
         if (live && entry.duration) {
            const e = msk(entry.ts + entry.duration);
            meta.appendChild(h("span", {}, "эфир " + s.date + " " + s.time + " - " + e.date + " " + e.time + " МСК"));
         } else meta.appendChild(h("span", {}, ("live" in entry ? "загружено " : "начало/загрузка ") + s.date + " " + s.time + " МСК"));
      }
      if (entry.paid) meta.appendChild(h("span", {}, "по подписке VK Donut" + (paidPrice(entry) ? " · " + paidPrice(entry) + " ₽/мес" : "")));
      meta.append(
         h("span", {}, "длительность " + clock(entry.duration)),
         h("span", {}, "качество: " + qualityLabel(entry.quality)),
         h("span", {}, "хэш плеера: " + (entry.hash ? "есть" : "нет")),
         h("span", {}, "обложка: " + (entry.image ? "есть" : "нет"))
      );
      box.appendChild(meta);
      return box;
   }

   function kindSelect(value, auto, label) {
      const select = h("select", { class: "kind-select", "aria-label": label, title: label });
      select.appendChild(h("option", { value: "" }, "авто: " + (auto || OTHER)));
      KINDS.concat(OTHER).forEach((k) => select.appendChild(h("option", { value: k }, k)));
      select.value = value || "";
      paintSelect(select, value || auto);
      select.addEventListener("change", () => paintSelect(select, select.value || auto));
      return select;
   }

   function paintSelect(select, kind) {
      select.style.setProperty("--k", KIND_COLORS[kind] || KIND_COLORS[OTHER]);
   }

   async function setPartKind(id, key, kind) {
      await update((rec) => {
         const e = rec.streams[id];
         if (!e) return;
         const kinds = Object.assign({}, e.kinds);
         if (kind) kinds[key] = kind;
         else delete kinds[key];
         if (Object.keys(kinds).length) e.kinds = kinds;
         else delete e.kinds;
      });
      snack(kind ? "Отмечено: " + kind + "." : "Категория — как определилась сама.");
   }

   function chapterList(entry) {
      const i = info(entry);
      const field = h("div", { class: "field" });
      const head = h("div", { class: "label row-label" }, "Таймкоды · " + (entry.chapters || []).length + (entry.chaptersEdited ? " · свои" : ""));
      const tools = h("span", { class: "label-tools" });
      const editBtn = h("button", { class: "btn small", type: "button" }, (entry.chapters || []).length ? "Изменить" : "Добавить таймкоды");
      editBtn.onclick = () => openEditor(entry);
      tools.appendChild(editBtn);
      if (entry.chaptersEdited) {
         const vk = h("button", { class: "btn outlined small", type: "button", title: "Вернуть таймкоды с VK (" + (entry.vkChapters || []).length + ")" }, "Как на VK");
         vk.onclick = () => resetChapters(entry.id);
         tools.appendChild(vk);
      }
      head.appendChild(tools);
      field.appendChild(head);
      if ((entry.chapters || []).length) {
         const list = h("ul", { class: "chapters" });
         entry.chapters.forEach((chapter, index) => {
            const p = i.match[index];
            const kind = i.chapterKinds[index];
            const color = p >= 0 ? PALETTE[p % PALETTE.length] : kind && kind !== OTHER ? KIND_COLORS[kind] : "";
            const play = h("button", { class: "vk", type: "button", "data-seek": chapter[0], title: "Смотреть с " + clock(chapter[0]) + " — плеер справа вверху", "aria-label": "Смотреть с " + clock(chapter[0]) });
            play.innerHTML = ICONS.pip;
            const a = h("a", { href: vkUrl(entry.id, chapter[0]), target: "_blank", rel: "noopener", "data-seek": chapter[0], title: "Смотреть здесь · Ctrl+клик — на VK" }, rangeNode(chapter[0], chapter[1]));
            list.appendChild(
               h(
                  "li",
                  { "data-c": index, "data-p": p, style: color ? "--c:" + color : "" },
                  play,
                  h("i"),
                  a,
                  h("span", { class: "ch-title" }, marked(chapter[2])),
                  kind ? h("span", { class: "kind-tag" + (chapter[3] ? " own" : ""), style: "--k:" + KIND_COLORS[kind] }, kind) : h("span")
               )
            );
         });
         field.appendChild(list);
      } else {
         field.appendChild(h("div", { class: "note" }, "Таймкодов нет — добавь свои или, если они появились в описании на VK, открой видео и нажми ⟳ над плеером."));
      }
      return field;
   }

   function openEditor(entry) {
      state.editing.add(entry.id);
      if (!state.drafts.has(entry.id)) {
         state.drafts.set(
            entry.id,
            (entry.chapters || []).map((c) => ({ start: clock(c[0]), end: c[1] != null ? clock(c[1]) : "", name: c[2] || "", kind: c[3] || "" }))
         );
         if (!state.drafts.get(entry.id).length) state.drafts.get(entry.id).push({ start: "00:00:00", end: "", name: "", kind: "" });
      }
      rerenderRow(entry.id);
   }

   function closeEditor(id) {
      state.editing.delete(id);
      state.drafts.delete(id);
   }

   // Свои таймкоды: начало, конец, название, что это. Сохраняются поверх таймкодов VK (те остаются в vkChapters)
   function chapterEditor(entry) {
      const i = info(entry);
      const rows = state.drafts.get(entry.id) || [];
      const field = h("div", { class: "field" });
      field.appendChild(h("div", { class: "label" }, "Свои таймкоды · " + rows.length));
      const grid = h("div", { class: "chapter-editor" }, h("span"), h("span", { class: "th" }, "начало"), h("span", { class: "th" }, "конец"), h("span", { class: "th" }, "название"), h("span", { class: "th" }, "что"), h("span"));
      rows.forEach((r, index) => {
         const play = h("button", { class: "vk", type: "button", title: "Смотреть с этого места" });
         play.innerHTML = ICONS.play;
         play.onclick = () => {
            const s = parseTime(r.start);
            if (s != null) playEntry(entry, s);
         };
         const start = timeInput(r.start, "Начало", (v) => (r.start = v));
         const end = timeInput(r.end, "Конец (пусто — до следующего)", (v) => (r.end = v));
         end.placeholder = "авто";
         const name = h("input", { class: "name-input", value: r.name, placeholder: "Что было", "aria-label": "Название таймкода", spellcheck: "false" });
         // «авто» — как посчитается после сохранения: по части названия, на которую похоже, иначе по словам
         const autoKind = (text) => {
            const m = Titles.matchChapters(i.parts, [[0, 0, text]], dict().lower)[0];
            const fromPart = m >= 0 ? i.partKinds[m] : "";
            return (fromPart && fromPart !== OTHER ? fromPart : Titles.kindOf(text, dict().lower)) || "";
         };
         const kind = kindSelect(r.kind, autoKind(r.name), "Что это");
         kind.onchange = () => (r.kind = kind.value);
         name.oninput = () => {
            r.name = name.value;
            const auto = autoKind(r.name);
            kind.options[0].textContent = "авто: " + (auto || OTHER);
            if (!kind.value) paintSelect(kind, auto);
         };
         const remove = h("button", { class: "vk", type: "button", title: "Убрать таймкод", "aria-label": "Убрать таймкод" }, "✕");
         remove.onclick = () => {
            rows.splice(index, 1);
            rerenderRow(entry.id);
         };
         grid.append(play, start, end, name, kind, remove);
      });
      field.appendChild(grid);

      const addBtn = h("button", { class: "btn small", type: "button" }, "+ Таймкод");
      addBtn.onclick = () => {
         const last = rows[rows.length - 1];
         const from = last ? parseTime(last.end) || parseTime(last.start) || 0 : 0;
         rows.push({ start: clock(from), end: "", name: "", kind: "" });
         rerenderRow(entry.id);
         const inputs = listEl.querySelectorAll('.row[data-id="' + cssEscape(entry.id) + '"] .chapter-editor .name-input');
         if (inputs.length) inputs[inputs.length - 1].focus();
      };
      const cancel = h("button", { class: "btn outlined small", type: "button" }, "Отмена");
      cancel.onclick = () => {
         closeEditor(entry.id);
         rerenderRow(entry.id);
      };
      const save = h("button", { class: "btn contained small", type: "button" }, "Сохранить");
      save.onclick = () => saveChapters(entry, rows, field);
      const bar = h("div", { class: "edit-bar" }, addBtn, h("span", { class: "grow" }), cancel, save);
      field.append(bar, h("div", { class: "note" }, "Время — 00:00:00 (можно 1:05:30 или 65:30). Конец можно не писать — возьмётся начало следующего, у последнего — конец записи. Свои таймкоды сборщик не перезапишет; «Как на VK» вернёт таймкоды из описания."));
      return field;
   }

   function timeInput(value, label, onInput) {
      const input = h("input", { class: "time-input", value, "aria-label": label, title: label, inputmode: "numeric", spellcheck: "false" });
      input.oninput = () => {
         onInput(input.value);
         input.classList.toggle("bad", input.value.trim() !== "" && parseTime(input.value) == null);
      };
      input.onblur = () => {
         const s = parseTime(input.value);
         if (s != null) {
            input.value = clock(s);
            onInput(input.value);
         }
      };
      return input;
   }

   async function saveChapters(entry, rows, field) {
      const duration = entry.duration || 0;
      const parsed = [];
      let error = "";
      rows.forEach((r, index) => {
         const name = r.name.replace(/\s+/g, " ").trim();
         const start = parseTime(r.start);
         const end = r.end.trim() ? parseTime(r.end) : null;
         if (!name && !r.start.trim() && !r.end.trim()) return; // пустая строка — пропускаем
         if (start == null) error = error || "Строка " + (index + 1) + ": не понял начало «" + r.start + "».";
         else if (r.end.trim() && end == null) error = error || "Строка " + (index + 1) + ": не понял конец «" + r.end + "».";
         else if (!name) error = error || "Строка " + (index + 1) + ": нет названия.";
         else if (duration && start >= duration) error = error || "Строка " + (index + 1) + ": начало позже конца записи (" + clock(duration) + ").";
         else if (end != null && end <= start) error = error || "Строка " + (index + 1) + ": конец раньше начала.";
         else parsed.push({ start, end, name, kind: r.kind });
      });
      if (error) {
         snack(error);
         field.classList.add("shake");
         setTimeout(() => field.classList.remove("shake"), 400);
         return;
      }
      parsed.sort((a, b) => a.start - b.start);
      const chapters = parsed.map((c, index) => {
         const next = parsed[index + 1];
         const end = Math.min(c.end != null ? c.end : next ? next.start : duration || c.start, duration || Infinity);
         return c.kind ? [c.start, end, c.name, c.kind] : [c.start, end, c.name];
      });
      closeEditor(entry.id);
      await update((rec) => {
         const e = rec.streams[entry.id];
         if (!e) return;
         if (!e.chaptersEdited) e.vkChapters = e.chapters || [];
         e.chapters = chapters;
         e.chaptersEdited = true;
      });
      snack("Таймкоды сохранены: " + chapters.length + ". Сборщик их не перезапишет.");
   }

   async function resetChapters(id) {
      let restored = 0;
      await update((rec) => {
         const e = rec.streams[id];
         if (!e) return;
         e.chapters = e.vkChapters || [];
         restored = e.chapters.length;
         delete e.vkChapters;
         delete e.chaptersEdited;
      });
      closeEditor(id);
      snack("Таймкоды — как на VK (" + restored + ").");
   }

   // ---------- Плеер VK (справа внизу) ----------

   function playEntry(entry, start) {
      state.player = { entry, start: Math.max(0, Math.round(start || 0)) };
      renderDock();
   }

   function bestQuality(entry) {
      return entry.quality == null ? 1080 : entry.quality; // VK не сообщил — по умолчанию FullHD
   }

   function renderDock() {
      const p = state.player;
      dockEl.hidden = !p;
      setFull(Boolean(p && state.full));
      const frameBox = $("dockFrame");
      frameBox.textContent = "";
      if (!p) return;
      const entry = p.entry;
      $("dockTitle").textContent = entry.title || "(без названия)";
      $("dockTitle").title = entry.title || "";
      $("dockVk").href = vkUrl(entry.id, p.start);

      const best = bestQuality(entry);
      const select = $("dockQuality");
      select.textContent = "";
      const options = QUALITIES.filter((o) => o.q <= Math.max(best, 360));
      options.forEach((o, index) => select.appendChild(h("option", { value: String(o.q) }, o.label + (index === 0 && entry.quality != null ? " · лучшее на VK" : index === 0 ? " · по умолчанию" : ""))));
      const wanted = state.quality && options.some((o) => o.q === state.quality) ? state.quality : options[0].q;
      select.value = String(wanted);
      select.disabled = best === 0;

      const sub = [p.start ? "с " + clock(p.start) : "с начала", entry.date || "", qualityLabel(entry.quality)];
      $("dockSub").textContent = sub.filter(Boolean).join(" · ");

      if (best === 0) {
         frameBox.appendChild(h("div", { class: "dock-msg" }, h("b", {}, "Видео нет на VK"), "Эфир не записался (VK: failed) — плеер его не покажет. Если запись всё-таки есть — открой на VK."));
         return;
      }
      const option = QUALITIES.find((o) => o.q === wanted) || QUALITIES[0];
      const [oid, vid] = String(entry.id).split("_");
      const src =
         "https://vkvideo.ru/video_ext.php?oid=" + encodeURIComponent(oid) + "&id=" + encodeURIComponent(vid) +
         (entry.hash ? "&hash=" + encodeURIComponent(entry.hash) : "") +
         "&hd=" + option.hd + "&autoplay=1" + (p.start ? "&t=" + vkTime(p.start) : "");
      const frame = h("iframe", { src, title: entry.title || "Плеер VK", allow: "autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock", allowfullscreen: "" });
      frameBox.appendChild(frame);
      if (best > 0 && best < 360) frameBox.appendChild(h("div", { class: "dock-hint" }, "VK ещё обрабатывает запись — качество может быть низким."));
      if (entry.paid) {
         const ch = record().channel || {};
         const url = (ch.donut && ch.donut.url) || "https://vkvideo.ru/" + state.current + "/donut";
         frameBox.appendChild(h("div", { class: "dock-hint donut" }, "По подписке VK Donut" + (paidPrice(entry) ? " (" + paidPrice(entry) + " ₽/мес)" : "") + " — без подписки VK покажет заглушку. ", h("a", { href: url, target: "_blank", rel: "noopener" }, "Оформить подписку ↗")));
      }
      if (!entry.hash) frameBox.appendChild(h("div", { class: "dock-hint" }, "Нет хэша плеера — если не грузится, обнови запись (⟳ на странице видео)."));
   }

   // ---------- События ----------

   function bind() {
      listEl.addEventListener("mouseover", (event) => {
         const target = event.target.closest(".part, .seg, .chapters li");
         const rowEl = event.target.closest(".row");
         if (!rowEl) return;
         if (!target) return unfocus(rowEl);
         focus(rowEl, target.dataset.p, target.dataset.c);
         if (target.classList.contains("seg")) showTip(rowEl, target, event);
      });
      listEl.addEventListener("mousemove", (event) => {
         if (!tipEl.hidden) placeTip(event);
      });
      listEl.addEventListener("mouseleave", () => {
         listEl.querySelectorAll(".row.focus").forEach(unfocus);
         tipEl.hidden = true;
      });
      listEl.addEventListener("click", (event) => {
         const rowEl = event.target.closest(".row");
         if (!rowEl) return;
         const entry = record().streams[rowEl.dataset.id];
         if (!entry) return;
         const seg = event.target.closest(".seg");
         if (seg) {
            const chapter = entry.chapters[Number(seg.dataset.c)];
            if (!chapter) return;
            if (event.ctrlKey || event.metaKey || event.shiftKey) window.open(vkUrl(entry.id, chapter[0]), "_blank", "noopener");
            else playEntry(entry, chapter[0]);
            return;
         }
         const seek = event.target.closest("[data-seek]");
         if (seek) {
            if (seek.tagName === "A" && (event.ctrlKey || event.metaKey || event.shiftKey || event.button)) return; // на VK — как обычная ссылка
            event.preventDefault();
            playEntry(entry, Number(seek.dataset.seek));
            return;
         }
         const act = event.target.closest("[data-act]");
         if (act) {
            if (act.dataset.act === "play") playEntry(entry, 0);
            if (act.dataset.act === "edit") {
               state.open.add(entry.id);
               state.focusTitle = entry.id;
               render(true);
            }
            return;
         }
         if (event.target.closest("a, button, input, select, .details")) return;
         if (String(window.getSelection() || "").trim()) return; // выделяли текст (например, для словаря) — не раскрываем
         if (state.open.has(entry.id)) state.open.delete(entry.id);
         else state.open.add(entry.id);
         rowEl.replaceWith(row(entry));
      });

      searchEl.addEventListener("input", debounce(() => {
         state.query = searchEl.value.trim();
         render();
      }, 120));
      document.addEventListener("keydown", (event) => {
         const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
         if (event.key === "/" && !typing) {
            event.preventDefault();
            searchEl.focus();
         } else if (event.key === "Escape" && document.activeElement === searchEl) {
            searchEl.value = "";
            state.query = "";
            render();
            searchEl.blur();
         } else if (event.key === "Escape" && !typing && state.player) {
            if (state.full) setFull(false);
            else closeDock();
         }
      });

      styleBtn.onclick = styleAll;
      autoStyle.onchange = async () => {
         const on = autoStyle.checked;
         await update((rec) => (rec.style = on));
         snack(on ? "Новые записи канала будут сразу в одном стиле." : "Новые записи — как на VK.");
      };
      $("json").onclick = () => download("streams.json", JSON.stringify(entries().map(forFile), null, 1), "application/json");
      $("js").onclick = () => download("streams.js", buildFile(state.current, entries()), "text/javascript");

      $("dockClose").onclick = closeDock;
      $("dockBackdrop").onclick = () => setFull(false);
      $("dockSize").onclick = () => setFull(!state.full);

      // Выделил слово в списке — «+ в словарь»
      document.addEventListener("mouseup", (event) => {
         if (event.target.closest && event.target.closest("#addpop")) return;
         setTimeout(selectionAdd, 0);
      });
      document.addEventListener("keyup", (event) => event.shiftKey && setTimeout(selectionAdd, 0));
      window.addEventListener("scroll", () => ($("addpop").hidden = true), { passive: true });

      // Список каналов закрывается кликом мимо
      document.addEventListener("pointerdown", (event) => {
         if (state.picker && !(event.target.closest && event.target.closest(".channel-wrap"))) {
            state.picker = false;
            render(true);
         }
      });
      $("dockQuality").onchange = () => {
         state.quality = Number($("dockQuality").value) || 0;
         renderDock();
      };

      new IntersectionObserver((list) => {
         if (list.some((e) => e.isIntersecting) && state.shown < state.rows.length) more(PAGE);
      }, { rootMargin: "800px" }).observe($("sentinel"));
   }

   // Развернуть плеер или свернуть в угол — без перезагрузки видео, меняется только размер окна
   function setFull(on) {
      state.full = on;
      dockEl.classList.toggle("full", on);
      $("dockBackdrop").hidden = !(on && state.player);
      $("dockSize").innerHTML = on ? ICONS.collapse : ICONS.expand;
      $("dockSize").title = on ? "Свернуть в угол (Esc)" : "Развернуть";
   }

   function closeDock() {
      state.player = null;
      state.full = false;
      renderDock();
   }

   function focus(rowEl, p, c) {
      unfocus(rowEl);
      rowEl.classList.add("focus");
      const hasPart = p !== undefined && p !== "" && Number(p) >= 0;
      rowEl.querySelectorAll(".part, .seg, .chapters li").forEach((el) => {
         const on = hasPart ? el.dataset.p === String(p) : el.dataset.c === String(c);
         if (on) el.classList.add("on");
      });
   }

   function unfocus(rowEl) {
      rowEl.classList.remove("focus");
      rowEl.querySelectorAll(".on").forEach((el) => el.classList.remove("on"));
      tipEl.hidden = true;
   }

   function showTip(rowEl, seg, event) {
      const entry = record().streams[rowEl.dataset.id];
      const index = Number(seg.dataset.c);
      const chapter = entry && entry.chapters[index];
      if (!chapter) return;
      const kind = info(entry).chapterKinds[index];
      tipEl.textContent = "";
      tipEl.append(h("time", {}, rangeNode(chapter[0], chapter[1]), kind ? " · " + kind : ""), chapter[2], h("small", {}, "клик — смотреть в плеере справа вверху · Ctrl+клик — на VK"));
      tipEl.hidden = false;
      placeTip(event);
   }

   function placeTip(event) {
      const x = Math.min(event.clientX + 12, window.innerWidth - tipEl.offsetWidth - 8);
      const y = event.clientY + 16 + tipEl.offsetHeight > window.innerHeight ? event.clientY - tipEl.offsetHeight - 10 : event.clientY + 16;
      tipEl.style.left = x + "px";
      tipEl.style.top = y + "px";
   }

   // ---------- Изменения ----------

   // Читаем канал заново из хранилища, правим и записываем — чтобы не затереть то, что успел записать сборщик
   async function update(change) {
      const handle = state.current;
      const rec = (await chrome.storage.local.get(handle))[handle];
      if (!rec) return;
      change(rec);
      await chrome.storage.local.set({ [handle]: rec });
   }

   async function rename(entry, title, how) {
      const id = entry.id;
      state.titleDrafts.delete(id);
      await update((rec) => {
         const e = rec.streams[id];
         if (!e) return;
         if (!e.original) e.original = e.title;
         e.title = title;
         // "manual" держится всегда (даже «как на VK» при включённом одном стиле), "style" — только если отличается
         if (how === "manual" || (how && title !== e.original)) e.renamed = how;
         else delete e.renamed;
      });
      snack("Название сохранено.");
   }

   async function styleAll() {
      const before = {};
      let changed = 0;
      const wasStyle = Boolean(record().style);
      await update((rec) => {
         Object.values(rec.streams || {}).forEach((e) => {
            const original = e.original || e.title;
            if (!Titles.hasTopics(e.title) || e.renamed === "manual") return;
            const styled = Titles.normalize(original, e.date);
            if (styled === e.title) return;
            before[e.id] = { title: e.title, original: e.original, renamed: e.renamed };
            e.original = original;
            e.title = styled;
            e.renamed = "style";
            changed++;
         });
         rec.style = true;
      });
      snack("Приведено к одному стилю: " + changed + " " + plural(changed, "название", "названия", "названий") + ". Новые записи тоже будут в нём.", "Отменить", () =>
         update((rec) => {
            Object.entries(before).forEach(([id, old]) => {
               const e = rec.streams[id];
               if (!e) return;
               e.title = old.title;
               if (old.renamed) e.renamed = old.renamed;
               else delete e.renamed;
            });
            rec.style = wasStyle;
         }).then(() => snack("Отменено."))
      );
   }

   // ---------- Файлы (как в collector.js) ----------

   function forFile(stream) {
      const copy = Object.assign({}, stream);
      ["ts", "renamed", "vkChapters", "chaptersEdited"].forEach((key) => delete copy[key]);
      if (!copy.original || copy.original === copy.title) delete copy.original;
      if (copy.quality == null) delete copy.quality;
      if (!copy.live) delete copy.live;
      if (!copy.kinds || !Object.keys(copy.kinds).length) delete copy.kinds;
      if (stream.ts) {
         copy.start = mskIso(stream.ts);
         if (stream.live && stream.duration) copy.end = mskIso(stream.ts + stream.duration);
      }
      return copy;
   }

   function buildFile(handle, streams) {
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/" + handle + "\n" +
         " * Собрано: " + new Date().toLocaleDateString("ru-RU") + ", видео: " + streams.length + "\n" +
         " * Файл создаёт расширение lite/tools/vk-collector — руками не правь, просто собери ещё раз.\n" +
         " * chapters: [начало, конец, название, что?] в секундах; quality — лучшее качество на VK (0 — видео нет);\n" +
         " * start/end — начало и конец эфира по Москве; original — название на VK, если переименовано.\n" +
         " */\n" +
         "window.STREAMS = [\n" +
         streams.map((s) => "   " + JSON.stringify(forFile(s))).join(",\n") +
         "\n];\n"
      );
   }

   function download(name, text, type) {
      const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
   }

   // ---------- Мелочи ----------

   const ICONS = {
      external: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6v2H5v11h11v-5h2v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm11-3v8h-2V6.41l-7.79 7.8-1.42-1.42L17.59 5H13V3z"/></svg>',
      play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a.5.5 0 0 0 .77.42l11.5-7.5a.5.5 0 0 0 0-.84L7.77 4.08A.5.5 0 0 0 7 4.5"/></svg>',
      edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.41 16H5v-1.41l9.9-9.9 1.41 1.41zm2.41 2 11.3-11.3a1 1 0 0 0 0-1.41l-2.83-2.83a1 1 0 0 0-1.41 0L4.59 13.76a2 2 0 0 0-.59 1.41V20h4.83zM3 21h18v2H3z"/></svg>',
      stats: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4v9H3zm7-9h4v18h-4zm7 6h4v12h-4z"/></svg>',
      idea: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.97 18h-1.48a1 1 0 0 1-.97-.76 7 7 0 1 1 8.96 0 1 1 0 0 1-.97.76h-1.48v-5h2.5l-1-2h-5l-1 2h2.5zM9 20h6v2H9z"/></svg>',
      pip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3a1 1 0 0 1 1 1v7h-2V5H4v14h6v2H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm0 10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1zM8 7v1.5L10.5 11l-1.5 1.5L6.5 10H5V7z"/></svg>',
      expand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5h-2V5h-3zM3 3h5v2H5v3H3zm16 13h2v5h-5v-2h3zM3 16h2v3h3v2H3z"/></svg>',
      collapse: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 7h3v2h-5V4h2zM8 4h2v5H5V7h3zm10 13v3h-2v-5h5v2zM8 17H5v-2h5v5H8z"/></svg>',
      dict: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 22H6.5A3.5 3.5 0 0 1 3 18.5V5a3 3 0 0 1 3-3h14a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1m-1-2v-3H6.5a1.5 1.5 0 0 0 0 3zM5 15.34A3.5 3.5 0 0 1 6.5 15H19V4H6a1 1 0 0 0-1 1zM8 6h7v2H8z"/></svg>',
   };

   let snackTimer = 0;
   function snack(text, action, onAction) {
      const el = $("snack");
      const [label, button] = el.children;
      label.textContent = text;
      button.textContent = action || "";
      button.onclick = () => {
         el.hidden = true;
         if (onAction) onAction();
      };
      el.hidden = false;
      clearTimeout(snackTimer);
      snackTimer = setTimeout(() => (el.hidden = true), action ? 10000 : 4000);
   }

   function h(tag, attrs, ...children) {
      const el = document.createElement(tag);
      Object.entries(attrs || {}).forEach(([key, value]) => {
         if (value === undefined || value === null) return;
         if (key === "value") el.value = value;
         else el.setAttribute(key, value);
      });
      children.forEach((child) => child != null && el.append(child));
      return el;
   }

   // 5025 → «01:23:45» — всегда в одном виде
   function clock(seconds) {
      const s = Math.max(0, Math.round(Number(seconds) || 0));
      return pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
   }

   // «01:23:45», «1:23:45», «83:45», «5025» → секунды; не понял — null
   function parseTime(text) {
      const value = String(text || "").trim().replace(/[.,]/g, ":");
      if (!value) return null;
      if (/^\d+$/.test(value)) return Number(value);
      const m = value.match(/^(?:(\d{1,3}):)?(\d{1,3}):(\d{1,2})$/);
      if (!m || Number(m[3]) > 59) return null;
      return (Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
   }

   // Время по Москве
   function msk(seconds) {
      const iso = new Date((Number(seconds) + 3 * 3600) * 1000).toISOString();
      return { date: iso.slice(0, 10), time: iso.slice(11, 19) };
   }

   function mskIso(seconds) {
      return new Date((Number(seconds) + 3 * 3600) * 1000).toISOString().slice(0, 19) + "+03:00";
   }

   function minutesOfDay(seconds) {
      const t = msk(seconds).time;
      return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
   }

   // Среднее время суток с учётом перехода через полночь (23:50 и 00:10 → 00:00)
   function circularMean(minutes) {
      if (!minutes.length) return 0;
      let x = 0;
      let y = 0;
      minutes.forEach((m) => {
         const a = (m / 1440) * 2 * Math.PI;
         x += Math.cos(a);
         y += Math.sin(a);
      });
      const angle = Math.atan2(y, x);
      return Math.round((((angle / (2 * Math.PI)) * 1440) + 1440) % 1440);
   }

   // Итоги в часах — целыми: 25 ч 31 мин → «25 ч»; меньше получаса — «<1 ч»
   function hoursText(seconds) {
      const s = Math.round(seconds || 0);
      if (!s) return "0 ч";
      const hrs = Math.round(s / 3600);
      return hrs ? fmt(hrs) + " ч" : "<1 ч";
   }

   function hhmm(minutes) {
      return pad(Math.floor(minutes / 60) % 24) + ":" + pad(minutes % 60);
   }

   function qualityLabel(q) {
      if (q == null) return "FullHD (по умолчанию)";
      if (q === 0) return "видео нет";
      return q >= 2160 ? "4K" : q >= 1440 ? "2K" : q >= 1080 ? "FullHD" : q >= 720 ? "HD" : q >= 360 ? "SD " + q + "p" : "обрабатывается";
   }

   function qualityGroup(q) {
      if (q == null) return "не знаю";
      if (q === 0) return "видео нет";
      return q >= 1080 ? "FullHD" : q >= 720 ? "HD" : q >= 360 ? "SD" : "обработка";
   }

   function vkUrl(id, start) {
      if (!start) return "https://vkvideo.ru/video" + id;
      return "https://vkvideo.ru/video" + id + "?t=" + vkTime(start);
   }

   function vkTime(seconds) {
      const s = Math.round(seconds);
      return Math.floor(s / 3600) + "h" + Math.floor((s % 3600) / 60) + "m" + (s % 60) + "s";
   }

   function pad(n) {
      return String(n).padStart(2, "0");
   }

   function fmt(n) {
      return Number(n || 0).toLocaleString("ru-RU");
   }

   function pct(x) {
      return Math.max(0, Math.min(100, x * 100)).toFixed(3) + "%";
   }

   function cssEscape(text) {
      return window.CSS && CSS.escape ? CSS.escape(text) : String(text).replace(/"/g, '\\"');
   }

   function plural(n, one, few, many) {
      const m10 = n % 10;
      const m100 = n % 100;
      return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
   }

   function debounce(fn, ms) {
      let t = 0;
      return () => {
         clearTimeout(t);
         t = setTimeout(fn, ms);
      };
   }
})();
