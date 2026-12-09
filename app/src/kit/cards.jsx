/*
 * UI-кит: карточки витрины, как на Кинопоиске —
 *   TopTile        «Топ-10 за месяц»: огромная цифра и постер внахлёст
 *   FranchiseTile  франшиза: веер постеров, название, сколько фильмов и видео
 *   ChronoTile     хронология: кадр, линия времени с точками, сколько видео и за какие годы
 *   MediaCounts    «▶ 12 видео · 3 источника» — счётчики под названием
 *   SourceChips    значки площадок: VK, YouTube, Rutube… с ником нарезчика
 *   Grain          плёночное зерно поверх кадра (слайдер, экран в карточке, кинотеатр)
 */
import { memo } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { color, font, radius } from "./tokens.js";
import { LinkIcon } from "./media.jsx";
import { count } from "../lib/format.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiPlayFill, RiStackFill, RiRoadMapLine, RiLinksLine } from "../lib/icons.js";

const coverHover = {
   "@media (hover: hover)": { "&:hover .cover": { transform: "translateY(-4px) scale(1.02)" } },
   "&:focus-visible .cover": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
};

// ---------------- Топ-10 ----------------

export const TopTile = memo(function TopTile({ rank, title, href, onClick, active = false }) {
   return (
      <ButtonBase
         component="a"
         href={href}
         onClick={onClick}
         data-card
         aria-label={`${rank} место: ${title.title}`}
         aria-expanded={onClick ? active : undefined}
         sx={{ position: "relative", flex: "none", display: "flex", alignItems: "flex-end", color: "inherit", ...coverHover }}
      >
         <Box
            component="span"
            aria-hidden
            sx={{
               fontFamily: font.body,
               fontWeight: 900,
               fontSize: { xs: 128, md: 188 },
               lineHeight: 0.74,
               letterSpacing: rank >= 10 ? "-0.12em" : "-0.04em",
               color: "transparent",
               backgroundImage: "linear-gradient(180deg, #f4f4f4 0%, #9a9a9a 55%, #3c3c3c 100%)",
               WebkitBackgroundClip: "text",
               backgroundClip: "text",
               WebkitTextStroke: "1px rgba(255,255,255,.25)",
               mr: { xs: -1.25, md: -2 },
               pb: { xs: 0.5, md: 1 },
               userSelect: "none",
               fontVariantNumeric: "tabular-nums",
            }}
         >
            {rank}
         </Box>
         <Box
            className="cover"
            sx={{
               position: "relative",
               width: { xs: 104, md: 150 },
               aspectRatio: "2 / 3",
               borderRadius: `${radius.md}px`,
               overflow: "hidden",
               bgcolor: color.cover,
               boxShadow: "-12px 0 24px rgba(0,0,0,.55)",
               transition: "transform .35s cubic-bezier(.2,.8,.2,1)",
               outline: active ? "3px solid" : "none",
               outlineColor: "primary.main",
               outlineOffset: 2,
               display: "grid",
               placeItems: "center",
            }}
         >
            {title.poster ? (
               <Box component="img" src={title.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />
            ) : (
               <Box component="span" sx={{ px: 1, fontFamily: font.display, fontSize: 20, lineHeight: 1.05, textTransform: "uppercase", textAlign: "center", color: alpha("#fff", 0.56) }}>
                  {title.title}
               </Box>
            )}
         </Box>
      </ButtonBase>
   );
});

// ---------------- франшиза ----------------

const FAN = [
   { rotate: -9, x: -46, z: 1 },
   { rotate: 9, x: 46, z: 1 },
   { rotate: 0, x: 0, z: 2 },
];

export const FranchiseTile = memo(function FranchiseTile({ franchise, href, width = { xs: 280, md: 340 } }) {
   const posters = franchise.posters.slice(0, 3);
   // Центральный постер — первый (самый ранний фильм), по бокам — следующие
   const order = posters.length === 3 ? [posters[1], posters[2], posters[0]] : posters.length === 2 ? [posters[1], posters[0]] : posters;
   const fan = posters.length === 3 ? FAN : posters.length === 2 ? [FAN[0], { rotate: 6, x: 30, z: 2 }] : [FAN[2]];
   const films = franchise.titles.length;
   return (
      <ButtonBase component="a" href={href} data-card sx={{ width, flex: "none", display: "block", textAlign: "left", color: "inherit", borderRadius: "8px", ...coverHover }}>
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "16 / 10",
               borderRadius: "8px",
               overflow: "hidden",
               bgcolor: "#141416",
               background: (t) => `radial-gradient(120% 90% at 50% 110%, ${alpha(t.palette.primary.main, 0.45)} 0%, #141416 62%)`,
               border: `1px solid ${color.border}`,
               transition: "transform .35s cubic-bezier(.2,.8,.2,1)",
            }}
         >
            {order.map((src, i) => (
               <Box
                  key={src + i}
                  component="img"
                  src={src}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  sx={{
                     position: "absolute",
                     left: "50%",
                     bottom: "-14%",
                     width: "34%",
                     aspectRatio: "2 / 3",
                     objectFit: "cover",
                     borderRadius: `${radius.md}px`,
                     boxShadow: "0 10px 30px rgba(0,0,0,.6)",
                     zIndex: fan[i].z,
                     transform: `translateX(calc(-50% + ${fan[i].x}%)) rotate(${fan[i].rotate}deg)`,
                     transformOrigin: "50% 100%",
                     transition: "transform .45s cubic-bezier(.2,.8,.2,1)",
                     "a:hover &": { transform: `translateX(calc(-50% + ${fan[i].x * 1.35}%)) rotate(${fan[i].rotate * 1.4}deg) translateY(-4%)` },
                  }}
               />
            ))}
            <Stack direction="row" sx={{ position: "absolute", top: 10, left: 10, gap: 0.5, alignItems: "center", px: 1, py: 0.25, borderRadius: "6px", bgcolor: alpha("#000", 0.55), backdropFilter: "blur(6px)", fontSize: 12, fontWeight: 600 }}>
               <RiStackFill size={13} /> {films}
            </Stack>
         </Box>
         <Typography sx={{ mt: 1, fontSize: 17, fontWeight: 700, lineHeight: 1.2 }} className="clamp-2">
            {franchise.name}
         </Typography>
         <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.25 }}>
            {[count(films, "тайтл", "тайтла", "тайтлов"), count(franchise.videos, "видео", "видео", "видео"), franchise.years.length ? Array.from(new Set(franchise.years)).join("–") : ""].filter(Boolean).join(" · ")}
         </Typography>
      </ButtonBase>
   );
});

// ---------------- хронология ----------------

const KIND_LABEL = { cycle: "Цикл", playlist: "Плейлист", site: "Хронология", mine: "Моя" };

export const ChronoTile = memo(function ChronoTile({ chrono, href, span = "", width = { xs: 280, md: 340 } }) {
   const items = chrono.items;
   const image = (items.find((i) => i.stream.image) || {}).stream;
   const dots = Math.min(items.length, 8);
   return (
      <ButtonBase component="a" href={href} data-card sx={{ width, flex: "none", display: "block", textAlign: "left", color: "inherit", borderRadius: "8px", ...coverHover }}>
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "16 / 10",
               borderRadius: "8px",
               overflow: "hidden",
               bgcolor: "#141416",
               border: `1px solid ${color.border}`,
               transition: "transform .35s cubic-bezier(.2,.8,.2,1)",
            }}
         >
            {image && image.image && <Box component="img" src={image.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.55 }} />}
            <Box sx={{ position: "absolute", inset: 0, background: "linear-gradient(0deg, rgba(0,0,0,.92) 8%, rgba(0,0,0,.25) 70%)" }} />
            <Stack direction="row" sx={{ position: "absolute", top: 10, left: 10, gap: 0.5, alignItems: "center", px: 1, py: 0.25, borderRadius: "6px", bgcolor: (t) => alpha(t.palette.primary.main, 0.85), fontSize: 12, fontWeight: 700 }}>
               <RiRoadMapLine size={13} /> {KIND_LABEL[chrono.kind] || "Хронология"}
            </Stack>
            {/* Линия времени: точки — видео по порядку */}
            <Box sx={{ position: "absolute", left: 16, right: 16, bottom: 18 }}>
               <Box sx={{ position: "relative", height: 14, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <Box sx={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, mt: "-1px", bgcolor: alpha("#fff", 0.3) }} />
                  {Array.from({ length: dots }, (_, i) => (
                     <Box key={i} sx={{ position: "relative", width: 12, height: 12, borderRadius: "50%", bgcolor: i === 0 ? "primary.main" : "#fff", boxShadow: "0 0 0 3px rgba(0,0,0,.6)" }} />
                  ))}
               </Box>
            </Box>
         </Box>
         <Typography sx={{ mt: 1, fontSize: 17, fontWeight: 700, lineHeight: 1.2 }} className="clamp-2">
            {chrono.name}
         </Typography>
         <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.25 }}>{[count(items.length, "видео", "видео", "видео"), span, chrono.kind === "cycle" ? chrono.note : ""].filter(Boolean).join(" · ")}</Typography>
      </ButtonBase>
   );
});

// ---------------- счётчики и источники ----------------

export function MediaCounts({ videos, sources, pieces, sx, ...props }) {
   const parts = [
      videos != null && count(videos, "видео", "видео", "видео"),
      pieces != null && pieces !== videos && count(pieces, "кусок", "куска", "кусков"),
      sources != null && count(sources, "источник", "источника", "источников"),
   ].filter(Boolean);
   if (!parts.length) return null;
   return (
      <Stack direction="row" component="span" {...props} sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, color: alpha("#fff", 0.72), fontSize: 14, fontWeight: 500, ...sx }}>
         <RiPlayFill size={15} />
         {parts.join(" · ")}
      </Stack>
   );
}

// Источники: значок площадки и подпись (ник нарезчика или площадка)
export function SourceChips({ sources, max = 8, size = "md", sx }) {
   if (!sources || !sources.length) return null;
   const shown = sources.slice(0, max);
   return (
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75, ...sx }}>
         {shown.map((s) => (
            <Box
               key={s.url}
               component="a"
               href={s.url}
               target="_blank"
               rel="noopener"
               title={s.url}
               sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.75,
                  height: size === "sm" ? 30 : 34,
                  pl: 0.5,
                  pr: 1.25,
                  borderRadius: "6px",
                  bgcolor: alpha("#fff", 0.08),
                  color: "inherit",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  transition: "background-color .2s",
                  "&:hover": { bgcolor: alpha("#fff", 0.16) },
               }}
            >
               {s.icon ? <LinkIcon icon={s.icon} size={size === "sm" ? 20 : 24} /> : <RiLinksLine size={18} style={{ marginLeft: 4 }} />}
               {s.who || s.name}
            </Box>
         ))}
         {sources.length > max && <Box sx={{ alignSelf: "center", color: color.muted, fontSize: 13 }}>+{sources.length - max}</Box>}
      </Stack>
   );
}

/*
 * Плёночное зерно поверх кадра: шум SVG, чуть дёргается 8 раз в секунду — как проекция в зале.
 * Лёгкое (одна картинка-текстура), не мешает нажимать.
 */
const NOISE =
   "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";
export function Grain({ opacity = 0.07, sx }) {
   return (
      <Box
         aria-hidden
         sx={{
            position: "absolute",
            inset: "-50%",
            zIndex: 2,
            pointerEvents: "none",
            backgroundImage: NOISE,
            opacity,
            mixBlendMode: "overlay",
            animation: reducedMotion() ? "none" : "grain 1s steps(8) infinite",
            "@keyframes grain": {
               "0%": { transform: "translate(0, 0)" },
               "25%": { transform: "translate(-3%, 2%)" },
               "50%": { transform: "translate(2%, -3%)" },
               "75%": { transform: "translate(-2%, -1%)" },
               "100%": { transform: "translate(3%, 3%)" },
            },
            ...sx,
         }}
      />
   );
}
