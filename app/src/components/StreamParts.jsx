/*
 * Части стрима: «Жмиль Подкаст (СВО), м/ф Рататуй, м/ф Дикий Робот, игра Мафия 2» →
 *   ⏱ 0:00 Жмиль Подкаст (СВО) · Плейлист
 *   ⏱ 1:12:05 Рататуй · Мульт
 *   ·  Дикий Робот · Мульт
 *   ⏱ 3:40:00 Мафия 2 · Игра
 * Время — из таймкодов описания (если там есть похожая строка): нажал — плеер перематывает.
 * Название — ссылка на фильм, игру или плейлист (onOpenTitle — открыть тайтл блоком тут же).
 * Логика общая с lite: CatLinks.streamParts (lite/js/links.js).
 */
import { useMemo } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { font, radius, typeLabel } from "../kit";
import CatLinks from "../lib/links.js";
import TitleParser from "../lib/parser.js";
import { titleHref, playlistHref } from "../lib/router.js";
import { formatTime } from "../lib/format.js";

// compact — строкой плашек «1:12:05 Рататуй · Мульт» (в карточке записи, под названием)
export default function StreamParts({ stream, data, scope = "", playlists = [], tagRules = [], chapters = [], onSeek, onOpenTitle, compact = false, sx }) {
   const parts = useMemo(
      () =>
         CatLinks.streamParts(stream, {
            Parser: TitleParser,
            titles: (data && data.titlesByStream.get(stream.id)) || [],
            playlists,
            chapters,
            tagRules,
            cleanTitle: () => stream.shortTitle || stream.title,
         }),
      [stream, data, playlists, chapters, tagRules]
   );
   if (!parts.some((p) => p.title || p.playlist || p.time !== null)) return null;

   if (compact) {
      return (
         <Box sx={sx}>
            <Typography component="div" sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.55), mb: 0.75 }}>
               На стриме · {parts.length}
            </Typography>
            <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap", maxHeight: 72, overflow: "hidden" }}>
               {parts.map((part, i) => {
                  const kind = part.title ? typeLabel[part.title.type] || "" : part.playlist ? "Плейлист" : "";
                  return (
                     <ButtonBase
                        key={i}
                        onClick={() => {
                           if (part.title && onOpenTitle) onOpenTitle(part.title.key);
                           else if (part.time !== null && onSeek) onSeek(part.time);
                        }}
                        title={[part.label, kind].filter(Boolean).join(" · ")}
                        sx={{ flex: "none", maxWidth: 1, gap: 0.75, height: 32, px: 1, borderRadius: "var(--r-xs)", fontSize: 13, fontWeight: 600, bgcolor: alpha("#fff", 0.1), "&:hover": { bgcolor: alpha("#fff", 0.18) } }}
                     >
                        {part.time !== null && (
                           <Box
                              component="span"
                              role="button"
                              onClick={(e) => {
                                 if (!onSeek) return;
                                 e.stopPropagation();
                                 onSeek(part.time);
                              }}
                              sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 700, color: alpha("#fff", 0.7), fontSize: 12 }}
                           >
                              {formatTime(part.time)}
                           </Box>
                        )}
                        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                           {part.label}
                        </Box>
                        {kind && (
                           <Box component="span" sx={{ color: alpha("#fff", 0.5), fontWeight: 500, fontSize: 12 }}>
                              {kind}
                           </Box>
                        )}
                     </ButtonBase>
                  );
               })}
            </Stack>
         </Box>
      );
   }

   return (
      <Box sx={sx}>
         <Typography variant="overline" component="div" sx={{ color: "text.secondary", fontWeight: 700, lineHeight: 2, px: 0.75 }}>
            Части стрима
         </Typography>
         <Stack component="ol" sx={{ m: 0, p: 0, listStyle: "none", gap: 0.25 }}>
            {parts.map((part, i) => {
               const href = part.title ? titleHref(scope, part.title, part.episode) : part.playlist ? playlistHref(scope, part.playlist.slug) : "";
               const kind = part.title ? typeLabel[part.title.type] || "" : part.playlist ? "Плейлист" : "";
               return (
                  <Stack
                     key={i}
                     component="li"
                     direction="row"
                     sx={{ alignItems: "baseline", gap: 1.25, px: 0.75, py: 0.6, borderRadius: `${radius.sm}`, "&:hover": { bgcolor: alpha("#fff", 0.05) } }}
                  >
                     {part.time !== null ? (
                        <ButtonBase onClick={() => onSeek && onSeek(part.time)} sx={{ flex: "none", minWidth: 64, justifyContent: "flex-start", fontVariantNumeric: "tabular-nums", fontWeight: 700, fontSize: 14, color: alpha("#fff", 0.75) }}>
                           {formatTime(part.time)}
                        </ButtonBase>
                     ) : (
                        <Box component="span" aria-hidden="true" sx={{ flex: "none", minWidth: 64, color: alpha("#fff", 0.25) }}>
                           ·
                        </Box>
                     )}
                     {href ? (
                        <Box
                           component="a"
                           href={href}
                           onClick={(e) => {
                              if (!part.title || !onOpenTitle || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                              e.preventDefault();
                              onOpenTitle(part.title.key);
                           }}
                           sx={{ flex: 1, minWidth: 0, color: "inherit", fontWeight: 500, textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
                           className="clamp-2"
                        >
                           {part.label}
                        </Box>
                     ) : (
                        <Box component="span" sx={{ flex: 1, minWidth: 0, fontWeight: 500 }} className="clamp-2">
                           {part.label}
                        </Box>
                     )}
                     {kind && (
                        <Box component="span" sx={{ flex: "none", color: "text.secondary", fontSize: 12 }}>
                           {kind}
                        </Box>
                     )}
                  </Stack>
               );
            })}
         </Stack>
      </Box>
   );
}
