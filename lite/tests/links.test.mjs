/*
 * Адреса каталога (lite/js/links.js) — общие для lite (/cat/…) и app (/app/cat/…).
 */
import test from "node:test";
import assert from "node:assert/strict";
import "../js/links.js";

const L = globalThis.CatLinks;
const STREAMERS = [
   { id: "zhmil", nick: "Жмиль", aliases: ["zhmil"] },
   { id: "2txt", nick: "2txt", aliases: ["тоха"] },
];

test("ники: @Жмиль, @zhmil и регистр — один стример", () => {
   assert.equal(L.nickOf(L.findStreamer("zhmil", STREAMERS)), "Жмиль");
   assert.equal(L.nickOf(L.findStreamer("@ЖМИЛЬ", STREAMERS)), "Жмиль");
   assert.equal(L.nickOf(L.findStreamer("Тоха", STREAMERS)), "2txt");
   assert.equal(L.findStreamer("кто-то", STREAMERS), null);
   assert.equal(L.nickOf({ id: "zhmil", handle: "@Жмиль" }), "Жмиль"); // app: ник из handle
});

test("серии: s03e06 = S03E06 = S3E6 → s3e6; часть игры — число", () => {
   for (const text of ["s03e06", "S03E06", "S3E6", "s3e6", "3x6"]) assert.deepEqual(L.parseEpisode(text), { season: 3, episode: 6 });
   assert.equal(L.formatEpisode(L.parseEpisode("S02E24")), "s2e24");
   assert.deepEqual(L.parseEpisode("7"), { episode: 7, part: 7 });
   assert.equal(L.formatEpisode({ part: 7 }), "7");
});

test("время: 1420 = 23m40s = 23:40", () => {
   assert.equal(L.parseTime("1420"), 1420);
   assert.equal(L.parseTime("23m40s"), 1420);
   assert.equal(L.parseTime("23:40"), 1420);
   assert.equal(L.parseTime("1:02:03"), 3723);
   assert.equal(L.formatTime(1420), "23m40s");
   assert.equal(L.formatTime(3723), "1h2m3s");
});

test("адрес → маршрут", () => {
   const title = L.parse("/cat/@%D0%96%D0%BC%D0%B8%D0%BB%D1%8C/707636", "?e=S02E24", "/cat");
   assert.equal(title.nick, "Жмиль");
   assert.equal(title.kind, "title");
   assert.equal(title.id, "707636");
   assert.deepEqual(title.episode, { season: 2, episode: 24 });
   assert.deepEqual(L.parse("/cat/@Жмиль/707636/s2e24", "", "/cat").episode, { season: 2, episode: 24 });

   const game = L.parse("/app/cat/@Жмиль/g/мафия-2", "?e=7", "/app/cat");
   assert.equal(game.kind, "game");
   assert.equal(game.id, "мафия-2");
   assert.equal(game.episode.part, 7);

   assert.deepEqual(L.parse("/cat/@Жмиль/p/шизоварики/аудиокниги", "", "/cat").slugs, ["шизоварики", "аудиокниги"]);
   const stream = L.parse("/cat/@Жмиль/s/-170567511_456247166", "?t=23m40s", "/cat");
   assert.equal(stream.kind, "stream");
   assert.equal(stream.time, 1420);
   assert.equal(L.parse("/cat/@2txt/s", "", "/cat").kind, "records");
   assert.equal(L.parse("/cat/@2txt/g", "", "/cat").kind, "games");
   assert.equal(L.parse("/cat", "?tag=дудь", "/cat").tag, "дудь");
   assert.equal(L.parse("/catalog", "", "/cat"), null);
});

test("маршрут → адрес (кириллица в адресе как есть)", () => {
   assert.equal(L.build("/cat", { nick: "Жмиль", kind: "title", id: "707636", episode: { season: 2, episode: 24 } }), "/cat/@Жмиль/707636?e=s2e24");
   assert.equal(L.build("/app/cat", { nick: "Жмиль", kind: "stream", id: "-1_2", time: 1420 }), "/app/cat/@Жмиль/s/-1_2?t=23m40s");
   assert.equal(L.build("/cat", { kind: "catalog", tag: "дудь", q: "a b" }), "/cat?tag=дудь&q=a%20b");
   assert.equal(L.build("/cat", { nick: "Жмиль", kind: "playlist", slugs: ["шизоварики", "аудиокниги"] }), "/cat/@Жмиль/p/шизоварики/аудиокниги");
});

test("тайтлы: id Кинопоиска, а без него — имя; игры — /g/<имя>", () => {
   const titles = [
      { key: "казино", title: "Казино", type: "film" },
      { key: "джоджо", title: "ДжоДжо", type: "anime", kp: 707636 },
      { key: "мафия 2", title: "Мафия 2", type: "game" },
      { key: "хантер хантер", title: "Хантер × Хантер", type: "anime" },
   ];
   assert.equal(L.titleId(titles[1]), "707636");
   assert.equal(L.titleId(titles[3]), "хантер-хантер");
   assert.equal(L.matchTitle(titles, "707636").key, "джоджо");
   assert.equal(L.matchTitle(titles, "казино").key, "казино");
   assert.equal(L.matchTitle(titles, "мафия-2", "game").key, "мафия 2");
   assert.equal(L.matchTitle(titles, "мафия-2", "title"), null);
   assert.deepEqual(L.titleRoute("Жмиль", titles[2]), { nick: "Жмиль", kind: "game", id: "мафия-2", episode: null });
});

test("плейлисты: свои + персоны из тегов, вложенные, тег → плейлист", () => {
   const list = L.playlists(
      [
         { name: "Шизоварики", words: ["шизовар*"], children: [{ name: "Аудиокниги", words: ["аудиокниг*"] }] },
         { slug: "подкаст", name: "Жмиль Подкаст", tag: "Подкаст" },
      ],
      [
         { name: "Дудь", group: "people", avatar: "./assets/people/dud.webp" },
         { name: "Кино", group: "content" },
      ]
   );
   assert.deepEqual(list.map((p) => p.slug), ["шизоварики", "подкаст", "дудь"]);
   const chain = L.findPlaylist(list, ["шизоварики", "аудиокниги"]);
   assert.deepEqual(chain.map((p) => p.name), ["Шизоварики", "Аудиокниги"]);
   assert.equal(L.chainHas(chain, { tags: [], text: "Шизоварик: аудиокнига" }), true);
   assert.equal(L.chainHas(chain, { tags: [], text: "Шизоварик" }), false);
   assert.equal(L.playlistForTag(list, "ДУДЬ").slug, "дудь");
   assert.equal(L.playlistForTag(list, "Кино"), null);
});

test("старые адреса → новые", () => {
   const playlists = L.playlists([], [{ name: "Дудь", group: "people" }]);
   const ctx = { streamers: STREAMERS, playlists };
   assert.equal(L.fromLiteHash("#streams/-1_2@5025", "Жмиль"), "/cat/@Жмиль/s/-1_2?t=1h23m45s");
   assert.equal(L.fromAppHash("#/zhmil/catalog?tag=Дудь", ctx), "/app/cat/@Жмиль/p/дудь");
   assert.equal(L.fromAppHash("#/zhmil/catalog?tag=Аниме", ctx), "/app/cat/@Жмиль?tag=аниме");
   assert.equal(L.fromAppHash("#/zhmil/watch/-1_2?at=90", ctx), "/app/cat/@Жмиль/s/-1_2?t=1m30s");
   assert.equal(L.fromAppHash("#/zhmil/catalog?t=хантер хантер", ctx), "/app/cat/@Жмиль/хантер-хантер");
   assert.equal(L.fromAppHash("#/zhmil", ctx), "/app/");
   assert.equal(L.fromAppHash("#/2txt", ctx), "/app/@2txt");
   assert.equal(L.fromAppHash("#/zhmil/auction", ctx), "/app/auction");
   assert.equal(L.fromAppHash("#/zhmil/records", ctx), "/app/cat/@Жмиль/s");
});

test("части стрима: подкаст → плейлист, мультфильмы и игра → тайтлы, время из таймкодов", () => {
   const Parser = {
      parse: (segment) => {
         const m = segment.match(/^(м\/ф|игра)\s+(.+)$/);
         return m ? [{ key: m[2].toLowerCase(), name: m[2], type: m[1] === "игра" ? "game" : "cartoon" }] : [];
      },
   };
   const titles = [
      { key: "рататуй", title: "Рататуй", type: "cartoon" },
      { key: "мафия 2", title: "Мафия 2", type: "game" },
   ];
   const playlists = L.playlists([{ slug: "подкаст", name: "Подкаст", tag: "Подкаст" }], []);
   const parts = L.streamParts(
      { title: "Жмиль Подкаст (Итоги), м/ф Рататуй, игра Мафия 2" },
      { Parser, titles, playlists, tagRules: [{ name: "Подкаст", words: ["подкаст*"] }], chapters: [{ seconds: 4200, label: "Мафия 2 — начало" }] }
   );
   assert.deepEqual(parts.map((p) => p.label), ["Жмиль Подкаст (Итоги)", "Рататуй", "Мафия 2"]);
   assert.equal(parts[0].playlist.slug, "подкаст");
   assert.equal(parts[1].title.key, "рататуй");
   assert.equal(parts[2].time, 4200);
});
