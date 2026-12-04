/*
 * Стримеры в каталоге. У каждого свой адрес и свой файл записей.
 *
 *   id      — внутреннее имя (то же, что в app/streamers.config.mjs)
 *   nick    — ник в адресе: /cat/@Жмиль, /cat/@2txt
 *   aliases — другие ники, которые тоже открывают этого стримера и перекидывают на основной (/cat/@zhmil → /cat/@Жмиль)
 *   name    — как подписывать на сайте
 *   streams — файл с записями. Его создаёт lite/tools/script.js: открой канал стримера на vkvideo.ru,
 *             запусти скрипт в консоли и положи скачанный streams.js по этому пути (/lite/… = папка lite)
 *   channel — канал записей (для подсказок)
 *
 * /cat — все стримеры вместе. Первый в списке — стример по умолчанию (главная сайта).
 * Новый стример: добавь строку и положи его streams.js в lite/data/streamers/<id>/.
 */
window.STREAMERS = [
   { id: "zhmil", nick: "Жмиль", aliases: ["zhmil"], name: "Жмиль", streams: "/lite/data/streams.js", channel: "https://vkvideo.ru/@karelian_balsam" },
   { id: "2txt", nick: "2txt", aliases: ["тоха", "toha"], name: "Тоха", streams: "/lite/data/streamers/2txt/streams.js", channel: "" },
   // «Другие» — записи появятся, когда положишь их streams.js (как у Тохи)
   { id: "dk", nick: "ДК", aliases: ["дк", "dk"], name: "ДК", streams: "/lite/data/streamers/dk/streams.js", channel: "" },
   { id: "bratishkin", nick: "Братишкин", aliases: ["bratishkin", "bratishkinoff"], name: "Братишкин", streams: "/lite/data/streamers/bratishkin/streams.js", channel: "https://www.twitch.tv/bratishkinoff" },
   { id: "conway", nick: "Конвей", aliases: ["conway"], name: "Конвей", streams: "/lite/data/streamers/conway/streams.js", channel: "" },
   { id: "deadp47", nick: "Дедпи", aliases: ["deadp47", "дед"], name: "Дедпи", streams: "/lite/data/streamers/deadp47/streams.js", channel: "https://www.youtube.com/@deadp47" },
   { id: "maizenberg", nick: "Майзенберг", aliases: ["maizenberg"], name: "Майзенберг", streams: "/lite/data/streamers/maizenberg/streams.js", channel: "https://www.youtube.com/@maizenberg" },
   { id: "stas", nick: "Стас", aliases: ["stas", "ай как просто"], name: "Стас", streams: "/lite/data/streamers/stas/streams.js", channel: "" },
   { id: "shtefanov", nick: "Штефанов", aliases: ["shtefanov"], name: "Штефанов", streams: "/lite/data/streamers/shtefanov/streams.js", channel: "" },
   { id: "itpedia", nick: "Айтипедия", aliases: ["itpedia"], name: "Айтипедия", streams: "/lite/data/streamers/itpedia/streams.js", channel: "" },
   { id: "jesus", nick: "Хесус", aliases: ["jesus", "jesusavgn"], name: "Хесус", streams: "/lite/data/streamers/jesus/streams.js", channel: "https://www.twitch.tv/jesusavgn" },
   { id: "kuzma", nick: "Кузьма", aliases: ["kuzma"], name: "Кузьма", streams: "/lite/data/streamers/kuzma/streams.js", channel: "" },
   { id: "khovansky", nick: "Хованский", aliases: ["khovansky", "хова"], name: "Хованский", streams: "/lite/data/streamers/khovansky/streams.js", channel: "https://www.youtube.com/@russianstandup" },
   { id: "maddyson", nick: "Мэд", aliases: ["maddyson", "мэддисон"], name: "Мэд", streams: "/lite/data/streamers/maddyson/streams.js", channel: "" },
   { id: "bettervoice", nick: "BetterVoice", aliases: ["bettervoice", "беттервойс"], name: "BetterVoice", streams: "/lite/data/streamers/bettervoice/streams.js", channel: "" },
];
