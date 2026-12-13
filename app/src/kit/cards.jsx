/*
 * UI-кит: карточки витрины, как на Кинопоиске —
 *   TopTile        «Топ-10 за месяц»: огромная узкая цифра (шрифт Sexsmith) и постер внахлёст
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
import { color, font, radius, cx } from "./tokens.js";
import { LinkIcon, NoTimecodes } from "./media.jsx";
import { count } from "../lib/format.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiPlayFill, RiStackFill, RiRoadMapLine, RiLinksLine } from "../lib/icons.js";

const coverHover = {
   "@media (hover: hover)": { "&:hover .cover": { transform: "translateY(-4px) scale(1.02)" } },
   "&:focus-visible .cover": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
};

// ---------------- Топ-10 ----------------

// Ширина цифр шрифта Sexsmith (на 1000 единиц кегля) — он узкий, поэтому цифра занимает в 2 раза меньше места,
// чем жирный Golos, и на ширину экрана влезает больше обложек
const SEXSMITH_DIGITS = { 0: 397, 1: 233, 2: 320, 3: 303, 4: 303, 5: 314, 6: 319, 7: 263, 8: 332, 9: 315 };
const TOP_FONT = 129; // кегль в единицах рисунка: высота цифры ≈ 100 (заглавные у Sexsmith — 0,775 кегля)
const TOP_STROKE = 9;

export const TopTile = memo(function TopTile({ rank, title, href, onClick, active = false }) {
   // Цифра «врезана» в обложку: высокая узкая (Sexsmith), с обводкой цвета фона — край постера будто вырезан под неё.
   // Плитка компактная: цифра заходит на постер почти наполовину
   const advance = String(rank)
      .split("")
      .reduce((sum, d) => sum + (SEXSMITH_DIGITS[d] || 320), 0);
   const vw = Math.round((advance * TOP_FONT) / 1000) + TOP_STROKE + 2; // ширина цифры в единицах рисунка (высота — 100)
   return (
      <ButtonBase className={cx("z-top-tile", active && "z-top-tile--active")}
         component="a"
         href={href}
         onClick={onClick}
         data-card
         aria-label={`${rank} место: ${title.title}`}
         aria-expanded={onClick ? active : undefined}
         sx={{
            position: "relative",
            flex: "none",
            display: "block",
            // место слева под ту часть цифры, что не на постере
            pl: { xs: `${Math.round(88 * (vw / 100) * 0.6)}px`, md: `${Math.round(124 * (vw / 100) * 0.6)}px` },
            color: "inherit",
            ...coverHover,
         }}
      >
         <Box
            className="cover"
            sx={{
               position: "relative",
               width: { xs: 104, md: 150 },
               aspectRatio: "2 / 3",
               borderRadius: `${radius.md}`,
               overflow: "hidden",
               bgcolor: color.cover,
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
            {(title.watch || []).length > 0 && !title.watch.some((w) => w.start || w.end) && <NoTimecodes />}
         </Box>
         {/* Цифра поверх края постера: светлая заливка, толстая обводка цвета фона = «вырез» */}
         <Box
            component="svg"
            aria-hidden
            viewBox={`0 0 ${vw} 100`}
            sx={{ position: "absolute", left: 0, bottom: -2, zIndex: 1, height: { xs: 88, md: 124 }, width: "auto", overflow: "visible", pointerEvents: "none" }}
         >
            <defs>
               <linearGradient id={`top-fill-${rank}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f6f6f6" />
                  <stop offset="1" stopColor="#8c8c8c" />
               </linearGradient>
            </defs>
            <text
               x={vw / 2}
               y="99"
               textAnchor="middle"
               fontFamily="Sexsmith, Golos Text, sans-serif"
               fontWeight="400"
               fontSize={TOP_FONT}
               fill={`url(#top-fill-${rank})`}
               stroke="var(--md-sys-color-background)"
               strokeWidth={TOP_STROKE}
               strokeLinejoin="round"
               paintOrder="stroke"
            >
               {rank}
            </text>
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
      <ButtonBase className="z-franchise-tile" component="a" href={href} data-card sx={{ width, flex: "none", display: "block", textAlign: "left", color: "inherit", borderRadius: "var(--r-md)", ...coverHover }}>
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "16 / 10",
               borderRadius: "var(--r-md)",
               overflow: "hidden",
               bgcolor: color.elevated,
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
                     borderRadius: `${radius.md}`,
                     boxShadow: "0 10px 30px rgba(0,0,0,.6)",
                     zIndex: fan[i].z,
                     transform: `translateX(calc(-50% + ${fan[i].x}%)) rotate(${fan[i].rotate}deg)`,
                     transformOrigin: "50% 100%",
                     transition: "transform .45s cubic-bezier(.2,.8,.2,1)",
                     "a:hover &": { transform: `translateX(calc(-50% + ${fan[i].x * 1.35}%)) rotate(${fan[i].rotate * 1.4}deg) translateY(-4%)` },
                  }}
               />
            ))}
            <Stack direction="row" sx={{ position: "absolute", top: 10, left: 10, gap: 0.5, alignItems: "center", px: 1, py: 0.25, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.55), backdropFilter: "blur(6px)", fontSize: 12, fontWeight: 600 }}>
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
      <ButtonBase className="z-chrono-tile" component="a" href={href} data-card sx={{ width, flex: "none", display: "block", textAlign: "left", color: "inherit", borderRadius: "var(--r-md)", ...coverHover }}>
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "16 / 10",
               borderRadius: "var(--r-md)",
               overflow: "hidden",
               bgcolor: color.elevated,
               border: `1px solid ${color.border}`,
               transition: "transform .35s cubic-bezier(.2,.8,.2,1)",
            }}
         >
            {chrono.raw && (chrono.raw.banner || chrono.raw.cover) ? (
               <Box component="img" src={chrono.raw.banner || chrono.raw.cover} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.8 }} />
            ) : (
               image && image.image && <Box component="img" src={image.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.55 }} />
            )}
            <Box sx={{ position: "absolute", inset: 0, background: "linear-gradient(0deg, rgba(0,0,0,.92) 8%, rgba(0,0,0,.25) 70%)" }} />
            <Stack direction="row" sx={{ position: "absolute", top: 10, left: 10, gap: 0.5, alignItems: "center", px: 1, py: 0.25, borderRadius: "var(--r-sm)", bgcolor: (t) => alpha(t.palette.primary.main, 0.85), fontSize: 12, fontWeight: 700 }}>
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
      <Stack className="z-media-counts" direction="row" component="span" {...props} sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, color: alpha("#fff", 0.72), fontSize: 14, fontWeight: 500, ...sx }}>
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
      <Stack className="z-source-chips" direction="row" sx={{ flexWrap: "wrap", gap: 0.75, ...sx }}>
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
                  borderRadius: "var(--r-sm)",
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
               {s.icon ? <LinkIcon icon={s.icon} size={size === "sm" ? 20 : 24} mono /> : <RiLinksLine size={18} style={{ marginLeft: 4 }} />}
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
      <Box className="z-grain"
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
