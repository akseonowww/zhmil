/*
 * Адреса каталога — одна схема для lite и app. Отличается только начало:
 *   lite — /cat/…      app — /app/cat/…
 *
 *   /cat                                   весь каталог (все стримеры)
 *   /cat/@Жмиль                             каталог стримера (@zhmil — то же самое, перекинет на @Жмиль)
 *   /cat/@Жмиль/707636                      фильм, сериал, аниме — id Кинопоиска (если id ещё нет — имя: /казино)
 *   /cat/@Жмиль/707636?e=s2e24              серия: s2e24 = S02E24 = s02e24 (пишем коротко, маленькими)
 *   /cat/@Жмиль/g/мафия-2?e=7               игра, 7-я часть прохождения (/g — все игры)
 *   /cat/@Жмиль/p/шизоварики/аудиокниги      плейлист и вложенный плейлист (/p — все плейлисты)
 *   /cat/@Жмиль/s/-170567511_456247166?t=23m40s   запись стрима с 23:40 (t=1420 — то же самое; /s — все записи)
 *   ?tag=обзоры   ?q=поиск                   фильтры каталога
 *
 * Файл обычный (не модуль): в lite он кладёт window.CatLinks, app подключает его так же (src/lib/links.js),
 * скрипты в lite/tools — через vm. Плейлисты — lite/data/playlists.js, стримеры — lite/data/streamers.js.
 */
(function (root) {
   "use strict";

   // ---------------- слова ----------------

   function simplify(text) {
      return String(text || "")
         .toLowerCase()
         .replace(/ё/g, "е")
         .replace(/[^a-zа-я0-9]+/g, " ")
         .trim();
   }

   // «Мафия 2» → «мафия-2», «Хантер × Хантер» → «хантер-хантер»
   function slug(text) {
      return simplify(text).replace(/\s+/g, "-");
   }

   const norm = (text) => simplify(String(text || "").replace(/^@/, ""));

   // "штеф*" → начало слова, "стас" → слово целиком, "оперная война" → фраза
   function parseWord(word) {
      const prefix = /\*$/.test(word);
      const text = simplify(String(word).replace(/\*$/, ""));
      return { text, prefix, phrase: text.includes(" ") };
   }

   function textHas(text, words) {
      const clean = simplify(text);
      const padded = " " + clean + " ";
      const list = clean.split(" ");
      return words.some((w) =>
         w.phrase
            ? padded.includes(" " + w.text + (w.prefix ? "" : " "))
            : list.some((x) => (w.prefix ? x.startsWith(w.text) : x === w.text))
      );
   }

   // Теги по словам (правила из lite/data/tags.js: { name, words: ["штеф*", …] })
   function detectTags(text, rules) {
      return (rules || []).filter((rule) => textHas(text, (rule.words || []).map((w) => (typeof w === "string" ? parseWord(w) : w)))).map((rule) => rule.name);
   }

   // ---------------- стримеры ----------------

   // По нику из адреса: «Жмиль», «zhmil», «@ЖМИЛЬ» — один и тот же стример
   function findStreamer(nick, streamers) {
      const wanted = norm(nick);
      if (!wanted) return null;
      return (
         (streamers || []).find((s) => [s.nick, s.id, s.handle].concat(s.aliases || []).some((name) => name && norm(name) === wanted)) || null
      );
   }

   // Ник в адресе: nick (lite/data/streamers.js), иначе handle (app/streamers.config.mjs: "@Жмиль"), иначе id
   const nickOf = (streamer) => (streamer ? String(streamer.nick || streamer.handle || streamer.id || "").replace(/^@/, "") : "");

   // ---------------- серии и время ----------------

   // "s2e24" / "S02E24" / "2x24" → { season: 2, episode: 24 };  "7" / "e7" → { episode: 7, part: 7 }
   function parseEpisode(text) {
      const value = String(text || "").trim().toLowerCase();
      let m = value.match(/^s(\d+)\s*e(\d+)$/) || value.match(/^(\d+)\s*[x×:]\s*(\d+)$/);
      if (m) return { season: Number(m[1]), episode: Number(m[2]) };
      m = value.match(/^[e#]?(\d+)$/);
      if (m) return { episode: Number(m[1]), part: Number(m[1]) };
      return null;
   }

   function formatEpisode(e) {
      if (!e) return "";
      if (e.season) return "s" + e.season + "e" + (e.episode || 1);
      const n = e.part || e.episode;
      return n ? String(n) : "";
   }

   // "1420" / "23m40s" / "1h2m" / "23:40" / "1:02:03" → секунды
   function parseTime(text) {
      const value = String(text || "").trim().toLowerCase();
      if (!value) return null;
      if (/^\d+$/.test(value)) return Number(value);
      const clock = value.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
      if (clock) return Number(clock[1] || 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
      const units = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
      if (units && (units[1] || units[2] || units[3])) return Number(units[1] || 0) * 3600 + Number(units[2] || 0) * 60 + Number(units[3] || 0);
      return null;
   }

   // 1420 → "23m40s", 3723 → "1h2m3s"
   function formatTime(seconds) {
      const total = Math.max(0, Math.floor(Number(seconds) || 0));
      if (!total) return "";
      const h = Math.floor(total / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      return (h ? h + "h" : "") + (m ? m + "m" : "") + (s ? s + "s" : "");
   }

   // ---------------- адрес ⇄ маршрут ----------------

   function decode(part) {
      try {
         return decodeURIComponent(part);
      } catch (e) {
         return part;
      }
   }

   /*
    * parse("/cat/@Жмиль/707636", "?e=s2e24", "/cat") →
    *   { nick: "Жмиль", kind: "title", id: "707636", slugs: [], episode: { season: 2, episode: 24 }, time: null, tag: "", q: "", params }
    * kind: catalog | title | game | games | playlist | playlists | stream | records. Не наш адрес — null.
    */
   function parse(pathname, search, base) {
      const path = String(pathname || "").split("/").map(decode).join("/");
      const prefix = String(base || "/cat").replace(/\/+$/, "");
      if (path !== prefix && !path.startsWith(prefix + "/")) return null;
      const parts = path.slice(prefix.length).split("/").filter(Boolean);
      const params = new URLSearchParams(search || "");
      const route = { nick: "", kind: "catalog", id: "", slugs: [], episode: null, time: null, tag: params.get("tag") || "", q: params.get("q") || "", params };

      if (parts[0] && parts[0].charAt(0) === "@") route.nick = parts.shift().slice(1);
      const head = parts[0];
      if (head === "g") {
         route.kind = parts[1] ? "game" : "games";
         route.id = parts[1] || "";
      } else if (head === "p") {
         route.kind = parts.length > 1 ? "playlist" : "playlists";
         route.slugs = parts.slice(1);
      } else if (head === "s") {
         route.kind = parts[1] ? "stream" : "records";
         route.id = parts[1] || "";
      } else if (head) {
         route.kind = "title";
         route.id = head;
         if (parts[1]) route.episode = parseEpisode(parts[1]); // /707636/s2e24 — тоже можно
      }
      if (params.has("e")) route.episode = parseEpisode(params.get("e"));
      if (params.has("t")) route.time = parseTime(params.get("t"));
      return route;
   }

   // build("/cat", { nick: "Жмиль", kind: "title", id: "707636", episode: { season: 2, episode: 24 } }) → "/cat/@Жмиль/707636?e=s2e24"
   // extra — другие параметры адреса (mode, type…): пустые не пишутся
   function build(base, route) {
      const r = route || {};
      let path = String(base || "/cat").replace(/\/+$/, "");
      if (r.nick) path += "/@" + r.nick;
      if (r.kind === "title") path += "/" + r.id;
      else if (r.kind === "game") path += "/g/" + r.id;
      else if (r.kind === "games") path += "/g";
      else if (r.kind === "playlist") path += "/p/" + (r.slugs || []).join("/");
      else if (r.kind === "playlists") path += "/p";
      else if (r.kind === "stream") path += "/s/" + r.id;
      else if (r.kind === "records") path += "/s";

      const query = [];
      const add = (key, value) => {
         // Кириллицу оставляем как есть («?tag=дудь»), кодируем только служебные знаки
         if (value !== undefined && value !== null && value !== "") query.push(key + "=" + String(value).replace(/[%&#+=?\s]/g, encodeURIComponent));
      };
      add("e", formatEpisode(r.episode));
      add("t", formatTime(r.time));
      add("tag", r.tag);
      add("q", r.q);
      Object.entries(r.extra || {}).forEach(([key, value]) => add(key, value));
      return path + (query.length ? "?" + query.join("&") : "");
   }

   // ---------------- тайтлы, игры ----------------

   const isGame = (title) => Boolean(title) && title.type === "game";

   // id для адреса: Кинопоиск, а пока его нет — имя («казино», «хантер-хантер»)
   function titleId(title) {
      if (!title) return "";
      if (!isGame(title) && title.kp) return String(title.kp);
      return slug(title.title || title.name || title.key);
   }

   // Маршрут к карточке: фильм/сериал — /<id>, игра — /g/<имя>
   function titleRoute(nick, title, episode) {
      return { nick, kind: isGame(title) ? "game" : "title", id: titleId(title), episode: episode || null };
   }

   // Тайтл по id из адреса: сначала id Кинопоиска, потом имя
   function matchTitle(titles, id, kind) {
      const list = (titles || []).filter((t) => (kind === "game" ? isGame(t) : kind === "title" ? !isGame(t) : true));
      const wanted = String(id || "");
      if (!wanted) return null;
      if (/^\d+$/.test(wanted)) {
         const byKp = list.find((t) => String(t.kp || "") === wanted);
         if (byKp) return byKp;
      }
      const s = slug(wanted);
      return list.find((t) => slug(t.title) === s || slug(t.key) === s) || null;
   }

   // ---------------- плейлисты ----------------

   function normalizePlaylist(raw) {
      const tags = [].concat(raw.tags || [], raw.tag ? [raw.tag] : []);
      return {
         slug: raw.slug || slug(raw.name),
         name: raw.name || raw.slug || "",
         cover: raw.cover || "",
         description: raw.description || "",
         order: raw.order === "old" ? "old" : "new",
         tags,
         words: (raw.words || []).map(parseWord),
         children: (raw.children || []).map(normalizePlaylist),
         auto: Boolean(raw.auto),
      };
   }

   // Плейлисты = заданные вручную (lite/data/playlists.js) + каждая персона из тегов (Дудь, Стас, Кац…)
   function playlists(manual, tagRules) {
      const list = (manual || []).map(normalizePlaylist);
      const covered = new Set(list.filter((p) => p.tags.length === 1 && !p.words.length).map((p) => norm(p.tags[0])));
      const slugs = new Set(list.map((p) => p.slug));
      (tagRules || [])
         .filter((rule) => rule.group === "people" && !covered.has(norm(rule.name)) && !slugs.has(slug(rule.name)))
         .forEach((rule) => list.push(normalizePlaylist({ name: rule.name, cover: rule.avatar || "", tags: [rule.name], auto: true })));
      return list;
   }

   // ["шизоварики", "аудиокниги"] → [родитель, вложенный]; не нашлось — []
   function findPlaylist(list, slugs) {
      const chain = [];
      let level = list || [];
      for (const part of slugs || []) {
         const found = level.find((p) => p.slug === slug(part));
         if (!found) return [];
         chain.push(found);
         level = found.children;
      }
      return chain;
   }

   // Подходит ли запись/тайтл: item = { tags: [...], text: "название и описание" }
   function playlistHas(playlist, item) {
      const tags = (item.tags || []).map(norm);
      const byTag = playlist.tags.some((tag) => tags.includes(norm(tag)));
      const byWords = playlist.words.length > 0 && textHas(item.text || "", playlist.words);
      if (!playlist.tags.length && !playlist.words.length) return false;
      return byTag || byWords;
   }

   // Вложенный плейлист: подходит под родителя И под себя
   function chainHas(chain, item) {
      return chain.length > 0 && chain.every((p) => playlistHas(p, item));
   }

   // Тег, у которого есть свой плейлист («Дудь» → /p/дудь)
   function playlistForTag(list, tag) {
      const wanted = norm(tag);
      return (list || []).find((p) => p.tags.length === 1 && !p.words.length && norm(p.tags[0]) === wanted) || null;
   }

   // ---------------- части стрима ----------------

   /*
    * Из чего состоит запись: «Жмиль Подкаст (СВО), м/ф Рататуй, м/ф Дикий Робот, игра Мафия 2» →
    *   [{ label: "Жмиль Подкаст (СВО)", playlist }, { label: "Рататуй", title }, …, { label: "Мафия 2", title (игра) }]
    * У каждой части — время, если в таймкодах описания есть похожая строка.
    *   Parser — TitleParser (lite/js/titles.js), titles — тайтлы каталога, chapters — [{ seconds, label }]
    */
   function streamParts(stream, { Parser, titles = [], playlists: lists = [], chapters = [], tagRules = [], cleanTitle } = {}) {
      const raw = cleanTitle ? cleanTitle(stream.title) : String(stream.title || "");
      const segments = splitTitle(raw);
      const byKey = new Map((titles || []).map((t) => [t.key, t]));
      const used = new Set();
      const parts = [];
      segments.forEach((segment) => {
         const items = Parser ? Parser.parse(segment) : [];
         const item = items[0];
         const title = item ? byKey.get(item.key) || null : null;
         const tags = detectTags(segment, tagRules);
         const playlist = title ? null : (lists || []).find((p) => playlistHas(p, { tags, text: segment })) || null;
         const label = title ? title.title : segment.replace(/\s*\([^)]*\d{2}\.\d{2}[^)]*\)\s*$/, "").trim();
         if (!label) return;
         const time = findChapter(chapters, title ? [title.title, item.name, title.original] : [segment], used);
         parts.push({ label, segment, title, playlist, episode: item && item.season ? { season: item.season, episode: (item.episodes || [])[0] || 1 } : null, time });
      });
      return parts;
   }

   // «a, b (1: 2-3), c» → ["a", "b (1: 2-3)", "c"] — запятые внутри скобок не режут
   function splitTitle(title) {
      const parts = [];
      let depth = 0;
      let current = "";
      for (const ch of String(title || "")) {
         if (ch === "(" || ch === "«") depth++;
         if ((ch === ")" || ch === "»") && depth > 0) depth--;
         if ((ch === "," || ch === ";") && depth === 0) {
            parts.push(current);
            current = "";
         } else current += ch;
      }
      parts.push(current);
      return parts.map((p) => p.trim()).filter(Boolean);
   }

   function findChapter(chapters, names, used) {
      const wanted = names.map(simplify).filter((n) => n.length > 2);
      const hit = (chapters || []).find(
         (c) => c.seconds !== undefined && !used.has(c.seconds) && wanted.some((name) => simplify(c.label).includes(name))
      );
      if (!hit) return null;
      used.add(hit.seconds);
      return hit.seconds;
   }

   // ---------------- старые адреса ----------------

   // lite: «#streams/-123_456@5025» → «/cat/@Жмиль/s/-123_456?t=1h23m45s»
   function fromLiteHash(hash, nick) {
      const m = String(hash || "").match(/^#streams\/(-?\d+_\d+)(?:@(\d+))?/);
      if (!m) return null;
      return build("/cat", { nick, kind: "stream", id: m[1], time: m[2] ? Number(m[2]) : null });
   }

   /*
    * app: «#/zhmil/catalog?tag=Дудь» → «/app/cat/@Жмиль/p/дудь», «#/zhmil/watch/<id>?at=90» → «…/s/<id>?t=1m30s»,
    * «#/zhmil/catalog?t=казино» → «…/казино», «#/zhmil/auction» → «/app/auction», «#/kit» → «/app/kit».
    */
   function fromAppHash(hash, { streamers = [], playlists: lists = [], base = "/app" } = {}) {
      const text = String(hash || "").replace(/^#\/?/, "");
      if (!text) return null;
      const [pathPart, queryPart = ""] = text.split("?");
      const parts = pathPart.split("/").filter(Boolean).map(decode);
      const q = new URLSearchParams(queryPart);
      const cat = base.replace(/\/+$/, "") + "/cat";
      if (parts[0] === "kit") return base + "/kit";
      const streamer = findStreamer(parts[0], streamers);
      const nick = nickOf(streamer) || parts[0] || "";
      const isDefault = streamer && streamers[0] === streamer;
      const page = parts[1] || "home";
      if (page === "home") return base + "/" + (isDefault || !nick ? "" : "@" + nick);
      if (page === "auction") return base + "/auction";
      if (page === "records") return build(cat, { nick, kind: "records" });
      if (page === "watch" && parts[2]) return build(cat, { nick, kind: "stream", id: parts[2], time: parseTime(q.get("at")) });
      if (page === "catalog") {
         if (q.get("t")) return build(cat, { nick, kind: "title", id: slug(q.get("t")) });
         if (q.get("s")) return build(cat, { nick, kind: "stream", id: q.get("s") });
         const tag = q.get("tag");
         const playlist = tag ? playlistForTag(lists, tag) : null;
         if (playlist) return build(cat, { nick, kind: "playlist", slugs: [playlist.slug] });
         const extra = {};
         ["type", "mode", "status"].forEach((key) => q.get(key) && (extra[key] = q.get(key)));
         return build(cat, { nick, kind: "catalog", tag: tag ? tag.toLowerCase() : "", q: q.get("q") || "", extra });
      }
      return null;
   }

   root.CatLinks = {
      simplify,
      slug,
      parseWord,
      textHas,
      detectTags,
      findStreamer,
      nickOf,
      parseEpisode,
      formatEpisode,
      parseTime,
      formatTime,
      parse,
      build,
      isGame,
      titleId,
      titleRoute,
      matchTitle,
      playlists,
      findPlaylist,
      playlistHas,
      chainHas,
      playlistForTag,
      streamParts,
      splitTitle,
      fromLiteHash,
      fromAppHash,
   };
})(typeof window !== "undefined" ? window : globalThis);
