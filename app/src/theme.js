/*
 * Тема MUI на токенах кита (src/kit/tokens.js) — внешний вид как у lite:
 * чёрный фон, серые плашки rgb(33,34,35), заголовки шрифтом Sexsmith, таймер — Better VCR.
 * Акцент (кнопка «Смотреть», бейдж «Ж») берётся у стримера из streamers.config.mjs.
 */
import { createTheme, alpha } from "@mui/material/styles";
import { color, font, radius, fontFaces } from "./kit/tokens.js";

export function createAppTheme(streamerColor) {
   // Пока список стримеров не загрузился, цвета ещё нет (null) — берём фирменный фиолетовый
   const accent = streamerColor || color.accent;
   return createTheme({
      palette: {
         mode: "dark",
         primary: { main: accent, contrastText: "#fff" },
         secondary: { main: color.kp },
         error: { main: color.red },
         background: { default: color.bg, paper: color.elevated },
         text: { primary: color.text, secondary: color.muted, disabled: "rgba(255,255,255,0.3)" },
         divider: color.border,
      },
      shape: { borderRadius: radius.sm },
      typography: {
         fontFamily: font.body,
         h1: { fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1 },
         h2: { fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1 },
         h3: { fontWeight: 600, letterSpacing: "-0.01em" },
         h4: { fontWeight: 600 },
         h5: { fontWeight: 600 },
         h6: { fontWeight: 600 },
         button: { fontWeight: 500, textTransform: "none", letterSpacing: 0 },
         overline: { fontWeight: 600, letterSpacing: "1px", lineHeight: 1.4 },
      },
      components: {
         MuiCssBaseline: {
            styleOverrides: `${fontFaces}
               html { -webkit-text-size-adjust: 100%; }
               body { background: ${color.bg}; overscroll-behavior-y: none; }
               ::selection { background: ${alpha(accent, 0.45)}; }
            `,
         },
         MuiButtonBase: { defaultProps: { disableRipple: false } },
         MuiButton: {
            defaultProps: { disableElevation: true },
            styleOverrides: {
               root: { borderRadius: radius.sm, minHeight: 40, fontSize: 16 },
               sizeLarge: { minHeight: 52, paddingInline: 28, fontSize: 18 },
            },
         },
         MuiIconButton: { styleOverrides: { root: { borderRadius: radius.sm } } },
         MuiChip: { styleOverrides: { root: { fontWeight: 600, borderRadius: radius.sm } } },
         MuiTooltip: {
            defaultProps: { arrow: true, enterDelay: 300 },
            styleOverrides: { tooltip: { fontSize: 13, backgroundColor: color.elevated, border: `1px solid ${color.border}` } },
         },
         MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
         // Меню «Стрим ▾», «Донат ▾» и подсказки не выключают прокрутку страницы — иначе пропадает скроллбар и всё дёргается
         MuiPopover: { defaultProps: { disableScrollLock: true } },
         MuiMenu: {
            defaultProps: { disableScrollLock: true },
            styleOverrides: {
               paper: { marginTop: 6, backgroundColor: color.elevated, border: `1px solid ${color.border}`, borderRadius: radius.lg, boxShadow: "0 12px 32px rgba(0,0,0,0.35)" },
               list: { padding: 6 },
            },
         },
         MuiMenuItem: { styleOverrides: { root: { borderRadius: radius.md, fontSize: 14, gap: 10, minHeight: 40 } } },
         MuiDialog: { styleOverrides: { paper: { backgroundColor: color.bg } } },
         MuiSnackbarContent: { styleOverrides: { root: { backgroundColor: color.surface, color: color.text } } },
      },
   });
}
