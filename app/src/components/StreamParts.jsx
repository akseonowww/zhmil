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

export default function StreamParts({ stream, data, scope = "", playlists = [], tagRules = [], chapters = [], onSeek, onOpenTitle, sx }) {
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
                     sx={{ alignItems: "baseline", gap: 1.25, px: 0.75, py: 0.6, borderRadius: `${radius.sm}px`, "&:hover": { bgcolor: alpha("#fff", 0.05) } }}
                  >
                     {part.time !== null ? (
                        <ButtonBase onClick={() => onSeek && onSeek(part.time)} sx={{ flex: "none", minWidth: 64, justifyContent: "flex-start", fontFamily: font.mono, fontSize: 14, color: "primary.main" }}>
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
