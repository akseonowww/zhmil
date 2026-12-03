/*
 * UI-кит: всё, что показывает контент — постеры, записи, жанры, персоны, ссылки, ряды, бейджи.
 * Вид повторяет lite: серые обложки с названием шрифтом Sexsmith, бейджи «КП-7» / «Ж-7»,
 * цветная плашка типа снизу (КИНО, АНИМЕ…), записи с длительностью шрифтом VCR.
 */
import { memo, useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { color, font, radius, typeColor, typeLabel } from "./tokens.js";
import { RiArrowLeftSLine, RiArrowRightSLine, RiArrowRightSLine as RiMore, RiYoutubeFill, RiTelegramFill, RiTwitchFill, RiLinksLine } from "../lib/icons.js";

// ---------------- иконки площадок ----------------

const LOGO_FILES = {
   vk: "logos/vk.svg",
   da: "logos/da.svg",
   bo: "logos/boosty.svg",
   rt: "logos/rutube.svg",
   gd: "logos/gdrive.svg",
   dp: "logos/dp.webp",
   kk: "logos/kk.webp",
   ma: "logos/ma.webp",
   vkp: "logos/vkp.webp",
   ar: "logos/ar.webp",
};

export function LinkIcon({ icon, size = 28 }) {
   if (icon === "yt") return <RiYoutubeFill size={size} color="#FF0033" style={{ flex: "none" }} />;
   if (icon === "tg") return <RiTelegramFill size={size} color="#2AABEE" style={{ flex: "none" }} />;
   if (icon === "tw") return <RiTwitchFill size={size} color="#9146FF" style={{ flex: "none" }} />;
   if (LOGO_FILES[icon]) {
      return (
         <Box
            component="img"
            src={LOGO_FILES[icon]}
            alt=""
            loading="lazy"
            sx={{ width: size, height: size, borderRadius: "6px", objectFit: "contain", flex: "none" }}
         />
      );
   }
   return <RiLinksLine size={size} style={{ flex: "none" }} />;
}

// Строка-ссылка как на главной lite: иконка слева, крупный текст, серая плашка
export function LinkRow({ href, icon, children, note, ...props }) {
   return (
      <Box
         component="a"
         href={href}
         target="_blank"
         rel="noopener"
         {...props}
         sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            minHeight: 52,
            px: 1.5,
            py: 1,
            bgcolor: color.surface,
            border: `2px solid ${color.surface}`,
            borderRadius: `${radius.sm}px`,
            color: color.textSoft,
            textDecoration: "none",
            fontWeight: 500,
            fontSize: { xs: 17, sm: 20 },
            lineHeight: 1.25,
            opacity: note ? 0.6 : 1,
            transition: "background-color .5s, border-color .5s",
            "&:hover": { bgcolor: color.surfaceHover, borderColor: color.borderStrong },
            "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
         }}
      >
         <LinkIcon icon={icon} size={28} />
         <span>
            {children}
            {note && (
               <Box component="span" sx={{ color: color.muted, fontSize: "0.8em", ml: 1 }}>
                  ({note})
               </Box>
            )}
         </span>
      </Box>
   );
}

// ---------------- бейджи ----------------

// «КП-7» оранжевый, «Ж-8» в цвет стримера
export function Rating({ kind = "kp", value, letter = "Ж", sx }) {
   if (value === null || value === undefined || value === "") return null;
   return (
      <Box
         component="span"
         title={kind === "kp" ? "Рейтинг Кинопоиска" : "Оценка стримера"}
         sx={{
            display: "inline-block",
            px: "6px",
            pt: "2px",
            pb: "3px",
            borderRadius: `${radius.xs}px`,
            bgcolor: kind === "kp" ? color.kp : "primary.main",
            color: "#fff",
            fontSize: 13,
            fontWeight: 700,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            ...sx,
         }}
      >
         {kind === "kp" ? "КП" : letter}-{String(value).replace(".", ",")}
      </Box>
   );
}

// Цветная плашка типа снизу обложки: КИНО, АНИМЕ, СЕРИАЛ…
export function TypeRibbon({ type, label, sx }) {
   return (
      <Box
         sx={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            pt: "2px",
            pb: "4px",
            bgcolor: typeColor[type] || color.red,
            textAlign: "center",
            fontWeight: 600,
            fontSize: 10,
            letterSpacing: "2px",
            textTransform: "uppercase",
            color: "#fff",
            ...sx,
         }}
      >
         {label || typeLabel[type] || type}
      </Box>
   );
}

// Процент просмотренного — справа сверху
function Progress({ value }) {
   if (!value) return null;
   return (
      <Box sx={{ position: "absolute", top: 6, right: 6, px: "6px", py: "1px", borderRadius: `${radius.xs}px`, bgcolor: alpha("#000", 0.75), fontSize: 12, fontWeight: 700 }}>
         {value}%
      </Box>
   );
}

// ---------------- обложки ----------------

/*
 * Постер тайтла. Без постера Кинопоиска — название шрифтом Sexsmith на сером, как в lite.
 * onClick — открыть карточку. width — ширина в ряду (в сетке передай "100%").
 */
export const PosterTile = memo(function PosterTile({ title, letter = "Ж", progress, status, onClick, href, width = { xs: 128, sm: 150, md: 172 }, showName }) {
   return (
      <ButtonBase
         component="a"
         href={href}
         onClick={onClick}
         data-card
         sx={{
            width,
            flex: "none",
            display: "block",
            textAlign: "left",
            color: "inherit",
            borderRadius: `${radius.md}px`,
            "&:focus-visible .cover": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
         }}
      >
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "2 / 3",
               borderRadius: `${radius.md}px`,
               overflow: "hidden",
               bgcolor: color.cover,
               display: "flex",
               alignItems: "center",
               justifyContent: "center",
               transition: "transform .5s",
               "@media (hover: hover)": { "a:hover &": { transform: "scale(1.03)" } },
            }}
         >
            {title.poster ? (
               <Box component="img" src={title.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />
            ) : (
               <Box
                  component="span"
                  sx={{
                     px: 1.5,
                     pt: 2,
                     pb: 3.5,
                     fontFamily: font.display,
                     fontSize: { xs: 22, md: 28 },
                     lineHeight: 1.05,
                     letterSpacing: "1px",
                     textTransform: "uppercase",
                     textAlign: "center",
                     color: alpha("#fff", 0.56),
                     overflowWrap: "anywhere",
                  }}
               >
                  {title.title}
               </Box>
            )}
            <Stack sx={{ position: "absolute", top: 6, left: 6, gap: 0.5, alignItems: "flex-start" }}>
               <Rating kind="kp" value={title.rating} />
               <Rating kind="streamer" value={title.zhmilRating} letter={letter} />
            </Stack>
            <Progress value={progress} />
            {status && (
               <Box sx={{ position: "absolute", top: 6, right: 6, width: 10, height: 10, borderRadius: "50%", bgcolor: "primary.main", boxShadow: "0 0 0 2px #000" }} title="В библиотеке" />
            )}
            <TypeRibbon type={title.type} />
         </Box>
         {(showName || title.poster) && (
            <Typography sx={{ mt: 1, fontWeight: 600, fontSize: 14, lineHeight: 1.25 }} className="clamp-2">
               {title.title}
            </Typography>
         )}
      </ButtonBase>
   );
});

// Подсветка слов в названии записи: «х/ф», «аниме», «Жмиль Подкаст» — как в lite
const THEME_WORDS = [
   [/^(жмиль подкаст|жмиль докаст)$/i, "#d8b9ff"],
   [/^(х\/ф|д\/ф|к\/ф|кино|фильм)$/i, "#ff6b6b"],
   [/^аниме$/i, "#78a9ff"],
   [/^(сериал|т\/с)$/i, "#ff9b50"],
   [/^(м\/ф|мультсериал|мультфильм|мульт)$/i, "#70d7a1"],
   [/^(игра|gta|майн|starcraft)$/i, "#67d2d2"],
   [/^интервью$/i, "#d8cf70"],
   [/^(видосы|видос)$/i, "#b7a8ff"],
];
const THEME_SPLIT =
   /(Жмиль Подкаст|Жмиль Докаст|х\/ф|д\/ф|к\/ф|кино|фильм|аниме|сериал|т\/с|м\/ф|мультсериал|мультфильм|мульт|игра|gta|майн|starcraft|интервью|видосы|видос)/gi;

export function ColoredTitle({ text }) {
   const parts = String(text || "").split(THEME_SPLIT);
   return parts.map((part, i) => {
      const hit = i % 2 === 1 && THEME_WORDS.find(([re]) => re.test(part));
      return hit ? (
         <Box component="span" key={i} sx={{ color: hit[1] }}>
            {part}
         </Box>
      ) : (
         part
      );
   });
}

function formatTileDuration(seconds) {
   const h = Math.floor((seconds || 0) / 3600);
   const m = Math.floor(((seconds || 0) % 3600) / 60);
   return (h ? h + " ч " : "") + m + " мин";
}

/*
 * Запись стрима: превью 16:9, длительность шрифтом VCR, полоска «досмотрел», теги.
 */
export const StreamTile = memo(function StreamTile({ stream, href, position, meta, tags = true, width = { xs: 260, sm: 300, md: 320 } }) {
   const progress = position && stream.duration ? Math.min(100, Math.round((position / stream.duration) * 100)) : 0;
   return (
      <Box component="a" href={href} data-card sx={{ width, flex: "none", display: "block", color: "inherit", textDecoration: "none", "&:focus-visible .thumb": { outline: "3px solid", outlineColor: "primary.main" } }}>
         <Box
            className="thumb"
            sx={{
               position: "relative",
               aspectRatio: "16 / 9",
               borderRadius: `${radius.md}px`,
               overflow: "hidden",
               bgcolor: color.cover,
               transition: "transform .5s",
               "@media (hover: hover)": { "a:hover &": { transform: "scale(1.02)" } },
            }}
         >
            {stream.image && <Box component="img" src={stream.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
            {stream.platform === "youtube" && (
               <Box sx={{ position: "absolute", left: 6, top: 6, px: "6px", py: "1px", borderRadius: `${radius.xs}px`, bgcolor: "#FF0033", fontSize: 11, fontWeight: 800 }}>YouTube</Box>
            )}
            {stream.duration > 0 && (
               <Box sx={{ position: "absolute", right: 6, bottom: progress ? 10 : 8, px: "6px", py: "2px", borderRadius: `${radius.xs}px`, bgcolor: "#000000c0", fontFamily: font.mono, fontSize: 13 }}>
                  {formatTileDuration(stream.duration)}
               </Box>
            )}
            {progress > 0 && (
               <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, bgcolor: alpha("#fff", 0.2) }}>
                  <Box sx={{ width: `${progress}%`, height: 1, bgcolor: "primary.main" }} />
               </Box>
            )}
         </Box>
         <Typography sx={{ mt: 1, fontWeight: 500, fontSize: 15, lineHeight: 1.3 }} className="clamp-2">
            <ColoredTitle text={stream.shortTitle} />
         </Typography>
         {meta && <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.25 }}>{meta}</Typography>}
         {tags && stream.tags && stream.tags.length > 0 && (
            <Stack direction="row" sx={{ gap: 0.5, mt: 0.75, flexWrap: "wrap" }}>
               {stream.tags.slice(0, 3).map((t) => (
                  <Box key={t} component="span" sx={{ px: 0.75, py: "1px", borderRadius: `${radius.xs}px`, bgcolor: color.surface, color: color.muted, fontSize: 10, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase" }}>
                     {t}
                  </Box>
               ))}
            </Stack>
         )}
      </Box>
   );
});

// ---------------- жанры и персоны ----------------

/*
 * Плитка жанра: у каждого жанра свой «леттеринг», как на Кинопоиске (стили из lite).
 */
const GENRE_STYLES = {
   Аниме: "anime",
   Кино: "vcr",
   Сериалы: "serif",
   Мультфильмы: "outline",
   Комедии: "heavy",
   Фэнтези: "gothic",
   Драмы: "condensed",
   "Про спорт": "college",
   Семейные: "outline",
   Ужасы: "horror",
};
const FALLBACK = ["condensed", "heavy", "serif", "vcr", "outline", "college", "gothic", "thin"];
const LETTERING = {
   heavy: { k: 0.74, sx: { fontWeight: 900, textTransform: "uppercase", letterSpacing: "-1px" } },
   gothic: { k: 0.56, sx: { fontFamily: '"Times New Roman", Times, serif', fontStyle: "italic", fontWeight: 700, letterSpacing: "-1px" } },
   condensed: { k: 0.42, max: 46, sx: { fontFamily: font.display, textTransform: "uppercase", letterSpacing: "1px" } },
   college: { k: 0.8, sx: { fontFamily: font.mono, textTransform: "uppercase", WebkitTextStroke: "1px #fff" } },
   outline: { k: 0.74, sx: { fontWeight: 900, textTransform: "uppercase", color: "transparent", WebkitTextStroke: "1.5px #fff" } },
   vcr: { k: 0.8, sx: { fontFamily: font.mono, textTransform: "uppercase" } },
   serif: { k: 0.86, sx: { fontFamily: '"Times New Roman", Times, serif', fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px" } },
   thin: { k: 0.9, sx: { fontWeight: 300, textTransform: "uppercase", letterSpacing: "4px" } },
   horror: { k: 0.42, max: 48, sx: { fontFamily: font.display, textTransform: "uppercase", color: color.red, transform: "skewY(-6deg)" } },
   anime: { k: 0.76, sx: { fontWeight: 900, textTransform: "uppercase", fontStyle: "italic", "&::after": { content: '"アニメ"', display: "block", fontSize: "0.32em", color: color.red, letterSpacing: "0.4em", mt: 0.5 } } },
};

export function GenreTile({ name, count, index = 0, active, onClick, size = { xs: 128, md: 160 } }) {
   const style = LETTERING[GENRE_STYLES[name] || FALLBACK[index % FALLBACK.length]];
   const longest = Math.max(...String(name).split(/\s+/).map((w) => w.length));
   return (
      <ButtonBase
         onClick={onClick}
         data-card
         aria-pressed={active}
         sx={{
            position: "relative",
            flex: "none",
            width: size,
            aspectRatio: "1",
            p: 1.5,
            containerType: "inline-size",
            border: `1px dashed ${active ? "#fff" : "#3a3a3a"}`,
            bgcolor: active ? alpha("#fff", 0.06) : "transparent",
            textAlign: "center",
            transition: "all .5s",
            "&:hover, &:focus-visible": { borderColor: alpha("#fff", 0.5), bgcolor: alpha("#fff", 0.03) },
         }}
      >
         <Box component="span" sx={{ lineHeight: 0.95, fontSize: `min(${style.max || 34}px, calc((100cqi - 24px) / (${longest} * ${style.k})))`, ...style.sx }}>
            {name}
         </Box>
         {count != null && (
            <Box component="span" sx={{ position: "absolute", right: 8, bottom: 6, color: color.muted, fontSize: 12 }}>
               {count}
            </Box>
         )}
      </ButtonBase>
   );
}

// Персона: кружок с фото (или буквой), имя и сколько записей
export function PersonChip({ name, avatar, count, active, onClick }) {
   return (
      <ButtonBase onClick={onClick} aria-pressed={active} sx={{ flex: "none", width: 88, flexDirection: "column", gap: 0.75, borderRadius: `${radius.md}px`, p: 0.5, color: "inherit" }}>
         <Avatar src={avatar || undefined} alt="" sx={{ width: 72, height: 72, bgcolor: color.surface, color: color.textSoft, fontSize: 28, fontWeight: 700, outline: active ? "3px solid" : "none", outlineColor: "primary.main", outlineOffset: 2 }}>
            {name[0]}
         </Avatar>
         <Typography sx={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, textAlign: "center" }}>{name}</Typography>
         {count != null && <Typography sx={{ fontSize: 12, color: color.muted, lineHeight: 1 }}>{count}</Typography>}
      </ButtonBase>
   );
}

export function StreamerAvatar({ streamer, size = 36, sx }) {
   return (
      <Avatar
         src={streamer && streamer.avatar ? streamer.avatar : undefined}
         alt={streamer ? streamer.name : ""}
         slotProps={{ img: { referrerPolicy: "no-referrer", loading: "lazy" } }}
         sx={{ width: size, height: size, bgcolor: "primary.main", color: "#fff", fontWeight: 800, fontSize: size * 0.42, ...sx }}
      >
         {streamer ? streamer.name[0] : "?"}
      </Avatar>
   );
}

// ---------------- ряд со свайпом ----------------

/*
 * Ряд карточек как в каталоге lite: заголовок («Кино», «Записи стримов 1060 ›»),
 * свайп/прокрутка, круглые стрелки по краям на компьютере.
 */
export function Row({ title, count, href, children, id, gap = 1.5 }) {
   const scroller = useRef(null);
   const [edges, setEdges] = useState({ start: true, end: false });

   const update = () => {
      const el = scroller.current;
      if (el) setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
   };

   useEffect(() => {
      update();
      const el = scroller.current;
      if (!el || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(update);
      observer.observe(el);
      return () => observer.disconnect();
   }, [children]);

   const arrow = (direction) => {
      const hidden = direction < 0 ? edges.start : edges.end;
      return (
         <ButtonBase
            aria-label={direction < 0 ? "Назад" : "Вперёд"}
            onClick={() => scroller.current && scroller.current.scrollBy({ left: direction * scroller.current.clientWidth * 0.85, behavior: "smooth" })}
            sx={{
               display: { xs: "none", md: "flex" },
               position: "absolute",
               top: "calc(50% - 22px)",
               [direction < 0 ? "left" : "right"]: 12,
               zIndex: 2,
               width: 36,
               height: 36,
               borderRadius: "50%",
               bgcolor: alpha("#1a1a1a", 0.9),
               color: "#fff",
               opacity: hidden ? 0 : 1,
               pointerEvents: hidden ? "none" : "auto",
               transition: "opacity .2s, background-color .2s",
               "&:hover": { bgcolor: "#333" },
            }}
         >
            {direction < 0 ? <RiArrowLeftSLine size={22} /> : <RiArrowRightSLine size={22} />}
         </ButtonBase>
      );
   };

   return (
      <Box component="section" id={id} className="lazy-section" data-reveal sx={{ mb: { xs: 3, md: 4.5 } }}>
         {title && (
            <Stack direction="row" component={href ? "a" : "div"} href={href} sx={{ alignItems: "baseline", gap: 1, px: "var(--page-pad)", mb: 1.5, color: "inherit", textDecoration: "none", width: "fit-content" }}>
               <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700 }}>
                  {title}
               </Typography>
               {count != null && <Typography sx={{ color: color.muted, fontSize: 15 }}>{count}</Typography>}
               {href && <RiMore size={20} style={{ alignSelf: "center" }} />}
            </Stack>
         )}
         <Box sx={{ position: "relative" }}>
            {arrow(-1)}
            <Box ref={scroller} onScroll={update} className="row-scroller" sx={{ gap: `${gap * 8}px !important` }}>
               {children}
            </Box>
            {arrow(1)}
         </Box>
      </Box>
   );
}

// Анимированный стикер из шапки lite (переведён в маленький WebP)
export function Sticker({ name, size = 40, sx }) {
   return <Box component="img" src={`stickers/${name}.webp`} alt="" width={size} height={size} sx={{ width: size, height: size, flex: "none", ...sx }} />;
}

// Буква «Ж» из lite (логотип оценки Жмиля)
export function ZhLogo({ size = 20, color: fill = "currentColor" }) {
   return (
      <svg width={size * 1.53} height={size} viewBox="0 0 26 17" fill="none" aria-hidden="true">
         <path
            d="M15.2163 0V17H10.7837V0H15.2163ZM0 17L5.19338 7.96875L0.0661578 0H5.75572L9.16285 6.64062H16.9695L20.2112 0H25.8677L20.972 7.90234L26 17H20.4427L17.5318 10.8906H8.56743L5.52417 17H0Z"
            fill={fill}
         />
      </svg>
   );
}

/*
 * Крупный бейдж оценки с рамкой — для карточки тайтла: [КП 7] оранжевый, [Ж 8] в цвет стримера.
 * Цвет числа как на Кинопоиске: зелёный ≥ 7, серый ≥ 5, иначе оранжевый.
 */
export function ScoreBadge({ kind = "kp", value, letter = "Ж", size = "md", sx }) {
   if (value === null || value === undefined || value === "") return null;
   const small = size === "sm";
   const n = Number(value);
   const numberColor = n >= 7 ? "#3BB33B" : n >= 5 ? "#8C8C8C" : "#FF5500";
   return (
      <Stack
         direction="row"
         title={kind === "kp" ? "Рейтинг Кинопоиска" : "Оценка стримера"}
         sx={{
            alignItems: "center",
            gap: small ? 0.5 : 0.75,
            px: small ? 0.75 : 1,
            height: small ? 24 : 32,
            border: "2px solid",
            borderColor: kind === "kp" ? color.kp : "primary.main",
            borderRadius: `${radius.md}px`,
            bgcolor: "rgba(0,0,0,0.35)",
            fontWeight: 800,
            fontSize: small ? 13 : 18,
            lineHeight: 1,
            flex: "none",
            ...sx,
         }}
      >
         {kind === "kp" ? (
            <Box component="span" sx={{ color: color.kp, fontSize: small ? 11 : 13 }}>
               КП
            </Box>
         ) : letter === "Ж" ? (
            <Box component="span" sx={{ color: "primary.main", display: "flex" }}>
               <ZhLogo size={small ? 10 : 13} />
            </Box>
         ) : (
            <Box component="span" sx={{ color: "primary.main" }}>
               {letter}
            </Box>
         )}
         <Box component="span" sx={{ color: numberColor }}>
            {String(value).replace(".", ",")}
         </Box>
      </Stack>
   );
}
