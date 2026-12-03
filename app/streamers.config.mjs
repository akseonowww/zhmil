/*
 * Стримеры для новой версии сайта.
 *
 * Добавить стримера — скопируй блок-пример внизу, впиши свои ссылки и id,
 * поставь enabled: true и запусти `npm run sync` в папке app.
 *
 * Поля:
 *   id        — латиницей, попадёт в адрес: /app/#/zhmil
 *   name      — как подписывать на сайте
 *   color     — фирменный цвет (кнопки, акценты, бейджи)
 *   legacy    — true: брать записи, теги, ручной каталог и расписание из общих данных (../data/*.js), как у lite
 *   schedule  — когда обычно стрим (время по timezone, дни: 0 — вс, 1 — пн … 6 — сб)
 *   sources   — откуда тянуть данные скриптом sync:
 *      vk:       { owner: -170567511 }            записи VK Видео (нужен VK_TOKEN в .env)
 *      youtube:  { handle: "@Жмиль" }             видео канала (нужен YT_API_KEY в .env)
 *      telegram: { channel: "KB_Announcments" }   последние посты публичного канала (без ключа)
 *   links     — группы ссылок для главной и хедера. icon: yt, vk, vkp, kk, tg, tw, da, dp, ma, bo, rt, gd, ar
 *   vote      — блок «выборы» (необязательно)
 */
export default [
   {
      id: "zhmil",
      enabled: true,
      name: "Жмиль",
      fullName: "Владислав Жмилевский",
      handle: "@Жмиль",
      site: "Жмилевский.РФ",
      color: "#8653ff", // как кнопка «Смотреть» в lite
      ratingLetter: "Ж",
      about:
         "российский политический блогер, в прошлом преподаватель политологии в Петрозаводском университете. " +
         "Регулярно проводит стримы, на которых разбирает новости политики и общества, а также отвечает на вопросы зрителей.",
      // Главная: картинка сверху, аудиокниги внизу (картинки из общей папки assets/)
      meme: { src: "https://media1.tenor.com/m/Xrv9hFNP6G8AAAAd/о-как-же-базово-жмиль.gif", alt: "О, как же базово" },
      books: [
         {
            title: "Тихий Жмэ",
            cover: "assets/abook-1.webp",
            isNew: true,
            url: "https://youtu.be/Is_WYXjdfB0?si=4myH64wLlSLWmkLy",
            description:
               "Первая глава романа-эпопеи Владислава Жмилевского «Тихий Жмэ» — одно из наиболее значительных, масштабных и талантливых произведений русскоязычной литературы. Действие романа происходит на фоне важнейших событий в истории Америки первой половины XXI века — революции и Гражданской войны, поменявших не только древний уклад американского стримерства, к которому принадлежит главный герой Владислав Жмиль, или просто Жмэ, но и судьбу и облик всей страны.",
            facts: [["Возрастное ограничение", "18+"], ["Рассказчики", "Владислав Жмилевский"], ["Издательство", "Studio ZHMIL-17"], ["Год издания", "2025"], ["Длительность", "34 мин"]],
         },
         {
            title: "Тихий Жмэ: Начало",
            cover: "assets/abook-2.webp",
            isNew: true,
            url: "https://www.youtube.com/watch?v=xv7PvwXkA5w&t",
            description:
               "Предыстория романа-эпопеи Владислава Жмилевского «Тихий Жмэ» — одно из наиболее значительных, масштабных и талантливых произведений русскоязычной литературы. Аудиокнига даст ответы на многие вопросы первой главы, а также расскажет о главном противостоянии в интернете — о «Воперной войне».",
            facts: [["Возрастное ограничение", "18+"], ["Рассказчики", "Владислав Жмилевский"], ["Издательство", "Studio ZHMIL-17"], ["Год издания", "2025"], ["Длительность", "52 мин"]],
         },
         {
            title: "Муринская авантюра",
            cover: "assets/abook-0.webp",
            url: "https://youtu.be/FYKQCgMgMzc?si=5I7EJJTIlaz631pf",
            description:
               "Основано на реальных событиях. Встреча двух давних друзей — Арчипуза и Матеуса — перерастает в невероятное приключение после того, как они знакомятся с новым человеком по имени Якобс.",
            facts: [["Возрастное ограничение", "18+"], ["Рассказчики", "Владислав Жмилевский"], ["Издательство", "Studio ZHMIL-17"], ["Год издания", "2024"], ["Длительность", "38 мин"]],
         },
      ],
      // Дополнительные блоки главной (их нет в lite): лента Telegram и «выборы»
      blocks: { telegram: false, vote: false },
      legacy: true,
      schedule: null, // null — взять из ../data/config.js
      sources: {
         vk: { owner: -170567511, url: "https://vkvideo.ru/@karelian_balsam" },
         youtube: { handle: "@Жмиль" },
         telegram: { channel: "KB_Announcments" },
      },
      links: [
         {
            title: "Донат",
            items: [
               { name: "DonationAlerts", url: "https://www.donationalerts.com/r/jmilevsky", icon: "da" },
               { name: "DonatePay", url: "https://new.donatepay.ru/@1118858", icon: "dp" },
               { name: "MemeAlerts", url: "https://memealerts.com/64e68bcb68226715a5af4ff7", icon: "ma" },
            ],
         },
         {
            title: "Стрим",
            items: [
               { name: "YouTube", url: "https://www.youtube.com/@Жмиль/live", icon: "yt" },
               { name: "VK Play", url: "https://live.vkplay.ru/zhmil", icon: "vkp" },
               { name: "Kick", url: "https://kick.com/zhmilevsky", icon: "kk" },
               { name: "Карельский Бальзам", url: "https://vkvideo.ru/@karelian_balsam", icon: "vk" },
               { name: "Карельский Бальзам", url: "https://t.me/KB_Announcments", icon: "tg" },
               { name: "Twitch", url: "https://twitch.tv/zhmil/", icon: "tw", note: "заблокирован с лета 2022" },
            ],
         },
         {
            title: "Хайлайты",
            items: [
               { name: "Жмиль+", url: "https://web.tribute.tg/l/aF", icon: "bo" },
               { name: "Жмиль смотрит", url: "https://boosty.to/strarkhiv", icon: "bo" },
               { name: "YouTube", url: "https://www.youtube.com/@Жмиль/", icon: "yt" },
               { name: "Rutube", url: "https://rutube.ru/channel/24030621/", icon: "rt" },
               { name: "Алкоголик из Петрозаводска", url: "https://t.me/Zhmilnyonok", icon: "tg" },
               { name: "Жмилевский / Архив 🥂", url: "https://t.me/zhmilevsky", icon: "tg" },
            ],
         },
         {
            title: "Сообщества",
            items: [
               { name: "Карельский Бальзам", url: "https://t.me/KB_Announcments", icon: "tg" },
               { name: "Карельский Бальзам", url: "https://vk.com/karelian_balsam", icon: "vk" },
            ],
         },
         {
            title: "Книга «Словарь новых терминов международно-правовой специфики территорий»",
            items: [
               { name: "[2018] Пост Жмилевского", url: "https://vk.com/wall29205821_281", icon: "vk" },
               { name: "[2018] Web Archive", url: "https://archive.org/embed/20210602_20210602_1417", icon: "ar" },
               { name: "[2018] Google Doc для комментариев", url: "https://docs.google.com/document/d/1NSeKbhSqAGLlfsSG58yrTl7opEYRViOdPtErKA24n8I/edit?usp=sharing", icon: "gd" },
            ],
         },
         {
            title: "Книга «Специфические Территории и особенности их существования. Справочник по международно-правовой специфике территорий»",
            items: [
               { name: "[2018] Пост Жмилевского", url: "https://vk.com/wall29205821_281", icon: "vk" },
               { name: "[2018] Web Archive", url: "https://archive.org/details/20210602_20210602_1412", icon: "ar" },
               { name: "[2018] Google Doc для комментариев", url: "https://docs.google.com/document/d/1JuYLrp4u2sWGttLjm4eAGHPa74t3CnBl66Q-USlnzJc/edit?usp=sharing", icon: "gd" },
            ],
         },
         {
            title: "Книга «Специфические Территории. Международная Классификация»",
            items: [
               { name: "[2017] Пост Жмилевского", url: "https://vk.com/wall29205821_281", icon: "vk" },
               { name: "[2017] Web Archive", url: "https://archive.org/embed/20210602_20210602_1422", icon: "ar" },
            ],
         },
      ],
      footer: { text: "Жмилевский.РФ, 2024–2026", link: { name: "Telegram", url: "https://t.me/zhmilGOOOOOL" } },
      vote: true, // true — взять вопрос и кандидатов из ../data/config.js, числа из ../data/vote.json
   },

   // ---- Пример второго стримера: впиши свои данные и поставь enabled: true ----
   {
      id: "example",
      enabled: false,
      name: "Стример",
      fullName: "Имя Фамилия",
      handle: "@handle",
      color: "#22C55E",
      ratingLetter: "С",
      about: "Пара слов о стримере.",
      legacy: false,
      schedule: { startHour: 19, startMinute: 0, endHour: 23, endMinute: 0, weekdays: [1, 3, 5], timezone: "Europe/Moscow" },
      sources: {
         youtube: { handle: "@handle" },
         telegram: { channel: "channel_name" },
      },
      links: [
         { title: "Стрим", items: [{ name: "YouTube", url: "https://www.youtube.com/@handle/live", icon: "yt" }] },
      ],
   },
];
