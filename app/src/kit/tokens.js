/*
 * Токены UI-кита — всё, из чего собран внешний вид. Основа — Material 3 Expressive (Android 16):
 * цвета считает lib/m3.js из цвета стримера (или выбранного в настройках) и кладёт в CSS-переменные,
 * здесь — короткие имена для них. Меняешь цвет в настройках — он меняется везде.
 */
import { shared } from "../lib/shared.js";

const v = (name) => `var(--md-sys-color-${name})`;

export const color = {
   bg: v("background"), // фон страницы (чёрный или тёмно-серый — в настройках)
   surface: v("surface-container-high"), // плашки, ссылки, кнопки
   surfaceHover: v("surface-container-highest"),
   cover: v("surface-container-highest"), // подложка постера без картинки
   elevated: v("surface-container"), // выпадающие меню, поиск
   border: "var(--md-border)",
   borderStrong: "var(--md-border-strong)",
   text: v("on-surface"),
   textSoft: v("on-surface"),
   muted: v("on-surface-variant"),
   dim: "var(--md-dim)", // неактивные вкладки
   red: "#fe0000", // «Добавить», «Новинка», кино
   blue: "#064fda",
   kp: "#ff922b", // бейдж «КП-7»
   accent: "#8653ff", // цвет по умолчанию, пока не знаем стримера
   gold: "#ffd700", // первое место в аукционе
   live: "#ff3b30",
};

// Роли Material 3 — для новых компонентов: md.primary, md.onPrimary, md.secondaryContainer, md.surfaceContainerHigh…
export const md = new Proxy({}, { get: (_, name) => v(String(name).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())) });

// Плашка снизу постера и подсветка слов в названиях: КИНО, АНИМЕ…
// Кино — красный, аниме — зелёный, мульты — фиолетовые, игры — серые как Steam (те же цвета — CSS-переменные в styles.css)
export const typeColor = {
   film: "#fe0000",
   series: "#ff7a00",
   anime: "#1fae4b",
   cartoon: "#8653ff",
   animated: "#a77bff",
   game: "#66707a",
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

// Углы (Android 16 — скруглённые, «Острые» — как раньше; выбираются в настройках): xs метки · sm плашки · md карточки · lg большие · xl окна · btn кнопки
export const radius = { xs: "var(--r-xs)", sm: "var(--r-sm)", md: "var(--r-md)", lg: "var(--r-lg)", xl: "var(--r-xl)", btn: "var(--r-btn)", pill: "2px" };

// Движение M3 Expressive: пружины (кнопки, блоки) и спокойные эффекты (цвет, прозрачность)
export const motion = {
   fast: "350ms var(--md-sys-motion-spring-fast)",
   spatial: "500ms var(--md-sys-motion-spring-default)",
   slow: "650ms var(--md-sys-motion-spring-slow)",
   effects: "200ms var(--md-sys-motion-effects)",
};

/*
 * Классы для своих стилей (src/custom.css): у каждого блока сайта есть понятный класс z-<блок>, у частей —
 * z-<блок>__<часть>, у вариантов — z-<блок>--<вариант> (например z-btn z-btn--accent, z-row__title).
 * cx("z-btn", active && "z-btn--active", className) — склеивает, пропуская пустые.
 */
export const cx = (...names) => names.filter(Boolean).join(" ");

// Шрифты лежат в общей папке fonts/ в корне репозитория
export const fontFaces = `
@font-face { font-family: "Sexsmith"; src: url("${shared("fonts/Sexsmith.otf")}") format("opentype"); font-display: swap; }
@font-face { font-family: "Better VCR"; src: url("${shared("fonts/Better-VCR.ttf")}") format("truetype"); font-display: swap; }
`;
