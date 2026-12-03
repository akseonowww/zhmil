/*
 * Пути к картинкам из общих данных.
 *
 * Папки data/, assets/ и fonts/ лежат в корне репозитория — их используют и lite, и app.
 * В data/*.js пути пишутся от корня: "./assets/people/stas.webp".
 * Lite открывается из папки lite/, поэтому дописываем «../» — один раз, до остальных скриптов.
 */
(function () {
   const ROOT = "../";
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
