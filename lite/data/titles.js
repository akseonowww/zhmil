/*
 * Подсказки для разбора названий стримов в реакции.
 * Сам разбор понимает сокращения без подсказок:
 *   х/ф, к/ф, д/ф  → кино          м/ф, мульт, мультфильм → мульт
 *   аниме          → аниме         сериал, т/с            → сериал
 *   мультсериал    → мультсериал
 *   (1: 5-13) → 1 сезон, серии 5–13;  (5-8) → серии 5–8;  (2002) → год;  (19.11.2026) → дата стрима
 *
 * Здесь — то, что из названия не понять.
 */
window.TITLE_RULES = {
   // Тайтлы, которые пишут без «х/ф», «аниме» и т. п., или пишут по-разному.
   // name — как показывать на сайте, type — film / series / anime / cartoon / animated (мультсериал) / game (игра)
   // words — как его называют в названиях стримов (регистр, ё и дефисы не важны)
   known: [
      { name: "Южный парк", type: "animated", words: ["соус парк", "соуспарк", "южный парк", "south park"] },
      { name: "Человек-паук (MTV)", type: "animated", words: ["человек паук mтv", "человек паук мтv", "человек паук mtv", "человек паук мтв"] },
      { name: "ДжоДжо", type: "anime", words: ["jojo", "джоджо", "джо джо"] },
      { name: "Хантер × Хантер", type: "anime", words: ["хантер хантер", "хантер х хантер", "hunter x hunter"] },

      // Игры (в названиях стримов — «игра StarCraft2», «игра Раймен Легендс»…)
      { name: "StarCraft 2", type: "game", words: ["starcraft2", "starcraft 2", "stalcraft 2", "старкрафт 2", "старкрафт2"] },
      { name: "Rayman Legends", type: "game", words: ["rayman legends", "рейман легенд", "рейман легендс", "раймен легендс", "райвен легендс"] },
      { name: "Hollow Knight", type: "game", words: ["hollow knight", "холлоу найт"] },
      { name: "Frostpunk", type: "game", words: ["frostpunk"] },
      { name: "Доки-Доки", type: "game", words: ["докидоки", "доки доки", "doki doki"] },
      { name: "Call of Duty: World at War", type: "game", words: ["cod world at war", "сod world at war", "соd world at war", "call of duty world at war"] },
      { name: "I'm not a Human", type: "game", words: ["im not a human", "i m not a human"] },
   ],

   // Что не считать реакцией, хоть и стоит после «х/ф» и т. п.
   ignore: ["премия"],
};
