/*
 * Адрес каталога → чей каталог открыт и что в нём (схема адресов — js/links.js):
 *   /cat                 все стримеры (/lite/#streams — то же самое)
 *   /cat/@Жмиль           каталог Жмиля (@zhmil — перекинет на @Жмиль)
 *   /cat/@2txt            каталог Тохи
 *   /cat/@Жмиль/707636 · /g/мафия-2 · /p/дудь · /s/<запись>?t=23m40s — см. js/content.js
 *
 * Здесь: выбрать стримера, поправить ник в адресе, перекинуть старые ссылки #streams/<запись>@<секунда>,
 * переключатель «Все · Жмиль · Тоха» и window.LiteLinks — готовые ссылки для остальных скриптов.
 */
(function () {
   const L = window.CatLinks;
   const list = window.STREAMERS || [];
   const BASE = "/cat";
   const defaultStreamer = list[0] || null;

   // Старые ссылки lite: /lite/#streams/-123_456@5025 → /cat/@Жмиль/s/-123_456?t=1h23m45s
   const legacy = L.fromLiteHash(location.hash, L.nickOf(defaultStreamer));
   if (legacy) history.replaceState(null, "", legacy);

   const onCat = L.parse(location.pathname, location.search, BASE);
   let streamer = null;
   if (onCat && onCat.nick) {
      streamer = L.findStreamer(onCat.nick, list);
      const canonical = L.nickOf(streamer);
      if (!streamer) {
         // Нет такого стримера — весь каталог
         history.replaceState(null, "", BASE + location.search);
      } else if (canonical !== onCat.nick) {
         // /cat/@zhmil → /cat/@Жмиль
         const rest = location.pathname.split("/").slice(3).join("/");
         history.replaceState(null, "", BASE + "/@" + canonical + (rest ? "/" + rest : "") + location.search + location.hash);
      }
   }
   const nick = L.nickOf(streamer);

   // Каталог этого адреса: стример или все сразу
   window.LITE_SCOPE = {
      base: BASE,
      nick,
      streamer,
      streamers: streamer ? [streamer] : list,
      all: !streamer,
   };
   // Для старого кода: кто «главный» на этой странице
   window.LITE_STREAMER = Object.assign({}, streamer || defaultStreamer || {}, { isDefault: !streamer || streamer === defaultStreamer, all: !streamer });

   // Ручной каталог (data/catalog.js) и оценки — Жмиля; в каталоге другого стримера их нет
   if (streamer && streamer !== defaultStreamer) window.CATALOG = [];

   // Плейлисты: из data/playlists.js + каждая персона из data/tags.js
   window.LITE_PLAYLISTS = L.playlists(window.PLAYLISTS || [], window.STREAM_TAGS || []);

   // Ссылки в рамках открытого каталога (того же стримера или всех)
   const url = (route) => L.build(BASE, Object.assign({ nick }, route));
   window.LiteLinks = {
      base: BASE,
      nick,
      url,
      catalog: (extra) => url(Object.assign({ kind: "catalog" }, extra)),
      title: (title, episode) => url(L.titleRoute(nick, title, episode)),
      stream: (id, seconds) => url({ kind: "stream", id, time: seconds || null }),
      playlist: (slugs) => url({ kind: "playlist", slugs: [].concat(slugs) }),
      onCat: () => Boolean(L.parse(location.pathname, "", BASE)),
   };

   if (onCat) document.title = (streamer ? streamer.name : "Все стримеры") + " — каталог";

   // Переключатель «Все · Жмиль · Тоха» рядом с заголовком каталога
   const heading = document.querySelector("#streams .page-title");
   if (heading && list.length > 1) {
      const nav = document.createElement("nav");
      nav.className = "streamer-switch";
      nav.setAttribute("aria-label", "Чей каталог");
      const link = (href, label, active) =>
         '<a href="' + href + '"' + (active ? ' aria-current="page"' : "") + ">" + String(label).replace(/[<>&"]/g, "") + "</a>";
      nav.innerHTML =
         link(BASE, "Все", !streamer) + list.map((s) => link(BASE + "/@" + L.nickOf(s), s.name, s === streamer)).join("");
      heading.insertAdjacentElement("afterend", nav);
   }
})();
