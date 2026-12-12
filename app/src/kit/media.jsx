/*
 * UI-кит: всё, что показывает контент — постеры, записи, жанры, персоны, ссылки, ряды, бейджи.
 * Вид повторяет lite: серые обложки с названием шрифтом Sexsmith, бейджи «КП-7» / «Ж-7»,
 * цветная плашка типа снизу (КИНО, АНИМЕ…), записи с длительностью шрифтом VCR.
 */
import { publicUrl } from "../lib/shared.js";
import { formatDate } from "../lib/format.js";
import { useReactors, sampleRating } from "../lib/reactions.js";
import CatLinks from "../lib/links.js";
import "../lib/parser.js";
import { memo, useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { color, font, radius, typeColor, typeLabel } from "./tokens.js";
import { Presence } from "./presence.jsx";
import { BrandIcon } from "./brand.jsx";
import { RiArrowLeftSLine, RiArrowRightSLine, RiArrowRightSLine as RiMore, RiLinksLine, RiCheckDoubleLine, RiUserLine } from "../lib/icons.js";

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
   // YouTube, Telegram, Twitch — те же значки, что в lite
   yt: "logos/yt.webp",
   tg: "logos/tg.svg",
   tw: "logos/tw.svg",
};

// Значок площадки. В списках ссылок (Донат, Стрим, Хайлайты) — цветные логотипы, как раньше: Boosty, Kick, YouTube…
// mono — белые значки VK, YouTube, Telegram, Кинопоиска (плашки источников на карточке)
export function LinkIcon({ icon, size = 28, mono = false }) {
   if (icon === "kp" || (mono && ["vk", "yt", "tg"].includes(icon))) return <BrandIcon name={icon} size={Math.round(size * 0.8)} sx={{ m: `${Math.round(size * 0.1)}px` }} />;
   if (LOGO_FILES[icon]) {
      return (
         <Box
            component="img"
            src={publicUrl(LOGO_FILES[icon])}
            alt=""
            loading="lazy"
            sx={{ width: size, height: size, borderRadius: "var(--r-sm)", objectFit: "contain", flex: "none" }}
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
            borderRadius: `${radius.sm}`,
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
// Внешние рейтинги: Кинопоиск, а если тайтла там нет — IMDb или Кинориум (из Google Таблицы)
const RATING_SOURCES = {
   kp: { label: "КП", color: color.kp, title: "Рейтинг Кинопоиска" },
   imdb: { label: "IMDb", color: "#f5c518", title: "Рейтинг IMDb" },
   kinorium: { label: "КР", color: "#22b5e8", title: "Рейтинг Кинориума" },
};

// Оценка на обложке — тёмная плашка: моно-логотип (Кинопоиск, Ж) или подпись (IMDb, КР) и число цветом как на Кинопоиске.
// size="md" — крупнее (карточка тайтла, слайдер); border={false} — без рамки
export function Rating({ kind = "kp", value, letter = "Ж", size = "sm", border = true, sx }) {
   if (value === null || value === undefined || value === "") return null;
   const source = RATING_SOURCES[kind];
   const n = Number(String(value).replace(",", "."));
   const md = size === "md";
   return (
      <Box
         component="span"
         title={source ? source.title : "Оценка стримера"}
         sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: md ? "7px" : "5px",
            // height: md ? 28 : 22,
            // px: md ? "9px" : "6px",
            paddingRight: md ? "6px" : "4px",
            // borderRadius: md ? "8px" : "6px",
            bgcolor: alpha("#09090B", 0.82),
            border: border ? "1px solid rgba(255, 255, 255, 0.08)" : 0,
            backdropFilter: "blur(8px)",
            color: "#fff",
            fontSize: md ? 17 : 13,
            fontWeight: 700,
            lineHeight: 1,
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
            flex: "none",
            color: Number.isFinite(n) ? (n >= 7 ? "#3BB33B" : n >= 5 ? "#cfcfcf" : "#FF5500") : "#fff",
            ...sx,
         }}
      >
         {kind === "kp" ? (
            <BrandIcon name="kp" size={md ? 15 : 12} />
         ) : source ? (
            <Box component="span" sx={{ fontSize: md ? 12 : 10, letterSpacing: "0.04em", color: alpha("#fff", 0.7) }}>
               {source.label}
            </Box>
         ) : letter === "Ж" ? (
            <Box component="span" sx={{ display: "flex", color: "primary.main" }}>
               <ZhLogo size={9} />
            </Box>
         ) : (
            <Box component="span" sx={{ color: "primary.main" }}>{letter}</Box>
         )}
         <Box component="span" sx={{ color: Number.isFinite(n) ? (n >= 7 ? "#3BB33B" : n >= 5 ? "#cfcfcf" : "#FF5500") : "#fff" }}>
            {String(value).replace(".", ",")}
         </Box>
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

// Просмотрено — двойные галочки справа сверху (как «прочитано»): досмотрел — цветом, начал — серые
function Progress({ value }) {
   if (!value) return null;
   const done = value >= 90;
   return (
      <Box
         title={done ? "Просмотрено" : `Просмотрено ${value}%`}
         sx={{ position: "absolute", top: 6, right: 6, width: 26, height: 22, display: "grid", placeItems: "center", borderRadius: "6px", bgcolor: alpha("#09090B", 0.82), border: "1px solid rgba(255, 255, 255, 0.08)", backdropFilter: "blur(8px)", color: done ? "primary.main" : alpha("#fff", 0.6) }}
      >
         <RiCheckDoubleLine size={16} />
      </Box>
   );
}

// ---------------- обложки ----------------

/*
 * Выбранная карточка (её блок открыт под рядом): рамка цвета стримера и треугольник снизу —
 * «стрелка» к блоку. Ряд (.row-scroller) оставляет под карточками место, чтобы треугольник не обрезался.
 */
const activeMark = {
   "& .cover, & .thumb": { outline: "3px solid", outlineColor: (t) => t.palette.primary.main, outlineOffset: 2 },
   "&::after": {
      content: '""',
      position: "absolute",
      left: "50%",
      // Вплотную под рамкой выбранной карточки
      bottom: -16,
      transform: "translateX(-50%)",
      borderLeft: "11px solid transparent",
      borderRight: "11px solid transparent",
      borderTop: (t) => `11px solid ${t.palette.primary.main}`,
      animation: "mark-in .3s ease both",
   },
   "@keyframes mark-in": { from: { opacity: 0, transform: "translate(-50%, -6px)" } },
};

/*
 * Постер тайтла. Без постера Кинопоиска — название шрифтом Sexsmith на сером, как в lite.
 * onClick — открыть карточку. width — ширина в ряду (в сетке передай "100%").
 */
// Постер: крупный, без подписи снизу — название только на самом постере, если картинки нет
// owner — чей это каталог: его самого в «реакциях» на обложке не показываем
export const PosterTile = memo(function PosterTile({ title, letter = "Ж", owner, progress, status, onClick, href, width = { xs: 150, sm: 184, md: 216 }, active = false }) {
   const reactors = useReactors(title.key, owner, { every: 3 });
   const own = title.zhmilRating ?? null;
   const zhmil = own ?? sampleRating(title.key);
   // Постер не загрузился — без значка битой картинки: название шрифтом Sexsmith, как без постера
   const [broken, setBroken] = useState(false);
   const poster = title.poster && !broken ? title.poster : null;
   // Год реакции — по последнему просмотру на стриме
   const reactionYear = String((title.watch || []).map((w) => (w.stream && w.stream.date) || "").sort().pop() || "").slice(0, 4);
   // Нет таймкодов ни у одного куска (ни в таблице, ни в главах записи) — «Смотреть» включит запись с начала
   const noTimecodes = (title.watch || []).length > 0 && !(title.watch || []).some((w) => w.start || w.end);
   return (
      <ButtonBase
         component="a"
         href={href}
         onClick={onClick}
         aria-label={title.title + (title.year ? ", " + title.year : "")}
         title={title.title}
         data-card
         aria-expanded={onClick ? active : undefined}
         sx={{
            position: "relative",
            width,
            flex: "none",
            display: "block",
            textAlign: "left",
            color: "inherit",
            borderRadius: `${radius.md}`,
            "&:focus-visible .cover": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
            ...(active && activeMark),
         }}
      >
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "2 / 3",
               borderRadius: `${radius.md}`,
               overflow: "hidden",
               bgcolor: color.cover,
               display: "flex",
               alignItems: "center",
               justifyContent: "center",
               transition: "transform .5s",
               "@media (hover: hover)": { "a:hover &": { transform: "scale(1.03)" } },
            }}
         >
            {poster ? (
               <Box component="img" src={poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} sx={{ width: 1, height: 1, objectFit: "cover" }} />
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
            {/* Оценки: Кинопоиск (тёмная плашка, моно-логотип) и стримера */}
            <Stack direction="row" sx={{ position: "absolute", top: 6, left: 6, right: 40, gap: 0.5, flexWrap: "wrap", alignItems: "flex-start" }}>
               <Rating kind={title.ratingFrom || "kp"} value={title.rating} />
               <Rating kind="streamer" value={zhmil} letter={letter} sx={own == null ? { borderStyle: "dashed", borderColor: alpha("#fff", 0.45) } : undefined} />
            </Stack>
            <Progress value={progress} />
            {noTimecodes && <NoTimecodes />}
            {status && !progress && (
               <Box sx={{ position: "absolute", top: noTimecodes ? 34 : 8, right: 8, width: 10, height: 10, borderRadius: "50%", bgcolor: "primary.main", boxShadow: "0 0 0 2px #09090B" }} title="В библиотеке" />
            )}
            {/* Снизу: слева год реакции, справа — сколько ещё стримеров реагировали */}
            {(reactionYear || reactors.length > 0) && <PosterFooter year={reactionYear} reactors={reactors} />}
         </Box>
      </ButtonBase>
   );
});

// Метка «нет таймкодов»: зачёркнутые часы справа вверху (видео включится с начала записи)
export function NoTimecodes() {
   return (
      <Box
         component="span"
         title="Нет таймкодов — видео включится с начала записи (впиши С и По в «Править»)"
         aria-label="Нет таймкодов"
         sx={{ position: "absolute", top: 6, right: 6, width: 22, height: 22, display: "grid", placeItems: "center", borderRadius: "6px", bgcolor: alpha("#09090B", 0.82), border: "1px solid rgba(255, 176, 32, 0.45)", color: "#ffb020", backdropFilter: "blur(8px)" }}
      >
         <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l2 2M9 2h6" />
            <path d="M3 3l18 18" />
         </svg>
      </Box>
   );
}

// Низ обложки: год реакции слева, число других реакций справа (наведи — кто именно)
function PosterFooter({ year, reactors }) {
   return (
      <Stack
         direction="row"
         sx={{ position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "space-between", px: 0.875, pt: 3, pb: 0.75, background: "linear-gradient(0deg, rgba(9,9,11,.85), rgba(9,9,11,0))", fontSize: 12, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.85), pointerEvents: "none" }}
      >
         <span title={year ? "Год реакции" : undefined}>{year}</span>
         {reactors.length > 0 && (
            <Box
               component="span"
               title={"Ещё реагировали: " + reactors.map((r) => r.streamer.name).join(", ") + (reactors.some((r) => r.sample) ? " (пример)" : "")}
               sx={{ display: "inline-flex", alignItems: "center", gap: "3px", px: "6px", height: 20, borderRadius: "6px", bgcolor: alpha("#09090B", 0.7), border: "1px solid rgba(255, 255, 255, 0.08)", pointerEvents: "auto" }}
            >
               <RiUserLine size={12} />
               {reactors.length}
            </Box>
         )}
      </Stack>
   );
}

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
/*
 * Что было на стриме — коротко, без многоточий: «Подкаст · Пацаны · Казино +2».
 * Части берутся из названия записи (как в «частях стрима»): у фильма/аниме — его название,
 * у остального — кусок без «Жмиль» и скобок. Не влезает — «+N», а не обрезанный текст.
 */
const summaries = new WeakMap();
export function streamSummary(stream, max = 46) {
   if (summaries.has(stream)) return summaries.get(stream);
   const Parser = typeof window !== "undefined" ? window.TitleParser : null;
   const labels = [];
   for (const segment of CatLinks.splitTitle(String(stream.title || "").replace(/\s*\(\d{2}\.\d{2}\.\d{4}\)\s*$/, ""))) {
      const item = Parser ? Parser.parse(segment)[0] : null;
      let label = item && item.name ? item.name : segment.replace(/\([^)]*\)/g, "").replace(/^жмиль\s+/i, "").trim();
      label = label.replace(/\s+/g, " ").replace(/\s*[,;|]\s*$/, "");
      if (!label) continue;
      label = label.charAt(0).toUpperCase() + label.slice(1);
      if (!labels.some((l) => l.toLowerCase() === label.toLowerCase())) labels.push(label);
   }
   let text = "";
   let shown = 0;
   for (const label of labels) {
      const next = text ? text + " · " + label : label;
      if (shown > 0 && next.length > max) break;
      text = next;
      shown++;
   }
   const result = { text, more: labels.length - shown, labels };
   summaries.set(stream, result);
   return result;
}

// Запись: на обложке — что там было, списком сверху справа (всё, без «+1»), внизу справа — год;
// под обложкой — дата (2022-12-23) и длительность. Без тегов
export const StreamTile = memo(function StreamTile({ stream, href, position, meta, width = { xs: 260, sm: 300, md: 320 }, onClick, active = false }) {
   const progress = position && stream.duration ? Math.min(100, Math.round((position / stream.duration) * 100)) : 0;
   const summary = streamSummary(stream);
   const year = String(stream.date || "").slice(0, 4);
   return (
      <Box
         component="a"
         href={href}
         onClick={onClick}
         data-card
         aria-expanded={onClick ? active : undefined}
         aria-label={stream.shortTitle || stream.title}
         title={stream.title}
         sx={{
            width,
            flex: "none",
            display: "block",
            color: "inherit",
            textDecoration: "none",
            position: "relative",
            "&:focus-visible .thumb": { outline: "3px solid", outlineColor: "primary.main" },
            ...(active && activeMark),
         }}
      >
         <Box
            className="thumb"
            sx={{
               position: "relative",
               aspectRatio: "16 / 9",
               borderRadius: `${radius.md}`,
               overflow: "hidden",
               bgcolor: color.cover,
               transition: "transform .5s",
               "@media (hover: hover)": { "a:hover &": { transform: "scale(1.02)" } },
            }}
         >
            {stream.image && <Box component="img" src={stream.image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.visibility = "hidden")} sx={{ width: 1, height: 1, objectFit: "cover" }} />}
            {stream.platform === "youtube" && (
               <Box sx={{ position: "absolute", left: 6, top: 6, px: "6px", py: "1px", borderRadius: `${radius.xs}`, bgcolor: "#FF0033", fontSize: 11, fontWeight: 600 }}>YouTube</Box>
            )}
            {/* Что на стриме — списком сверху справа, всё (без «+1»); не влезло — обрезается краем обложки */}
            <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(225deg, rgba(9,9,11,.7), rgba(9,9,11,.15) 55%, transparent 75%), linear-gradient(0deg, rgba(9,9,11,.6), transparent 35%)", pointerEvents: "none" }} />
            {summary.labels.length > 0 && (
               <Stack component="ul" sx={{ position: "absolute", top: 6, right: 6, bottom: 34, left: "22%", m: 0, p: 0, listStyle: "none", alignItems: "flex-end", gap: "3px", overflow: "hidden" }}>
                  {summary.labels.map((label) => (
                     <Box
                        component="li"
                        key={label}
                        sx={{ maxWidth: 1, px: "7px", py: "2px", borderRadius: "6px", bgcolor: alpha("#09090B", 0.72), border: "1px solid rgba(255, 255, 255, 0.08)", backdropFilter: "blur(6px)", fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: "none" }}
                     >
                        {label}
                     </Box>
                  ))}
               </Stack>
            )}
            {/* Год — внизу справа */}
            {year && (
               <Box sx={{ position: "absolute", right: 6, bottom: progress ? 10 : 8, px: "7px", py: "2px", borderRadius: "6px", bgcolor: alpha("#09090B", 0.72), border: "1px solid rgba(255, 255, 255, 0.08)", fontSize: 12.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                  {year}
               </Box>
            )}
            {progress > 0 && (
               <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, bgcolor: alpha("#fff", 0.2) }}>
                  <Box sx={{ width: `${progress}%`, height: 1, bgcolor: "primary.main" }} />
               </Box>
            )}
         </Box>
         <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.75, fontVariantNumeric: "tabular-nums" }}>
            {meta || [stream.date ? formatStreamDate(stream.date) : "", stream.duration > 0 ? formatTileDuration(stream.duration) : ""].filter(Boolean).join(" · ")}
         </Typography>
      </Box>
   );
});

// Дата записи — как везде на сайте: «2026-01-06»
const formatStreamDate = (date) => formatDate(date);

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
   heavy: { k: 0.74, sx: { fontWeight: 600, textTransform: "uppercase", letterSpacing: "-1px" } },
   gothic: { k: 0.56, sx: { fontFamily: '"Times New Roman", Times, serif', fontStyle: "italic", fontWeight: 700, letterSpacing: "-1px" } },
   condensed: { k: 0.42, max: 46, sx: { fontFamily: font.display, textTransform: "uppercase", letterSpacing: "1px" } },
   college: { k: 0.8, sx: { fontFamily: font.mono, textTransform: "uppercase", WebkitTextStroke: "1px #fff" } },
   outline: { k: 0.74, sx: { fontWeight: 600, textTransform: "uppercase", color: "transparent", WebkitTextStroke: "1.5px #fff" } },
   vcr: { k: 0.8, sx: { fontFamily: font.mono, textTransform: "uppercase" } },
   serif: { k: 0.86, sx: { fontFamily: '"Times New Roman", Times, serif', fontWeight: 700, textTransform: "uppercase", letterSpacing: "2px" } },
   thin: { k: 0.9, sx: { fontWeight: 300, textTransform: "uppercase", letterSpacing: "4px" } },
   horror: { k: 0.42, max: 48, sx: { fontFamily: font.display, textTransform: "uppercase", color: color.red, transform: "skewY(-6deg)" } },
   anime: { k: 0.76, sx: { fontWeight: 600, textTransform: "uppercase", fontStyle: "italic", "&::after": { content: '"アニメ"', display: "block", fontSize: "0.32em", color: color.red, letterSpacing: "0.4em", mt: 0.5 } } },
};

export function GenreTile({ name, count, index = 0, active, onClick, size = { xs: 156, md: 220 } }) {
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
         <Box component="span" sx={{ lineHeight: 0.95, fontSize: `min(${(style.max || 34) * 1.3}px, calc((100cqi - 24px) / (${longest} * ${style.k})))`, ...style.sx }}>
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

// Плейлист: квадратная обложка 1:1 (или буква), название, сколько записей — ссылка на /p/<плейлист>
export function PlaylistTile({ name, cover, count: total, href, width = { xs: 120, md: 150 } }) {
   return (
      <Box component="a" href={href} data-card sx={{ width, flex: "none", display: "flex", flexDirection: "column", gap: 0.75, color: "inherit", textDecoration: "none", "&:hover .cover, &:focus-visible .cover": { transform: "scale(1.03)", boxShadow: "0 0 0 2px #fff" } }}>
         <Box
            className="cover"
            sx={{
               position: "relative",
               aspectRatio: "1 / 1",
               borderRadius: `${radius.md}`,
               overflow: "hidden",
               bgcolor: color.surface,
               display: "grid",
               placeItems: "center",
               fontFamily: font.display,
               fontSize: 56,
               color: alpha("#fff", 0.55),
               transition: "transform .3s, box-shadow .3s",
            }}
         >
            {String(name).charAt(0)}
            {cover && <Box component="img" src={cover} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />}
         </Box>
         <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2 }}>{name}</Typography>
         {total !== undefined && <Typography sx={{ mt: -0.5, color: color.muted, fontSize: 13 }}>{total}</Typography>}
      </Box>
   );
}

// Персона: кружок с фото (или буквой), имя и сколько записей
export function PersonChip({ name, avatar, count, active, onClick }) {
   return (
      <ButtonBase onClick={onClick} aria-pressed={active} sx={{ flex: "none", width: 88, flexDirection: "column", gap: 0.75, borderRadius: `${radius.md}`, p: 0.5, color: "inherit" }}>
         <Avatar src={publicUrl(avatar) || undefined} alt="" sx={{ width: 72, height: 72, bgcolor: color.surface, color: color.textSoft, fontSize: 28, fontWeight: 700, outline: active ? "3px solid" : "none", outlineColor: "primary.main", outlineOffset: 2 }}>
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
         src={streamer && streamer.avatar ? publicUrl(streamer.avatar) : undefined}
         alt={streamer ? streamer.name : ""}
         slotProps={{ img: { referrerPolicy: "no-referrer", loading: "lazy" } }}
         sx={{ width: size, height: size, bgcolor: (streamer && streamer.color) || "primary.main", color: streamer && streamer.color ? "#fff" : "primary.contrastText", fontWeight: 600, fontSize: size * 0.42, ...sx }}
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
export function Row({ title, count, href, children, id, gap = 1.5, panel }) {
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
         {/* Блок фильма или записи — прямо под этим рядом (место под треугольник выбранной карточки уже есть) */}
         <Presence sx={{ px: "var(--page-pad)", mt: 0.5 }}>{panel}</Presence>
      </Box>
   );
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
   const source = RATING_SOURCES[kind];
   return (
      <Stack
         direction="row"
         title={source ? source.title : "Оценка стримера"}
         sx={{
            alignItems: "center",
            gap: small ? 0.5 : 0.75,
            px: small ? 0.75 : 1,
            height: small ? 24 : 32,
            border: "2px solid",
            borderColor: source ? source.color : "primary.main",
            borderRadius: `${radius.md}`,
            bgcolor: "rgba(0,0,0,0.35)",
            fontWeight: 600,
            fontSize: small ? 13 : 18,
            lineHeight: 1,
            flex: "none",
            ...sx,
         }}
      >
         {source ? (
            <Box component="span" sx={{ color: source.color, fontSize: small ? 11 : 13 }}>
               {source.label}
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
