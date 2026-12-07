/*
 * Токены UI-кита — всё, из чего собран внешний вид. Взяты из lite/styles.css,
 * чтобы app выглядел как лёгкая версия. Меняешь цвет здесь — он меняется везде.
 */
import { shared } from "../lib/shared.js";

export const color = {
   bg: "#000000", // фон страницы
   surface: "#212223", // плашки, ссылки, кнопки (rgb(33, 34, 35) в lite)
   surfaceHover: "#2b2b2b",
   cover: "#2b2b2b", // подложка постера без картинки
   elevated: "#1b1b22", // выпадающие меню, поиск
   border: "rgba(255,255,255,0.08)",
   borderStrong: "#c1c1c130",
   text: "#ffffff",
   textSoft: "#eeeeee",
   muted: "#808080",
   dim: "rgba(255,255,255,0.44)", // неактивные вкладки (#ffffff70)
   red: "#fe0000", // «Добавить», «Новинка», кино
   blue: "#064fda",
   kp: "#ff922b", // бейдж «КП-7»
   accent: "#8653ff", // «Смотреть», бейдж «Ж-7»
   gold: "#ffd700", // первое место в аукционе
   live: "#ff3b30",
};

// Плашка снизу постера и подсветка слов в названиях: КИНО, АНИМЕ…
export const typeColor = {
   film: "#fe0000",
   series: "#ff7a00",
   anime: "#064fda",
   cartoon: "#00a651",
   animated: "#0f9d8a",
   game: "#8653ff",
   video: "#d6336c",
};

export const typeLabel = {
   film: "Кино",
   series: "Сериал",
   anime: "Аниме",
   cartoon: "Мульт",
   animated: "Мультсериал",
   game: "Игра",
   video: "Видео",
};

export const font = {
   body: '"Golos Text", Arial, sans-serif',
   display: '"Sexsmith", "Golos Text", sans-serif', // заголовки: ЖМИЛЕВСКИЙ.РФ, КАТАЛОГ, названия на постерах
   mono: '"Better VCR", ui-monospace, monospace', // таймер аукциона, длительность записей
};

export const radius = { xs: 4, sm: 6, md: 8, lg: 12, xl: 16, pill: 999 };

// Шрифты лежат в общей папке fonts/ в корне репозитория
export const fontFaces = `
@font-face { font-family: "Sexsmith"; src: url("${shared("fonts/Sexsmith.otf")}") format("opentype"); font-display: swap; }
@font-face { font-family: "Better VCR"; src: url("${shared("fonts/Better-VCR.ttf")}") format("truetype"); font-display: swap; }
`;
