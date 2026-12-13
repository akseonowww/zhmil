/*
 * Тема MUI на Material 3 Expressive (Android 16): роли цветов из lib/m3.js (официальная библиотека Google
 * @material/material-color-utilities), формы и пружины — CSS-переменными. Углы по умолчанию ровные (3–10 px).
 * Исходный цвет — цвет стримера (streamers.config.mjs) или выбранный в настройках (/app/settings).
 * Заголовки — Sexsmith, тексты — Golos Text, таймер — Better VCR.
 */
import { createTheme, alpha } from "@mui/material/styles";
import { color, font, fontFaces } from "./kit/tokens.js";
import { buildScheme, cssVariables, SHAPES, MOTION, shapeOf } from "./lib/m3.js";

// prefs — настройки из zhmil.prefs (seed, palette, contrast, surface, shape)
export function createAppTheme(streamerColor, prefs = {}) {
   // Пока список стримеров не загрузился, цвета ещё нет (null) — берём фирменный фиолетовый
   const built = buildScheme(streamerColor || color.accent, prefs);
   const r = built.roles;
   const shapeId = shapeOf(prefs.shape);
   const shape = SHAPES[shapeId];
   const spring = (props, ms = 350) => props.map((p) => `${p} ${ms}ms ${MOTION.fast}`).join(", ");

   const theme = createTheme({
      palette: {
         mode: "dark",
         // Как в Android: светлый primary и тёмный текст на нём
         primary: { main: r.primary, light: built.tone("primaryPalette", 90), dark: built.tone("primaryPalette", 70), contrastText: r.onPrimary },
         secondary: { main: r.secondary, contrastText: r.onSecondary },
         error: { main: r.error, contrastText: r.onError },
         background: { default: r.background, paper: r.surfaceContainer },
         text: { primary: r.onSurface, secondary: r.onSurfaceVariant, disabled: alpha(r.onSurface, 0.38) },
         divider: alpha(r.outlineVariant, 0.55),
         action: { hover: alpha(r.onSurface, 0.08), selected: alpha(r.onSurface, 0.1), focus: alpha(r.onSurface, 0.1) },
      },
      shape: { borderRadius: shape.xs },
      typography: {
         fontFamily: font.body,
         h1: { fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1 },
         h2: { fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1 },
         h3: { fontWeight: 600, letterSpacing: "-0.01em" },
         h4: { fontWeight: 600 },
         h5: { fontWeight: 600 },
         h6: { fontWeight: 600 },
         button: { fontWeight: 600, textTransform: "none", letterSpacing: 0 },
         overline: { fontWeight: 600, letterSpacing: "1px", lineHeight: 1.4 },
      },
      transitions: { easing: { easeOut: MOTION.effects, easeInOut: MOTION.effects } },
      components: {
         MuiCssBaseline: {
            styleOverrides: `${fontFaces}
               ${cssVariables(built, shapeId)}
               html { -webkit-text-size-adjust: 100%; }
               body { background: ${r.background}; color: ${r.onSurface}; overscroll-behavior-y: none; }
               ::selection { background: ${alpha(r.primary, 0.4)}; }
            `,
         },
         // Без «ряби» Material: нажатие — лёгкое сжатие кнопки (как в Linear, Vercel, Raycast)
         MuiButtonBase: { defaultProps: { disableRipple: true } },
         // Кнопки: высота 40; нажал — кнопка чуть сжимается (scale 0.97), углы — по настройке
         MuiButton: {
            defaultProps: { disableElevation: true },
            styleOverrides: {
               root: {
                  borderRadius: "var(--r-btn)",
                  minHeight: 40,
                  paddingInline: 20,
                  fontSize: 15,
                  transition: spring(["border-radius", "background-color", "color", "box-shadow", "transform"]),
                  "&:active": { borderRadius: "var(--r-press)", transform: "scale(0.97)" },
                  variants: [
                     // Тональная кнопка M3 (secondary container) — второе по важности действие
                     { props: { variant: "tonal" }, style: { backgroundColor: r.secondaryContainer, color: r.onSecondaryContainer, "&:hover": { backgroundColor: r.secondaryContainer, backgroundImage: `linear-gradient(${alpha(r.onSecondaryContainer, 0.08)}, ${alpha(r.onSecondaryContainer, 0.08)})` } } },
                  ],
               },
               contained: { "&:hover": { backgroundImage: `linear-gradient(${alpha(r.onPrimary, 0.08)}, ${alpha(r.onPrimary, 0.08)})` } },
               outlined: { borderColor: "rgba(255, 255, 255, 0.08)", color: r.primary },
               sizeLarge: { minHeight: 56, paddingInline: 28, fontSize: 17 },
            },
         },
         MuiIconButton: {
            styleOverrides: {
               root: { borderRadius: "var(--r-btn)", transition: spring(["border-radius", "background-color", "color", "transform"]), "&:active": { borderRadius: "var(--r-press)", transform: "scale(0.97)" } },
            },
         },
         MuiChip: { styleOverrides: { root: { fontWeight: 600, borderRadius: "var(--r-xs)" } } },
         // Подсказки M3: светлая плашка (inverse surface)
         MuiTooltip: {
            defaultProps: { arrow: false, enterDelay: 300 },
            styleOverrides: { tooltip: { fontSize: 12, fontWeight: 500, padding: "6px 10px", borderRadius: "2px", backgroundColor: r.inverseSurface, color: r.inverseOnSurface } },
         },
         // Вместо теней (elevation) — тонкая полупрозрачная рамка
         MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: "none", boxShadow: "none" } } },
         // Меню «Другое ▾» и подсказки не выключают прокрутку страницы — иначе пропадает скроллбар и всё дёргается
         MuiPopover: { defaultProps: { disableScrollLock: true } },
         MuiMenu: {
            defaultProps: { disableScrollLock: true },
            styleOverrides: {
               paper: { marginTop: 6, backgroundColor: r.surfaceContainer, border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: "var(--r-md)", boxShadow: "none" },
               list: { padding: 6 },
            },
         },
         MuiMenuItem: { styleOverrides: { root: { borderRadius: "var(--r-sm)", fontSize: 14, gap: 10, minHeight: 44 } } },
         MuiListSubheader: { styleOverrides: { root: { backgroundColor: "transparent" } } },
         // Окна M3: большие углы, поверхность surface-container-high
         MuiDialog: {
            styleOverrides: {
               paper: { backgroundColor: r.surfaceContainer, border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: "var(--r-xl)" },
               paperFullScreen: { borderRadius: 0 },
            },
         },
         MuiSnackbarContent: { styleOverrides: { root: { backgroundColor: r.inverseSurface, color: r.inverseOnSurface, borderRadius: "2px" } } },
      },
   });
   theme.m3 = built.roles; // роли M3 для своих компонентов: theme.m3.primaryContainer
   return theme;
}
