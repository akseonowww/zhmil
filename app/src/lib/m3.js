/*
 * Material 3 Expressive (как в Android 16) — цвета, формы и движение сайта.
 *
 * Цвета считает официальная библиотека Google @material/material-color-utilities — та же, что раскрашивает
 * Android под обои (Material You): из одного «исходного» цвета (цвет стримера или выбранный в настройках)
 * получаются все роли M3 — primary, secondary, tertiary, контейнеры, поверхности, обводки.
 * Спецификация 2025 года (M3 Expressive), тёмная тема.
 *
 * Всё раскладывается в CSS-переменные на :root — их читают тема MUI (theme.js), токены кита (kit/tokens.js)
 * и обычные стили:
 *   --md-sys-color-primary, --md-sys-color-on-primary, --md-sys-color-surface-container-high, …
 *   --md-sys-shape-corner-small … --md-sys-shape-corner-full и короткие --r-xs, --r-sm, --r-md, --r-lg, --r-xl, --r-btn
 *   --md-sys-motion-spring-fast / -default / -slow, --md-sys-motion-effects
 *
 * Настройки (страница /app/settings, lib/store.js → zhmil.prefs):
 *   seed      — "" (цвет стримера) или "#rrggbb"
 *   palette   — tonal | vibrant | expressive | content | neutral | mono (чёрно-белая: ни одного цвета, см. lib/mono.js)
 *   contrast  — 0 | 0.5 | 1
 *   surface   — zinc (графит: фон #09090B, карточки #121215 — по умолчанию) | black (чёрный, как в кино) |
 *               material (тёмно-серый, как в Android)
 *   shape     — flat (ровные, по умолчанию: углы 3–10 px) | android (скруглённые, как в Android 16)
 */
import { argbFromHex, hexFromArgb, Hct, SchemeTonalSpot, SchemeVibrant, SchemeExpressive, SchemeContent, SchemeNeutral, SchemeMonochrome } from "@material/material-color-utilities";

// Палитры — как «Стиль обоев» в настройках Android
export const PALETTES = [
   { id: "tonal", label: "Спокойная", note: "как в Android по умолчанию", Scheme: SchemeTonalSpot },
   { id: "vibrant", label: "Яркая", note: "насыщенные цвета", Scheme: SchemeVibrant },
   { id: "expressive", label: "Выразительная", note: "смелые сочетания", Scheme: SchemeExpressive },
   { id: "content", label: "Точный цвет", note: "цвет как есть", Scheme: SchemeContent },
   { id: "neutral", label: "Нейтральная", note: "почти без цвета", Scheme: SchemeNeutral },
   { id: "mono", label: "Чёрно-белая", note: "только чёрный, белый и серый", Scheme: SchemeMonochrome },
];

// Готовые цвета — как образцы под обоями в Android 16
export const SEEDS = [
   { id: "violet", label: "Фиолетовый", hex: "#6750a4" },
   { id: "blue", label: "Синий", hex: "#0061a4" },
   { id: "teal", label: "Бирюзовый", hex: "#006a6a" },
   { id: "green", label: "Зелёный", hex: "#386a20" },
   { id: "yellow", label: "Жёлтый", hex: "#7c5800" },
   { id: "orange", label: "Оранжевый", hex: "#9c4400" },
   { id: "red", label: "Красный", hex: "#b3261e" },
   { id: "pink", label: "Розовый", hex: "#984061" },
];

// По умолчанию сайт чёрно-белый (белый — главный цвет). Палитра, выбранная раньше (до ЧБ), не считается —
// только та, что выбрана в настройках после (paletteSet)
export const DEFAULT_PREFS = { seed: "", palette: "mono", contrast: 0, surface: "zinc", shape: "flat" };

/*
 * Углы. По умолчанию — «Ровные»: интерфейс ровный, скругления лёгкие (3–10 px), кнопки — прямоугольные.
 * «Android 16» — скругления M3 Expressive (кнопки круглые, окна 28 px) — включается в настройках.
 * Короткие имена для стилей: r-xs — метки и чипы, r-sm — плашки и постеры, r-md — карточки и меню,
 * r-lg — большие карточки, r-xl — окна, r-btn — кнопки, r-press — кнопка нажата, r-switch — переключатель.
 */
export const SHAPES = {
   // Один строгий стиль: все углы 2px — карточки, кнопки, окна, поля, метки (выбора «Углы» в настройках больше нет)
   sharp: { label: "2px", xs: 2, sm: 2, md: 2, lg: 2, xl: 2, btn: 2, press: 2, switch: 2 },
};
// Старые значения («Ровные», «Android 16») — тоже 2px
export const shapeOf = () => "sharp";

// Пружины M3 Expressive (приближение кривыми Безье) и эффекты без отскока
export const MOTION = {
   fast: "cubic-bezier(0.42, 1.67, 0.21, 0.9)", // 350 мс — кнопки, переключатели
   spatial: "cubic-bezier(0.38, 1.21, 0.22, 1)", // 500 мс — блоки, карточки
   slow: "cubic-bezier(0.39, 1.29, 0.35, 0.98)", // 650 мс — большие переходы
   effects: "cubic-bezier(0.34, 0.8, 0.34, 1)", // 200 мс — цвет и прозрачность
};

const ROLES = [
   "primary",
   "onPrimary",
   "primaryContainer",
   "onPrimaryContainer",
   "inversePrimary",
   "secondary",
   "onSecondary",
   "secondaryContainer",
   "onSecondaryContainer",
   "tertiary",
   "onTertiary",
   "tertiaryContainer",
   "onTertiaryContainer",
   "error",
   "onError",
   "errorContainer",
   "onErrorContainer",
   "background",
   "onBackground",
   "surface",
   "surfaceDim",
   "surfaceBright",
   "surfaceContainerLowest",
   "surfaceContainerLow",
   "surfaceContainer",
   "surfaceContainerHigh",
   "surfaceContainerHighest",
   "onSurface",
   "surfaceVariant",
   "onSurfaceVariant",
   "inverseSurface",
   "inverseOnSurface",
   "outline",
   "outlineVariant",
   "shadow",
   "scrim",
];

// Запасные тона, если в версии библиотеки нет какой-то роли: [палитра, тон в тёмной теме]
const FALLBACK = {
   primary: ["primaryPalette", 80],
   onPrimary: ["primaryPalette", 20],
   primaryContainer: ["primaryPalette", 30],
   onPrimaryContainer: ["primaryPalette", 90],
   inversePrimary: ["primaryPalette", 40],
   secondary: ["secondaryPalette", 80],
   onSecondary: ["secondaryPalette", 20],
   secondaryContainer: ["secondaryPalette", 30],
   onSecondaryContainer: ["secondaryPalette", 90],
   tertiary: ["tertiaryPalette", 80],
   onTertiary: ["tertiaryPalette", 20],
   tertiaryContainer: ["tertiaryPalette", 30],
   onTertiaryContainer: ["tertiaryPalette", 90],
   error: ["errorPalette", 80],
   onError: ["errorPalette", 20],
   errorContainer: ["errorPalette", 30],
   onErrorContainer: ["errorPalette", 90],
   background: ["neutralPalette", 6],
   onBackground: ["neutralPalette", 90],
   surface: ["neutralPalette", 6],
   surfaceDim: ["neutralPalette", 6],
   surfaceBright: ["neutralPalette", 24],
   surfaceContainerLowest: ["neutralPalette", 4],
   surfaceContainerLow: ["neutralPalette", 10],
   surfaceContainer: ["neutralPalette", 12],
   surfaceContainerHigh: ["neutralPalette", 17],
   surfaceContainerHighest: ["neutralPalette", 22],
   onSurface: ["neutralPalette", 90],
   surfaceVariant: ["neutralVariantPalette", 30],
   onSurfaceVariant: ["neutralVariantPalette", 80],
   inverseSurface: ["neutralPalette", 90],
   inverseOnSurface: ["neutralPalette", 20],
   outline: ["neutralVariantPalette", 60],
   outlineVariant: ["neutralVariantPalette", 30],
};

const kebab = (name) => name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
const HEX = /^#[0-9a-f]{6}$/i;

function rgba(hex, a) {
   const n = parseInt(hex.slice(1), 16);
   return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function makeScheme(Scheme, source, contrast) {
   // Спецификация 2025 (M3 Expressive); если палитра её не умеет — обычная
   try {
      return new Scheme(source, true, contrast, "2025");
   } catch {
      return new Scheme(source, true, contrast);
   }
}

const cache = new Map();

function grayHex(hex) {
   const n = parseInt(hex.slice(1, 7), 16);
   const y = Math.round(0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255));
   const h = y.toString(16).padStart(2, "0");
   return `#${h}${h}${h}`;
}

/*
 * Все цвета M3 для исходного цвета и настроек:
 *   { roles: { primary: "#d0bcff", … }, tone(palette, n), seed, prefs }
 */
export function buildScheme(seedHex, prefs = {}) {
   const p = { ...DEFAULT_PREFS, ...prefs };
   if (!(prefs && prefs.paletteSet)) p.palette = DEFAULT_PREFS.palette;
   const seed = HEX.test(p.seed || "") ? p.seed : HEX.test(seedHex || "") ? seedHex : "#8653ff";
   const palette = PALETTES.find((x) => x.id === p.palette) || PALETTES[0];
   const contrast = [0, 0.5, 1].includes(Number(p.contrast)) ? Number(p.contrast) : 0;
   const key = [seed, palette.id, contrast, p.surface].join("|");
   if (cache.has(key)) return cache.get(key);

   const scheme = makeScheme(palette.Scheme, Hct.fromInt(argbFromHex(seed)), contrast);
   const tone = (name, n) => hexFromArgb(scheme[name].tone(n));
   const roles = {};
   for (const role of ROLES) {
      let value = null;
      try {
         value = scheme[role];
      } catch {
         value = null;
      }
      if (typeof value === "number") roles[role] = hexFromArgb(value);
      else if (FALLBACK[role]) roles[role] = tone(...FALLBACK[role]);
   }
   roles.shadow = roles.shadow || "#000000";
   roles.scrim = roles.scrim || "#000000";
   // Чёрно-белая: у SchemeMonochrome серые все роли, кроме error — серыми делаем всё
   if (palette.id === "mono") for (const [role, hex] of Object.entries(roles)) roles[role] = grayHex(hex);

   // Графит (по умолчанию): почти чёрный фон и слоистые карточки — как в Linear и Vercel
   if (p.surface === "zinc" || !["black", "material"].includes(p.surface)) {
      Object.assign(roles, {
         background: "#09090B",
         surface: "#09090B",
         surfaceDim: "#09090B",
         surfaceContainerLowest: "#09090B",
         surfaceContainerLow: "#0E0E11",
         surfaceContainer: "#121215",
         surfaceContainerHigh: "#18181C",
         surfaceContainerHighest: "#1F1F24",
      });
   }
   // Чёрный фон (как в кино и на AMOLED): фон чёрный, плашки на ступень темнее обычных
   if (p.surface === "black") {
      Object.assign(roles, {
         background: "#000000",
         surface: "#000000",
         surfaceDim: "#000000",
         surfaceContainerLowest: "#000000",
         surfaceContainerLow: tone("neutralPalette", 6),
         surfaceContainer: tone("neutralPalette", 10),
         surfaceContainerHigh: tone("neutralPalette", 14),
         surfaceContainerHighest: tone("neutralPalette", 19),
      });
   }
   const result = { seed, prefs: p, roles, tone };
   cache.set(key, result);
   return result;
}

// Текст для :root — все роли, формы и движение переменными
export function cssVariables(built, shapeId = "flat") {
   const { roles } = built;
   const shape = SHAPES[shapeOf(shapeId)];
   const lines = Object.entries(roles).map(([name, hex]) => `--md-sys-color-${kebab(name)}: ${hex};`);
   lines.push(
      // Удобные смеси для тонких обводок и приглушённого текста
      `--md-border: ${rgba(roles.outlineVariant, 0.55)};`,
      `--md-border-strong: ${rgba(roles.outline, 0.45)};`,
      `--md-dim: ${rgba(roles.onSurfaceVariant, 0.72)};`,
      `--md-sys-shape-corner-extra-small: 4px;`,
      `--md-sys-shape-corner-small: 8px;`,
      `--md-sys-shape-corner-medium: 12px;`,
      `--md-sys-shape-corner-large: 16px;`,
      `--md-sys-shape-corner-extra-large: 28px;`,
      `--md-sys-shape-corner-full: 999px;`,
      `--r-xs: ${shape.xs}px;`,
      `--r-sm: ${shape.sm}px;`,
      `--r-md: ${shape.md}px;`,
      `--r-lg: ${shape.lg}px;`,
      `--r-xl: ${shape.xl}px;`,
      `--r-btn: ${shape.btn}px;`,
      `--r-press: ${shape.press}px;`,
      `--r-switch: ${shape.switch}px;`,
      `--md-sys-motion-spring-fast: ${MOTION.fast};`,
      `--md-sys-motion-spring-default: ${MOTION.spatial};`,
      `--md-sys-motion-spring-slow: ${MOTION.slow};`,
      `--md-sys-motion-effects: ${MOTION.effects};`
   );
   return `:root { color-scheme: dark; ${lines.join(" ")} }`;
}

export { rgba };
