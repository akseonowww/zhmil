/*
 * Окно «База» расширения: всё, что сборщик сохранил, по каналам.
 *
 * — Название делится на части (что смотрели), у каждой части свой цвет; под ним — линия таймкодов,
 *   куски окрашены в цвет части, на которую похож таймкод. Наведение на часть подсвечивает её куски, и наоборот.
 * — Названия без тем («Live: Карельский бальзам») — красным, их стоит переименовать.
 * — «К одному стилю» приводит названия канала к одному виду (titles.js), исходное с VK остаётся в original.
 *   Переименованное руками кнопка не трогает. «Новые — в одном стиле» — сборщик сам будет приводить новые записи.
 * — Клик по строке — подробности: правка названия, таймкоды со ссылками на VK, описание.
 *
 * Данные — chrome.storage.local, ключ = канал («@karelian_balsam»): { complete, style, streams: { id: запись } }.
 */
(() => {
   const Titles = window.ZhmilTitles;
   const PAGE = 120;
   const PALETTE = ["#7dd3fc", "#f9a8d4", "#86efac", "#fcd34d", "#c4b5fd", "#fdba74", "#5eead4", "#bef264", "#f0abfc", "#a5b4fc"];
   const DEFAULT_NAMES = { "@karelian_balsam": "Жмиль" };
   const FILTERS = [
      { id: "all", label: "Все", test: () => true },
      { id: "notopics", label: "Без тем", dot: "var(--bad)", test: (e, i) => !i.topics, hint: "Название без тем — например, «Live: Карельский бальзам»" },
      { id: "nochapters", label: "Без таймкодов", dot: "var(--warn)", test: (e) => !e.chapters || !e.chapters.length },
      { id: "offstyle", label: "Не в одном стиле", dot: "var(--muted)", test: (e, i) => i.topics && e.title !== i.styled && e.renamed !== "manual", hint: "«К одному стилю» поменяет их" },
      { id: "renamed", label: "Переименованы", dot: "var(--ok)", test: (e, i) => e.title !== i.original, hint: "Название отличается от VK — исходное сохранено" },
   ];

   const $ = (id) => document.getElementById(id);
   const listEl = $("list");
   const emptyEl = $("empty");
   const tipEl = $("tip");
   const searchEl = $("search");
   const styleBtn = $("style");
   const autoStyle = $("autostyle");

   const state = {
      channels: new Map(), // handle → { name, record }
      current: "",
      filter: "all",
      query: "",
      open: new Set(),
      rows: [],
      shown: 0,
   };
   const infoCache = new WeakMap();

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

   function entries() {
      return Object.values(record().streams || {}).sort((a, b) => (b.ts || 0) - (a.ts || 0) || String(b.date).localeCompare(String(a.date)));
   }

   // Всё, что нужно знать о записи для показа и фильтров (считаем один раз на объект)
   function info(entry) {
      let i = infoCache.get(entry);
      if (i) return i;
      const original = entry.original || entry.title;
      const split = Titles.split(entry.title);
      i = {
         original,
         parts: split.parts,
         topics: Titles.hasTopics(entry.title),
         styled: Titles.normalize(original, entry.date),
         match: Titles.matchChapters(split.parts, entry.chapters || []),
         search: [entry.title, original, entry.description, (entry.chapters || []).map((c) => c[2]).join(" ")].join("\n").toLowerCase().replace(/ё/g, "е"),
      };
      infoCache.set(entry, i);
      return i;
   }

   // ---------- Отрисовка ----------

   function render(keepPlace) {
      renderTabs();
      const all = entries();
      const filter = FILTERS.find((f) => f.id === state.filter) || FILTERS[0];
      const words = state.query.toLowerCase().replace(/ё/g, "е").split(/\s+/).filter(Boolean);
      const counts = {};
      FILTERS.forEach((f) => (counts[f.id] = 0));
      state.rows = all.filter((entry) => {
         const i = info(entry);
         FILTERS.forEach((f) => f.test(entry, i) && counts[f.id]++);
         return filter.test(entry, i) && words.every((w) => i.search.includes(w));
      });
      renderFilters(counts, all);
      renderActions(counts);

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
   }

   function more(count) {
      const next = state.rows.slice(state.shown, state.shown + count);
      const fragment = document.createDocumentFragment();
      next.forEach((entry) => fragment.appendChild(row(entry)));
      listEl.appendChild(fragment);
      state.shown += next.length;
   }

   function renderTabs() {
      const box = $("channels");
      box.textContent = "";
      if (state.channels.size < 2) return;
      state.channels.forEach((c, handle) => {
         const tab = h("button", { class: "tab", type: "button", role: "tab", "aria-selected": String(handle === state.current), title: handle }, c.name, h("small", {}, String(Object.keys((c.record && c.record.streams) || {}).length)));
         tab.onclick = () => {
            state.current = handle;
            state.open.clear();
            history.replaceState(null, "", "#" + encodeURIComponent(handle));
            render();
            window.scrollTo(0, 0);
         };
         box.appendChild(tab);
      });
   }

   function renderFilters(counts, all) {
      const box = $("filters");
      box.textContent = "";
      FILTERS.forEach((f) => {
         const chip = h(
            "button",
            { class: "chip", type: "button", "aria-pressed": String(state.filter === f.id), title: f.hint || "" },
            f.dot ? h("span", { class: "dot", style: "background:" + f.dot }) : null,
            f.label,
            h("b", {}, String(counts[f.id]))
         );
         chip.onclick = () => {
            state.filter = state.filter === f.id && f.id !== "all" ? "all" : f.id;
            render();
         };
         box.appendChild(chip);
      });
      const withChapters = all.filter((e) => e.chapters && e.chapters.length).length;
      const c = state.channels.get(state.current);
      box.appendChild(
         h("span", { class: "stats" }, c ? state.current + " · " + all.length + " видео · с таймкодами " + withChapters + (record().complete ? "" : " · сбор не дошёл до конца") : "")
      );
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

   function row(entry) {
      const i = info(entry);
      const color = (index) => PALETTE[index % PALETTE.length];
      const el = h("article", { class: "row" + (i.topics ? "" : " bad") + (state.open.has(entry.id) ? " open" : ""), "data-id": entry.id });

      // Название по частям, каждая своим цветом
      const title = h("div", { class: "title" });
      if (i.topics) {
         i.parts.forEach((part, index) => {
            if (index) title.appendChild(h("span", { class: "sep" }, ", "));
            title.appendChild(h("span", { class: "part", "data-p": index, style: "--c:" + color(index) }, part));
         });
      } else {
         title.append(entry.title || "(без названия)", h("span", { class: "badge bad" }, "без тем"));
      }
      if (entry.title !== i.original) title.appendChild(h("span", { class: "badge muted", title: "На VK: " + i.original }, "переименовано"));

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
         h("div", { class: "when" }, h("span", {}, entry.date || "—"), h("span", { class: "dur" }, clock(entry.duration))),
         h("div", { class: "body" }, title, line),
         h("div", { class: "tk" + (tk ? "" : " zero"), title: tk ? "Таймкодов: " + tk : "Таймкодов нет" }, String(tk), h("small", {}, "ТК")),
         link(vkUrl(entry.id), "Открыть на VK")
      );
      if (state.open.has(entry.id)) el.appendChild(details(entry));
      return el;
   }

   function link(href, title) {
      const a = h("a", { class: "vk", href, target: "_blank", rel: "noopener", title });
      a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 6v2H5v11h11v-5h2v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zm11-3v8h-2V6.41l-7.79 7.8-1.42-1.42L17.59 5H13V3z"/></svg>';
      return a;
   }

   function details(entry) {
      const i = info(entry);
      const box = h("section", { class: "details" });

      // Название: правка, один стиль, как на VK
      const input = h("input", { value: entry.title, "aria-label": "Название", spellcheck: "false" });
      const save = h("button", { class: "btn contained small", type: "button" }, "Сохранить");
      save.onclick = () => rename(entry, input.value.trim() || i.original, "manual");
      input.onkeydown = (e) => e.key === "Enter" && save.click();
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
      if (entry.title !== i.original) notes.appendChild(h("div", { class: "note" }, "На VK: ", h("b", {}, i.original)));
      if (i.topics && i.styled !== entry.title) notes.appendChild(h("div", { class: "note" }, "В одном стиле: ", h("span", { class: "styled" }, i.styled)));
      if (entry.renamed === "manual") notes.appendChild(h("div", { class: "note" }, "Переименовано руками — «К одному стилю» и сборщик его не трогают."));
      box.appendChild(notes);

      // Таймкоды
      if ((entry.chapters || []).length) {
         const list = h("ul", { class: "chapters" });
         entry.chapters.forEach((chapter, index) => {
            const p = i.match[index];
            const a = h("a", { href: vkUrl(entry.id, chapter[0]), target: "_blank", rel: "noopener" }, clock(chapter[0]) + " – " + clock(chapter[1]));
            list.appendChild(h("li", { "data-c": index, "data-p": p }, h("i", { style: p >= 0 ? "--c:" + PALETTE[p % PALETTE.length] : "" }), a, h("span", {}, chapter[2])));
         });
         box.appendChild(h("div", { class: "field" }, h("div", { class: "label" }, "Таймкоды · " + entry.chapters.length), list));
      } else {
         box.appendChild(h("div", { class: "note" }, "Таймкодов нет — если они появились в описании на VK, открой видео и нажми ⟳ над плеером."));
      }

      if (entry.description) box.appendChild(h("div", { class: "field" }, h("div", { class: "label" }, "Описание"), h("pre", { class: "desc" }, entry.description)));
      box.appendChild(
         h(
            "div",
            { class: "meta" },
            h("span", {}, entry.id),
            h("span", {}, "хэш плеера: " + (entry.hash ? "есть" : "нет")),
            h("span", {}, "обложка: " + (entry.image ? "есть" : "нет"))
         )
      );
      return box;
   }

   // ---------- Наведение: часть названия ↔ куски линии ----------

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
         const seg = event.target.closest(".seg");
         const rowEl = event.target.closest(".row");
         if (!rowEl) return;
         const entry = record().streams[rowEl.dataset.id];
         if (!entry) return;
         if (seg) {
            const chapter = entry.chapters[Number(seg.dataset.c)];
            if (chapter) window.open(vkUrl(entry.id, chapter[0]), "_blank", "noopener");
            return;
         }
         if (event.target.closest("a, button, input, .details")) return;
         if (state.open.has(entry.id)) state.open.delete(entry.id);
         else state.open.add(entry.id);
         rowEl.replaceWith(row(entry));
      });

      searchEl.addEventListener("input", debounce(() => {
         state.query = searchEl.value.trim();
         render();
      }, 120));
      document.addEventListener("keydown", (event) => {
         if (event.key === "/" && document.activeElement.tagName !== "INPUT") {
            event.preventDefault();
            searchEl.focus();
         } else if (event.key === "Escape" && document.activeElement === searchEl) {
            searchEl.value = "";
            state.query = "";
            render();
            searchEl.blur();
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

      new IntersectionObserver((list) => {
         if (list.some((e) => e.isIntersecting) && state.shown < state.rows.length) more(PAGE);
      }, { rootMargin: "800px" }).observe($("sentinel"));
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
      const chapter = entry && entry.chapters[Number(seg.dataset.c)];
      if (!chapter) return;
      tipEl.textContent = "";
      tipEl.append(h("time", {}, clock(chapter[0]) + " – " + clock(chapter[1]) + " · клик — открыть на VK"), chapter[2]);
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

   // ---------- Файлы ----------

   function forFile(stream) {
      const copy = Object.assign({}, stream);
      delete copy.ts;
      delete copy.renamed;
      if (!copy.original || copy.original === copy.title) delete copy.original;
      return copy;
   }

   function buildFile(handle, streams) {
      return (
         "/*\n" +
         " * Записи стримов с vkvideo.ru/" + handle + "\n" +
         " * Собрано: " + new Date().toLocaleDateString("ru-RU") + ", видео: " + streams.length + "\n" +
         " * Файл создаёт расширение lite/tools/vk-collector — руками не правь, просто собери ещё раз.\n" +
         " * chapters: [начало, конец, название] в секундах; original — название на VK, если переименовано.\n" +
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
      snackTimer = setTimeout(() => (el.hidden = true), action ? 10000 : 3500);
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

   function clock(seconds) {
      const s = Math.max(0, Math.round(Number(seconds) || 0));
      const hh = Math.floor(s / 3600);
      const mm = Math.floor((s % 3600) / 60);
      const ss = String(s % 60).padStart(2, "0");
      return hh ? hh + ":" + String(mm).padStart(2, "0") + ":" + ss : mm + ":" + ss;
   }

   function vkUrl(id, start) {
      if (!start) return "https://vkvideo.ru/video" + id;
      const s = Math.round(start);
      return "https://vkvideo.ru/video" + id + "?t=" + Math.floor(s / 3600) + "h" + Math.floor((s % 3600) / 60) + "m" + (s % 60) + "s";
   }

   function pct(x) {
      return Math.max(0, Math.min(100, x * 100)).toFixed(3) + "%";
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
