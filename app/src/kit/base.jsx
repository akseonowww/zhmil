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
import { color, font, radius, cx } from "./tokens.js";
import { RiSearchLine, RiArrowDownSLine, RiCheckLine, RiStarFill, RiStarLine } from "../lib/icons.js";
import { LinkIcon } from "./media.jsx";
import { gsap, reducedMotion } from "../lib/gsap.js";

/*
 * Кнопка (Material 3, Android 16: круглая, при нажатии углы сжимаются). tone:
 *   accent — главное действие («Смотреть»): primary из цвета стримера
 *   tonal  — второе по важности (secondary container)
 *   red    — красная («Добавить» в аукционе)
 *   soft   — серая плашка, как ссылки и кнопки аукциона в lite
 *   ghost  — без фона, как вкладки в шапке
 *   danger — серая с красным текстом («Очистить»)
 * size: sm (36) · md (44) · lg (52)
 */
const HEIGHT = { sm: 36, md: 44, lg: 52 };

export const Btn = forwardRef(function Btn({ tone = "soft", size = "md", active = false, sx, children, className, ...props }, ref) {
   const tones = {
      accent: {
         bgcolor: "primary.main",
         color: "primary.contrastText",
         fontWeight: 700,
         "&:hover": { bgcolor: "primary.light" },
      },
      tonal: {
         bgcolor: "var(--md-sys-color-secondary-container)",
         color: "var(--md-sys-color-on-secondary-container)",
         fontWeight: 600,
         "&:hover": { bgcolor: "var(--md-sys-color-secondary-container)", filter: "brightness(1.12)" },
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
         className={cx("z-btn", `z-btn--${tone}`, `z-btn--${size}`, active && "z-btn--active", className)}
         sx={{
            minHeight: HEIGHT[size],
            height: HEIGHT[size],
            px: size === "sm" ? 1.5 : size === "lg" ? 3.5 : 2,
            fontSize: size === "sm" ? 14 : size === "lg" ? 18 : 16,
            borderRadius: radius.btn,
            transition: "border-radius 350ms var(--md-sys-motion-spring-fast), background-color .3s, border-color .3s, color .3s",
            "&:active": { borderRadius: "var(--r-press)" },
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
export const IconBtn = forwardRef(function IconBtn({ size = "md", tone = "soft", sx, children, className, ...props }, ref) {
   const side = HEIGHT[size];
   return (
      <IconButton
         ref={ref}
         {...props}
         className={cx("z-icon-btn", `z-icon-btn--${tone}`, `z-icon-btn--${size}`, className)}
         sx={{
            width: side,
            height: side,
            borderRadius: radius.btn,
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

// Сегментированные кнопки Material 3: «Таблица · Карточки», «Всё · Моё · Другие». Выбранная — тональная, с галочкой
export function Segmented({ value, options, onChange, size = "md", sx }) {
   const height = size === "sm" ? 32 : 40;
   return (
      <Stack
         direction="row"
         role="radiogroup"
         className={cx("z-segmented", `z-segmented--${size}`)}
         sx={{ display: "inline-flex", height, border: "1px solid var(--md-sys-color-outline)", borderRadius: radius.btn, overflow: "hidden", flex: "none", maxWidth: 1, ...sx }}
      >
         {options.map((option, i) => {
            const selected = option.value === value;
            return (
               <ButtonBase
                  key={option.value}
                  role="radio"
                  aria-checked={selected}
                  disabled={option.disabled}
                  className={cx("z-segmented__option", selected && "z-segmented__option--selected")}
                  onClick={() => onChange(option.value)}
                  sx={{
                     flex: "1 1 auto",
                     gap: 0.75,
                     px: size === "sm" ? 1.5 : 2,
                     minWidth: 48,
                     borderLeft: i ? "1px solid var(--md-sys-color-outline)" : 0,
                     font: "inherit",
                     fontSize: size === "sm" ? 13 : 14,
                     fontWeight: 600,
                     whiteSpace: "nowrap",
                     color: selected ? "var(--md-sys-color-on-secondary-container)" : color.text,
                     bgcolor: selected ? "var(--md-sys-color-secondary-container)" : "transparent",
                     transition: "background-color .2s, color .2s",
                     "&:hover": { bgcolor: selected ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.06) },
                     "&.Mui-disabled": { opacity: 0.38 },
                  }}
               >
                  {selected && <RiCheckLine size={size === "sm" ? 16 : 18} />}
                  {option.label}
                  {option.count != null && (
                     <Box component="span" className="z-segmented__count" sx={{ color: selected ? "inherit" : color.muted, fontWeight: 500, opacity: selected ? 0.7 : 1 }}>
                        {option.count}
                     </Box>
                  )}
               </ButtonBase>
            );
         })}
      </Stack>
   );
}

// Переключатель Material 3: дорожка 52×32, кружок растёт, когда включён (и ещё больше, пока держишь)
export const Switch = forwardRef(function Switch({ checked, onChange, disabled, sx, className, ...props }, ref) {
   return (
      <ButtonBase
         ref={ref}
         role="switch"
         aria-checked={Boolean(checked)}
         disabled={disabled}
         disableRipple
         onClick={(e) => onChange && onChange(!checked, e)}
         {...props}
         className={cx("z-switch", checked && "z-switch--on", className)}
         sx={{
            position: "relative",
            width: 52,
            height: 32,
            flex: "none",
            borderRadius: "var(--r-switch)",
            border: "2px solid",
            borderColor: checked ? "var(--md-sys-color-primary)" : "var(--md-sys-color-outline)",
            bgcolor: checked ? "var(--md-sys-color-primary)" : "var(--md-sys-color-surface-container-highest)",
            transition: "background-color .2s, border-color .2s",
            "&.Mui-disabled": { opacity: 0.38 },
            "&.Mui-focusVisible": { outline: "3px solid var(--md-sys-color-secondary)", outlineOffset: 2 },
            "& > span": {
               position: "absolute",
               top: "50%",
               display: "grid",
               placeItems: "center",
               borderRadius: "calc(var(--r-switch) - 2px)",
               color: "var(--md-sys-color-on-primary-container)",
               transition: "left 350ms var(--md-sys-motion-spring-fast), width 350ms var(--md-sys-motion-spring-fast), height 350ms var(--md-sys-motion-spring-fast), background-color .2s",
               ...(checked ? { left: 22, width: 24, height: 24, mt: "-12px", bgcolor: "var(--md-sys-color-on-primary)" } : { left: 6, width: 16, height: 16, mt: "-8px", bgcolor: "var(--md-sys-color-outline)" }),
            },
            "&:active > span": checked ? { left: 20, width: 28, height: 28, mt: "-14px" } : { left: 0, width: 28, height: 28, mt: "-14px" },
            ...sx,
         }}
      >
         <span>{checked && <RiCheckLine size={16} />}</span>
      </ButtonBase>
   );
});

/*
 * Оценка звёздами: только целые, 1…max (по умолчанию 10). Навёл — подсвечиваются звёзды до курсора,
 * нажал — оценка; нажал на ту же звезду ещё раз — оценка снимается. Стрелки ← → на клавиатуре тоже работают.
 */
// fill — звёзды делят всю ширину поровну (не обрезаются и не переносятся), size — их наибольший размер
export function StarRating({ value, onChange, max = 10, size = 26, fill = false, sx }) {
   const [hover, setHover] = useState(null);
   const current = Math.round(Number(value)) || 0;
   const shown = hover ?? current;
   const set = (n) => onChange(n === current ? "" : String(n));
   return (
      <Stack
         direction="row"
         role="radiogroup"
         aria-label="Оценка"
         className="z-stars"
         onMouseLeave={() => setHover(null)}
         onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange(String(Math.min(max, current + 1)));
            if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange(current > 1 ? String(current - 1) : "");
         }}
         sx={{ alignItems: "center", gap: 0.25, ...(fill && { display: "grid", gridTemplateColumns: `repeat(${max}, minmax(0, 1fr)) auto`, width: 1, gap: { xs: 0.25, sm: 0.5 } }), ...sx }}
      >
         {Array.from({ length: max }, (_, i) => {
            const n = i + 1;
            const on = n <= shown;
            return (
               <ButtonBase
                  key={n}
                  role="radio"
                  aria-checked={n === current}
                  aria-label={`${n} из ${max}`}
                  onMouseEnter={() => setHover(n)}
                  onClick={() => set(n)}
                  sx={{
                     ...(fill ? { width: 1, maxWidth: size + 12, aspectRatio: "1", justifySelf: "center", "& svg": { width: "86%", height: "86%" } } : { width: size + 4, height: size + 4 }),
                     borderRadius: "var(--r-xs)",
                     color: on ? "#ffc24d" : alpha("#fff", 0.25),
                     transition: "color .12s, transform .12s",
                     "&:hover": { transform: "scale(1.15)" },
                  }}
               >
                  {on ? <RiStarFill size={size} /> : <RiStarLine size={size} />}
               </ButtonBase>
            );
         })}
         <Box component="span" sx={{ ml: 1, minWidth: 44, fontSize: 16, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: shown ? "#fff" : color.muted }}>
            {shown ? `${shown}/${max}` : "—"}
         </Box>
      </Stack>
   );
}

// Подпись раздела: «ДОНАТ», «СТРИМ», «ХАЙЛАЙТЫ»
export function SectionLabel({ children, sx }) {
   return (
      <Typography component="div" className="z-section-label" sx={{ fontSize: 16, fontWeight: 600, letterSpacing: "1px", textTransform: "uppercase", opacity: 0.5, mt: 4, mb: 0.5, ...sx }}>
         {children}
      </Typography>
   );
}

// Крупный заголовок шрифтом Sexsmith: ЖМИЛЕВСКИЙ.РФ, КАТАЛОГ
export function DisplayTitle({ children, size = 48, component = "h1", sx, className, ...props }) {
   return (
      <Typography
         component={component}
         {...props}
         className={cx("z-display-title", className)}
         sx={{ fontFamily: font.display, fontWeight: 400, textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1, fontSize: size, m: 0, ...sx }}
      >
         {children}
      </Typography>
   );
}

// Плашка-контейнер
export function Surface({ children, glass = false, sx, className, ...props }) {
   return (
      <Box
         {...props}
         className={cx("z-surface", glass && "z-surface--glass", className)}
         sx={{
            borderRadius: `${radius.md}`,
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
export const Field = forwardRef(function Field({ size = "lg", sx, inputProps, className, ...props }, ref) {
   return (
      <InputBase
         inputRef={ref}
         {...props}
         className={cx("z-field", `z-field--${size}`, className)}
         slotProps={{ input: inputProps }}
         sx={{
            height: HEIGHT[size],
            px: 1.5,
            bgcolor: color.surface,
            border: `2px solid ${color.surface}`,
            borderRadius: `${radius.sm}`,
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
         className="z-search-field"
         sx={{
            alignItems: "center",
            gap: 1,
            px: 1.5,
            height: 42,
            bgcolor: color.elevated,
            border: `1px solid ${color.border}`,
            borderRadius: `${radius.sm}`,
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

// Полоска загрузки как в Windows XP (и на заставке сайта): серая рамка, три синих кубика едут рывками
export function XpBar({ sx }) {
   return (
      <Box aria-hidden className="z-xp-bar" sx={{ position: "relative", width: 150, height: 16, boxSizing: "border-box", overflow: "hidden", border: "2px solid #b2b4bc", borderRadius: "2px", bgcolor: "#000", ...sx }}>
         <Box
            component="span"
            sx={{
               position: "absolute",
               top: 2,
               left: 0,
               display: "flex",
               gap: "2px",
               animation: "xp-run 2.4s steps(30, end) infinite",
               "@keyframes xp-run": { from: { transform: "translateX(-32px)" }, to: { transform: "translateX(150px)" } },
               "& i": { width: 8, height: 8, borderRadius: "2px", background: "linear-gradient(180deg, #d6e2ff 0%, #7a9bff 22%, #2f56e0 55%, #1b3bbf 80%, #4f76f5 100%)", boxShadow: "0 0 3px #4f76f599" },
            }}
         >
            <i />
            <i />
            <i />
         </Box>
      </Box>
   );
}

// Загрузка: полоска как в Windows XP и что грузится. Появляется с задержкой — быстрые загрузки не мигают
export function Loader({ label = "Загружаю…", sx }) {
   return (
      <Stack
         role="status"
         className="z-loader"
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
         <XpBar />
         <Typography sx={{ fontFamily: font.mono, fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</Typography>
      </Stack>
   );
}

export function EmptyState({ title, children, sx }) {
   return (
      <Box className="z-empty" sx={{ textAlign: "center", py: 8, px: 3, color: color.muted, ...sx }}>
         <Typography sx={{ color: color.text, mb: 1, fontWeight: 700, fontSize: 20 }}>{title}</Typography>
         {children}
      </Box>
   );
}

// Колонка по центру, как главная lite
export function Column({ children, width = 680, sx, className, ...props }) {
   return (
      <Box {...props} className={cx("z-column", className)} sx={{ width: 1, maxWidth: width, mx: "auto", px: "var(--page-pad)", ...sx }}>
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
export function InlineGrid({ children, active = -1, panel, sx, className, ...props }) {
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
      <Box ref={ref} className={cx("z-inline-grid", className)} sx={{ display: "grid", ...sx }} {...props}>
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
export function InlinePanel({ children, label, openKey, sx, className, ...props }) {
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
      // Мягко: дольше и с плавным разгоном/торможением (мягкая прокрутка колесом на это время уступает)
      window.dispatchEvent(new Event("zhmil:scroll-take"));
      const tl = gsap.timeline();
      tl.fromTo(el, { height: 0, minHeight: 0, autoAlpha: 0, overflow: "hidden" }, { height, autoAlpha: 1, duration: 0.95, ease: "power2.inOut", clearProps: "height,minHeight,opacity,visibility,overflow" }, 0);
      const scroll = { y: window.scrollY };
      tl.to(scroll, { y: target, duration: 1.05, ease: "power2.inOut", onUpdate: () => window.scrollTo({ top: scroll.y, behavior: "instant" }) }, 0);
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
      <Box ref={ref} role="region" aria-label={label} data-inline-panel className={cx("z-inline-panel", className)} sx={{ position: "relative", ...sx }} {...props}>
         {children}
      </Box>
   );
}
