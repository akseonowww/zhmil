/*
 * UI-кит: базовые элементы — кнопки, поля, заголовки, плашки, меню.
 * Все страницы собираются из них, поэтому вид везде одинаковый. Витрина — #/zhmil/kit.
 */
import { forwardRef, useState } from "react";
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
import CircularProgress from "@mui/material/CircularProgress";
import { alpha } from "@mui/material/styles";
import { color, font, radius } from "./tokens.js";
import { RiSearchLine, RiArrowDownSLine } from "../lib/icons.js";
import { LinkIcon } from "./media.jsx";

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
         fontWeight: 800,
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
            borderRadius: `${radius.lg}px`,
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

export function Loader({ label = "Загружаю…", sx }) {
   return (
      <Stack sx={{ alignItems: "center", justifyContent: "center", gap: 2, minHeight: "40vh", color: color.muted, ...sx }}>
         <CircularProgress size={28} />
         <Typography sx={{ fontSize: 14 }}>{label}</Typography>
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
