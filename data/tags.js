/*
 * Теги для стримов. Ищутся в названии записи (и в описании, если оно есть).
 *
 *   name  — как тег выглядит на сайте
 *   group — "content": что смотрели / чем занимались (плитки «Жанры» в каталоге)
 *           "people":  кто упоминается (кружки «Персоны»)
 *   avatar — только для people: картинка-аватарка. Положи файл в assets/people/
 *           с таким именем — пока его нет, в кружке будет первая буква
 *   type  — только для content: какой тип реакций сюда же относится
 *           ("film", "series", "anime", "cartoon", "animated" — мультсериал);
 *           несколько типов — types: ["cartoon", "animated"]
 *   words — по каким словам искать:
 *           "стас"   — ровно это слово
 *           "штеф*"  — всё, что начинается с «штеф»: Штеф, Штефанов, Штефановым
 *           "х/ф"    — можно со знаками и фразой из нескольких слов
 * Регистр и буква ё не важны. Порядок здесь = порядок кнопок на сайте.
 */
window.STREAM_TAGS = [
   // ---- Что смотрели ----
   { name: "Аниме", group: "content", type: "anime", words: ["аниме", "anime"] },
   { name: "Сериалы", group: "content", type: "series", words: ["сериал*"] },
   { name: "Кино", group: "content", type: "film", words: ["х/ф", "д/ф", "фильм*", "кино"] },
   { name: "Мультфильмы", group: "content", types: ["cartoon", "animated"], words: ["м/ф", "мульт*", "соус парк", "соуспарк", "южный парк"] },
   { name: "Игры", group: "content", words: ["игр*", "gta*", "гта", "майнкрафт*", "minecraft", "starcraft*"] },
   { name: "Подкаст", group: "content", words: ["подкаст*", "докаст*"] },
   { name: "Интервью", group: "content", words: ["интервью"] },
   { name: "СВО и фронт", group: "content", words: ["сво", "фронт*"] },

   // ---- Кто упоминается ----
   { name: "Стас", group: "people", avatar: "./assets/people/stas.webp", words: ["стас", "стаса", "стасу", "стасом", "стасай", "ай как просто"] },
   { name: "Штефанов", group: "people", avatar: "./assets/people/shtefanov.webp", words: ["штеф*"] },
   { name: "Кац", group: "people", avatar: "./assets/people/kats.webp", words: ["кац", "каца", "кацу", "кацем"] },
   { name: "Дудь", group: "people", avatar: "./assets/people/dud.webp", words: ["дудь", "дудя", "дудю", "дудем"] },
   { name: "Шарий", group: "people", avatar: "./assets/people/shariy.webp", words: ["шарий", "шария", "шарию", "шарием"] },
   { name: "Хесус", group: "people", avatar: "./assets/people/hesus.webp", words: ["хесус*", "jesusavgn"] },
   { name: "Собчак", group: "people", avatar: "./assets/people/sobchak.webp", words: ["собчак"] },
   { name: "Хаос Трикс", group: "people", avatar: "./assets/people/haos-tricks.webp", words: ["haos*", "chaos*", "хаос трикс"] },
   { name: "Мэддисон", group: "people", avatar: "./assets/people/maddison.webp", words: ["мэддисон*", "мэдисон*"] },
];
