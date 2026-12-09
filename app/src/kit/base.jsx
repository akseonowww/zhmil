/*
 * UI-кит: базовые элементы — кнопки, поля, заголовки, плашки, меню.
 * Все страницы собираются из них, поэтому вид везде одинаковый. Витрина — /app/kit.
 */
import { Children, forwardRef, useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import Typography from "@mui/material/Typography";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemText from "@mui/material/ListItemText";
import { alpha } from "@mui/material/styles";
import { color, font, radius } from "./tokens.js";
import { RiSearchLine, RiArrowDownSLine } from "../lib/icons.js";
import { LinkIcon } from "./media.jsx";
import { gsap, reducedMotion } from "../lib/gsap.js";

/*
 * Кнопка. tone:
 *   accent — главное действие («Смотреть»): цвет стримера, капслок
 *   red    — красная («Добавить» в аукционе)
 *   soft   — серая плашка, как ссылки и кнопки аукциона в lite
 *   ghost  — без фона, как вкладки в шапке
 *   danger — серая с красным текстом («Очистить»)
 * size: sm (36) · md (44) · lg (52)
 */
const HEIGHT = { sm: 36, md: 44, lg: 52 };

export const Btn = forwardRef(function Btn({ tone = "soft", size = "md", active = false, sx, children, ...props }, ref) {
   const tones = {
      accent: {
         bgcolor: "primary.main",
         color: "#fff",
         fontWeight: 600,
         textTransform: "uppercase",
         letterSpacing: "0.02em",
         "&:hover": { bgcolor: "primary.dark" },
      },
      red: {
         bgcolor: color.red,
         color: "#fff",
         fontWeight: 600,
         textTransform: "uppercase",
         "&:hover": { bgcolor: "#d40000" },
      },
      soft: {
         bgcolor: active ? color.surfaceHover : color.surface,
         color: color.textSoft,
         border: `2px solid ${active ? color.borderStrong : color.surface}`,
         "&:hover": { bgcolor: color.surfaceHover, borderColor: color.borderStrong },
      },
      ghost: {
         bgcolor: "transparent",
         color: active ? color.text : color.dim,
         fontWeight: active ? 600 : 500,
         "&:hover": { bgcolor: "transparent", color: color.text },
      },
      danger: {
         bgcolor: color.surface,
         color: "#ff6b6b",
         border: `2px solid ${color.surface}`,
         "&:hover": { bgcolor: alpha(color.red, 0.15), borderColor: alpha(color.red, 0.4) },
      },
   };
   return (
      <Button
         ref={ref}
         disableElevation
         {...props}
         sx={{
            minHeight: HEIGHT[size],
            height: HEIGHT[size],
            px: size === "sm" ? 1.5 : size === "lg" ? 3.5 : 2,
            fontSize: size === "sm" ? 14 : size === "lg" ? 18 : 16,
            borderRadius: `${radius.sm}px`,
            transition: "background-color .3s, border-color .3s, color .3s",
            "&.Mui-disabled": { opacity: 0.4, color: "inherit" },
            ...tones[tone],
            ...sx,
         }}
      >
         {children}
      </Button>
   );
});

// Квадратная кнопка с иконкой
export const IconBtn = forwardRef(function IconBtn({ size = "md", tone = "soft", sx, children, ...props }, ref) {
   const side = HEIGHT[size];
   return (
      <IconButton
         ref={ref}
         {...props}
         sx={{
            width: side,
            height: side,
            borderRadius: `${radius.sm}px`,
            color: color.textSoft,
            bgcolor: tone === "ghost" ? "transparent" : color.surface,
            "&:hover": { bgcolor: color.surfaceHover },
            ...sx,
         }}
      >
         {children}
      </IconButton>
   );
});

// Переключатель «Всё · Моё · Другие»
export function Segmented({ value, options, onChange, size = "md", sx }) {
   return (
      <Stack direction="row" role="tablist" sx={{ gap: 0.5, ...sx }}>
         {options.map((option) => {
            const selected = option.value === value;
            return (
               <ButtonBase
                  key={option.value}
                  role="tab"
                  aria-selected={selected}
                  disabled={option.disabled}
                  onClick={() => onChange(option.value)}
                  sx={{
                     px: size === "sm" ? 1.25 : 1.75,
                     height: size === "sm" ? 30 : 36,
                     borderRadius: `${radius.sm}px`,
                     font: "inherit",
                     fontSize: size === "sm" ? 13 : 14,
                     fontWeight: selected ? 700 : 500,
                     color: selected ? color.text : color.muted,
                     bgcolor: selected ? alpha("#fff", 0.1) : "transparent",
                     transition: "background-color .2s, color .2s",
                     "&:hover": { color: color.text },
                     "&.Mui-disabled": { opacity: 0.35 },
                  }}
               >
                  {option.label}
                  {option.count != null && (
                     <Box component="span" sx={{ ml: 0.75, color: color.muted, fontWeight: 500 }}>
                        {option.count}
                     </Box>
                  )}
               </ButtonBase>
            );
         })}
      </Stack>
   );
}

// Подпись раздела: «ДОНАТ», «СТРИМ», «ХАЙЛАЙТЫ»
export function SectionLabel({ children, sx }) {
   return (
      <Typography component="div" sx={{ fontSize: 16, fontWeight: 600, letterSpacing: "1px", textTransform: "uppercase", opacity: 0.5, mt: 4, mb: 0.5, ...sx }}>
         {children}
      </Typography>
   );
}

// Крупный заголовок шрифтом Sexsmith: ЖМИЛЕВСКИЙ.РФ, КАТАЛОГ
export function DisplayTitle({ children, size = 48, component = "h1", sx, ...props }) {
   return (
      <Typography
         component={component}
         {...props}
         sx={{ fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1, fontSize: size, m: 0, ...sx }}
      >
         {children}
      </Typography>
   );
}

// Плашка-контейнер
export function Surface({ children, glass = false, sx, ...props }) {
   return (
      <Box
         {...props}
         sx={{
            borderRadius: `${radius.md}px`,
            bgcolor: glass ? "rgba(0,0,0,0.65)" : color.surface,
            border: glass ? "1px solid rgba(255,255,255,0.12)" : "none",
            backdropFilter: glass ? "blur(10px)" : undefined,
            ...sx,
         }}
      >
         {children}
      </Box>
   );
}

// Поле ввода как в аукционе lite: высокое, серое, крупный текст
export const Field = forwardRef(function Field({ size = "lg", sx, inputProps, ...props }, ref) {
   return (
      <InputBase
         inputRef={ref}
         {...props}
         slotProps={{ input: inputProps }}
         sx={{
            height: HEIGHT[size],
            px: 1.5,
            bgcolor: color.surface,
            border: `2px solid ${color.surface}`,
            borderRadius: `${radius.sm}px`,
            color: color.textSoft,
            fontSize: size === "lg" ? 20 : 16,
            fontWeight: 500,
            transition: "border-color .3s",
            "&.Mui-focused": { borderColor: color.borderStrong },
            ...sx,
         }}
      />
   );
});

// Поиск с лупой
export function SearchField({ value, onChange, placeholder = "Фильм, аниме, гость, дата…", sx, inputProps, ...props }) {
   return (
      <Stack
         direction="row"
         sx={{
            alignItems: "center",
            gap: 1,
            px: 1.5,
            height: 42,
            bgcolor: color.elevated,
            border: `1px solid ${color.border}`,
            borderRadius: `${radius.sm}px`,
            color: color.muted,
            transition: "border-color .15s, box-shadow .15s",
            "&:focus-within": { borderColor: "primary.main", boxShadow: (t) => `0 0 0 3px ${alpha(t.palette.primary.main, 0.25)}` },
            ...sx,
         }}
      >
         <RiSearchLine size={18} />
         <InputBase
            fullWidth
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            slotProps={{ input: { type: "search", enterKeyHint: "search", "aria-label": placeholder, ...inputProps } }}
            sx={{ fontSize: 14, color: color.text }}
            {...props}
         />
      </Stack>
   );
}

/*
 * Выпадающее меню ссылок, как «Стрим ▾» и «Донат ▾» в шапке lite.
 * items: [{ name, url, icon, note }]
 */
export function LinksDropdown({ label, items, tone = "ghost", size = "md" }) {
   const [anchor, setAnchor] = useState(null);
   return (
      <>
         <Btn tone={tone} size={size} active={Boolean(anchor)} onClick={(e) => setAnchor(e.currentTarget)} endIcon={<RiArrowDownSLine size={16} />} aria-haspopup="menu" sx={{ px: 1 }}>
            {label}
         </Btn>
         <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
            {items.map((link) => (
               <MenuItem
                  key={link.url + link.name}
                  component="a"
                  href={link.url}
                  target="_blank"
                  rel="noopener"
                  onClick={() => setAnchor(null)}
                  sx={{ minWidth: 220, opacity: link.note ? 0.55 : 1 }}
               >
                  <LinkIcon icon={link.icon} size={20} />
                  <ListItemText primary={link.name} secondary={link.note} slotProps={{ primary: { sx: { fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }} />
               </MenuItem>
            ))}
         </Menu>
      </>
   );
}

// Загрузка: бегущая полоска, как на заставке сайта. Появляется с задержкой — быстрые загрузки не мигают
export function Loader({ label = "Загружаю…", sx }) {
   return (
      <Stack
         role="status"
         sx={{
            alignItems: "center",
            justifyContent: "center",
            gap: 1.5,
            minHeight: "40vh",
            color: color.muted,
            animation: "loader-in .4s ease .25s both",
            "@keyframes loader-in": { from: { opacity: 0 } },
            ...sx,
         }}
      >
         <Box sx={{ width: 120, height: 2, borderRadius: 2, overflow: "hidden", bgcolor: alpha("#fff", 0.12) }}>
            <Box
               sx={{
                  width: "40%",
                  height: 1,
                  bgcolor: "primary.main",
                  animation: "loader-bar 1.1s ease-in-out infinite",
                  "@keyframes loader-bar": { from: { transform: "translateX(-100%)" }, to: { transform: "translateX(250%)" } },
               }}
            />
         </Box>
         <Typography sx={{ fontSize: 13 }}>{label}</Typography>
      </Stack>
   );
}

export function EmptyState({ title, children, sx }) {
   return (
      <Box sx={{ textAlign: "center", py: 8, px: 3, color: color.muted, ...sx }}>
         <Typography sx={{ color: color.text, mb: 1, fontWeight: 700, fontSize: 20 }}>{title}</Typography>
         {children}
      </Box>
   );
}

// Колонка по центру, как главная lite
export function Column({ children, width = 680, sx, ...props }) {
   return (
      <Box {...props} sx={{ width: 1, maxWidth: width, mx: "auto", px: "var(--page-pad)", ...sx }}>
         {children}
      </Box>
   );
}

// ---------------- блок «под рядом» ----------------

/*
 * Сетка карточек, в которую под строкой с выбранной карточкой вставляется блок (фильм, запись).
 * Не под всей сеткой — именно под той строкой, где нажали. Число колонок берётся из живой сетки,
 * поэтому блок встаёт правильно и после поворота телефона.
 *   <InlineGrid active={индекс выбранной} panel={<TitlePanel …/>} sx={{ gridTemplateColumns: … }}>{карточки}</InlineGrid>
 */
export function InlineGrid({ children, active = -1, panel, sx, ...props }) {
   const ref = useRef(null);
   const [columns, setColumns] = useState(1);

   useLayoutEffect(() => {
      const el = ref.current;
      if (!el) return;
      const measure = () => setColumns(getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length || 1);
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
   }, []);

   const items = Children.toArray(children);
   const after = panel && active >= 0 && active < items.length ? Math.min(items.length - 1, Math.floor(active / columns) * columns + columns - 1) : -1;

   return (
      <Box ref={ref} sx={{ display: "grid", ...sx }} {...props}>
         {items.flatMap((child, i) =>
            i === after
               ? [
                    child,
                    <Box key="inline-panel" sx={{ gridColumn: "1 / -1", minWidth: 0 }}>
                       {panel}
                    </Box>,
                 ]
               : [child]
         )}
      </Box>
   );
}

/*
 * Обёртка блока «под рядом»: плавно раскрывается по высоте и одновременно плавно подкручивает
 * страницу так, чтобы блок встал по центру экрана (под шапкой). Без рывков: и высота, и прокрутка — одна анимация.
 * openKey — что открыто (смена ключа = новое раскрытие и прокрутка).
 */
export function InlinePanel({ children, label, openKey, sx, ...props }) {
   const ref = useRef(null);

   useLayoutEffect(() => {
      const el = ref.current;
      if (!el) return;
      // В листе снизу (телефон) страницу не крутим — лист сам по себе
      if (el.closest("[data-sheet]")) return;
      const reduce = reducedMotion();
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-h")) || 0;
      const rect = el.getBoundingClientRect();
      const height = rect.height;
      const viewport = window.innerHeight - header;
      // Куда прокрутить: центр блока — в центр видимой части (а если блок выше экрана — его верх под шапку)
      const top = window.scrollY + rect.top;
      const target = Math.max(0, height >= viewport - 24 ? top - header - 12 : top + height / 2 - header - viewport / 2);
      if (reduce) {
         window.scrollTo({ top: target, behavior: "instant" });
         return;
      }
      const tl = gsap.timeline();
      tl.fromTo(el, { height: 0, minHeight: 0, autoAlpha: 0, overflow: "hidden" }, { height, autoAlpha: 1, duration: 0.65, ease: "power3.inOut", clearProps: "height,minHeight,opacity,visibility,overflow" }, 0);
      const scroll = { y: window.scrollY };
      tl.to(scroll, { y: target, duration: 0.75, ease: "power3.inOut", onUpdate: () => window.scrollTo({ top: scroll.y, behavior: "instant" }) }, 0);
      // Покрутил колесо сам — не мешаем
      const stop = () => tl.getChildren().forEach((t) => t.targets()[0] === scroll && t.kill());
      window.addEventListener("wheel", stop, { once: true, passive: true });
      window.addEventListener("touchstart", stop, { once: true, passive: true });
      return () => {
         window.removeEventListener("wheel", stop);
         window.removeEventListener("touchstart", stop);
         // Эффект перезапустился (в разработке React запускает его дважды) — вернуть блоку высоту,
         // иначе второй замер увидит 0 и блок «выпрыгнет» без анимации
         tl.kill();
         gsap.set(el, { clearProps: "height,minHeight,opacity,visibility,overflow" });
      };
   }, [openKey]);

   return (
      <Box ref={ref} role="region" aria-label={label} data-inline-panel sx={{ position: "relative", ...sx }} {...props}>
         {children}
      </Box>
   );
}
