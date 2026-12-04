/*
 * Разбор названий стримов — тот же, что у lite (lite/js/titles.js с подсказками lite/data/titles.js):
 * «м/ф Рататуй, игра Мафия 2» → мультфильм «Рататуй», игра «Мафия 2». Нужен для частей стрима.
 * Файлы обычные (кладут window.TITLE_RULES и window.TitleParser), подключаем ради побочного эффекта.
 */
import "../../../lite/data/titles.js";
import "../../../lite/js/titles.js";

const TitleParser = window.TitleParser;
export default TitleParser;
