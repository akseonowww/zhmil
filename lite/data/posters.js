/*
 * Данные с Кинопоиска для каталога: обложка, жанры, рейтинг, год.
 * Файл создаёт lite/tools/kp.mjs (npm run kp). Постеры лежат в lite/assets/posters/<kp>.jpg,
 * исходная ссылка — в posterUrl. Не та обложка — поправь kp, удали poster и старый файл постера
 * или поставь "skip": true, чтобы скрипт строку больше не трогал.
 * "missing": true — на Кинопоиске не нашлось.
 */
window.POSTERS = {
   "астрал 3": {"kp":798277,"name":"Астрал 3","year":2015,"type":"movie","genres":["ужасы"],"rating":5.8,"poster":"./assets/posters/798277.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1898899/b0eaf0f4-f9d7-43c0-9192-af6fe24e9951/300x450"},
   "военная игра": {"kp":730426,"name":"Новая цена — верная","year":1972,"type":"tv-series","genres":["игра","реальное ТВ","семейный"],"rating":null,"poster":"./assets/posters/730426.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1599028/f09cd4d6-1cda-4c90-b098-8221b226ad44/300x450"},
   "война миров": {"kp":81289,"name":"Война миров","year":2005,"type":"movie","genres":["фантастика","боевик","триллер"],"rating":7.1,"poster":"./assets/posters/81289.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/10703959/b80d6383-7a1a-443b-af83-a745ce1b3fe2/300x450"},
   "за пивом": {"kp":1389553,"name":"За пивом!","year":2022,"type":"movie","genres":["военный","драма","история"],"rating":7.4,"poster":"./assets/posters/1389553.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/6201401/70f5e1af-eaf0-41be-b806-1d8cb85f68f7/300x450"},
   "казино": {"kp":2494,"name":"Казино","year":1995,"type":"movie","genres":["драма","криминал"],"rating":8.1,"poster":"./assets/posters/2494.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1704946/b648db4a-60c5-4cd8-ab8a-4f79d5609cd5/300x450"},
   "клетки за работой": {"kp":1172367,"name":"Клетки за работой!","year":2018,"type":"anime","genres":["аниме","мультфильм","боевик","комедия","фантастика"],"rating":7.4,"poster":"./assets/posters/1172367.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1773646/57f8fdc9-a45b-41d5-8316-5d152b4e0d1a/300x450"},
   "косяки студсовета": {"kp":493386,"name":"Косяки","year":2011,"type":"movie","genres":["мелодрама","комедия","криминал"],"rating":6.5,"poster":"./assets/posters/493386.webp","doubt":true,"posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1629390/63321a61-bc04-400e-91bf-0f70c1fcb1af/300x450"},
   "смешарики начало": {"kp":570117,"name":"Смешарики. Начало","year":2011,"type":"cartoon","genres":["мультфильм","комедия","приключения","семейный","детский"],"rating":6.4,"poster":"./assets/posters/570117.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1599028/d0294fdb-8eb1-48db-adca-485aa4388d81/300x450"},
   "французский вестник": {"kp":1211076,"name":"Французский вестник. Приложение к газете «Либерти. Канзас ивнинг сан»","year":2020,"type":"movie","genres":["драма","мелодрама","комедия"],"rating":7.5,"poster":"./assets/posters/1211076.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/4303601/6aaba78d-2883-4f0a-8465-1228993dd20c/300x450"},
   "эпидемия": {"kp":711072,"name":"Эпидемия","year":2013,"type":"movie","genres":["ужасы","фантастика","триллер"],"rating":5.9,"poster":"./assets/posters/711072.webp","posterUrl":"https://cdnrrviubnyuntopbez5.svc.cdn.yandex.net/get-kinopoisk-image/1599028/93d075cb-6033-4aae-bd89-1e26b503f4b2/300x450"}
};
