/*
 * Настройки сайта.
 * Меняй значения здесь — в js/ ничего трогать не нужно.
 */
window.SITE_CONFIG = {
   site: {
      name: "ЖМИЛЕВСКИЙ.РФ",
      shortName: "Жмилевский.РФ",
      donationUrl: "https://www.donationalerts.com/r/jmilevsky",
      telegramUrl: "https://t.me/zhmilGOOOOOL",
   },
   // Расписание стримов для главной страницы.
   schedule: {
      startHour: 12,
      startMinute: 0,
      endHour: 13,
      endMinute: 0,
      weekdays: [1, 2, 3, 4, 5, 0],
      timezone: "Europe/Moscow",
   },
   links: {
      donation: [
         { name: "DonationAlerts", url: "https://www.donationalerts.com/r/jmilevsky", icon: "da" },
         { name: "DonatePay", url: "https://new.donatepay.ru/@1118858", icon: "dp" },
         { name: "MemeAlerts", url: "https://memealerts.com/64e68bcb68226715a5af4ff7", icon: "ma" },
      ],
      streams: [
         { name: "YouTube", url: "https://www.youtube.com/@Жмиль/live", icon: "yt" },
         { name: "VK Play", url: "https://live.vkplay.ru/zhmil", icon: "vkp" },
         { name: "Kick", url: "https://kick.com/zhmilevsky", icon: "kk" },
         { name: "Карельский Бальзам", url: "https://vkvideo.ru/@karelian_balsam", icon: "vk" },
         { name: "Telegram", url: "https://t.me/KB_Announcments", icon: "tg" },
      ],
   },
   catalog: {
      showPosters: true,
      showStreamTitles: true,
      durationFormat: "human",
      kpApiKey: "",
   },
   // Выборы на главной: бюллетень, а сам голос — в Telegram-опросе.
   // Telegram пускает голосовать один раз с аккаунта.
   // Как включить:
   //   1. Создай опрос в канале (вопрос и варианты как в бюллетене).
   //   2. В Telegram нажми на опрос → «Копировать ссылку».
   //   3. Вставь её в telegramPost, например "https://t.me/zhmilGOOOOOL/5".
   // Пока ссылки нет, кнопка ведёт просто в канал.
   vote: {
      subtitle: "для голосования на выборах главного по базе",
      question: "Кто базовее?",
      channel: "https://t.me/zhmilGOOOOOL",
      telegramPost: "https://t.me/zhmilGOOOOOL/40",
      // Свой адрес с числами, если они лежат не в data/vote.json (обычно пусто).
      resultsUrl: "",
      // Фото положи в assets/vote/ и впиши путь, например "./assets/vote/zhmil.webp".
      // Без фото будет первая буква фамилии.
      candidates: [
         {
            surname: "Жмилевский",
            short: "Жмиль", // как подписывать на полоске
            name: "Владислав",
            about: "политический блогер, стример",
            photo: "",
         },
         {
            surname: "Хесус",
            short: "Хесус",
            name: "",
            about: "стример",
            photo: "",
         },
      ],
   },

   // Помойный аукцион
   auction: {
      // С какого времени стартует таймер, в минутах
      startMinutes: 10,
      // Фон: картинка и видео поверх неё (без звука, по кругу).
      // Пока видео грузится или если оно не открылось — видна картинка.
      // Надёжнее скачать оба файла в assets/ и вписать сюда пути вида "./assets/paris.mp4".
      // Видео: «Eiffel tower illuminated at night» с mixkit.co (бесплатная лицензия Mixkit).
      backgroundImage:
         "https://avatars.mds.yandex.net/i?id=f00f89c819bcd3460c53c0ced449b4e9_l-9181224-images-thumbs&n=13",
      backgroundVideo: "https://assets.mixkit.co/videos/4353/4353-720.mp4",
      // Текст над таймером по умолчанию. Прямо на странице его тоже можно поменять.
      comment: "",
   },
};
