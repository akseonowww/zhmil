/*
 * Пути к картинкам из данных.
 * Папки data/, assets/ и fonts/ лежат внутри lite/ — их же использует app (через /lite/…).
 * В data/*.js пути пишутся от папки lite: "./assets/people/stas.webp".
 * Lite открывается по разным адресам (/lite/, /cat, /cat/@2txt), поэтому делаем пути от корня сайта: «/lite/assets/…».
 */
(function () {
   const ROOT = "/lite/";
   const fix = (value) =>
      typeof value === "string" && /^(\.\/)?(assets|data|fonts)\//.test(value) ? ROOT + value.replace(/^\.\//, "") : value;

   (window.STREAM_TAGS || []).forEach((tag) => {
      if (tag.avatar) tag.avatar = fix(tag.avatar);
   });

   const config = window.SITE_CONFIG || {};
   if (config.vote) (config.vote.candidates || []).forEach((c) => (c.photo = fix(c.photo)));
   if (config.auction) {
      config.auction.backgroundImage = fix(config.auction.backgroundImage);
      config.auction.backgroundVideo = fix(config.auction.backgroundVideo);
   }

   (window.CATALOG || []).forEach((title) => {
      if (title.poster) title.poster = fix(title.poster);
   });
   Object.values(window.POSTERS || {}).forEach((found) => {
      if (found && found.poster) found.poster = fix(found.poster);
   });

   window.SITE_ROOT = ROOT;
})();
