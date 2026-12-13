/*
 * Кусок дошёл до конца (колонка «По» или конец главы в таймкодах) — видео на паузе, поверх экран «что дальше»:
 *   слева — «Реакция на «Сплит» закончилась», что дальше на этом стриме (2–3 главы со временем)
 *           и «▶ Смотреть стрим дальше»;
 *   справа — «Посмотреть ещё»: наши рекомендации — похожие тайтлы из каталога (жанры, есть таймкоды, оценка).
 * Работает и в карточке, и на весь экран. ✕ — просто закрыть (видео остаётся на паузе).
 *
 *   <EndCard title piece data streamer onContinue onOpen onClose mobile />
 */
import { useMemo } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { alpha } from "@mui/material/styles";
import { Rating } from "../kit";
import { formatTime, parseTimestampLines, TYPE_LABELS } from "../lib/format.js";
import { RiPlayFill, RiCloseLine } from "../lib/icons.js";

// Что дальше на записи после секунды end: главы сборщика VK, иначе таймкоды из описания, иначе другие тайтлы этой записи
export function nextOnStream(stream, end, data, limit = 3) {
   if (!stream) return [];
   const after = Math.max(0, (end || 0) - 5);
   const chapters = Array.isArray(stream.chapters) ? stream.chapters.filter((c) => Number(c[0]) >= after).map((c) => ({ at: Number(c[0]), name: c[2] })) : [];
   if (chapters.length) return chapters.slice(0, limit);
   const lines = parseTimestampLines(stream.description).filter((l) => l.seconds !== undefined && l.seconds >= after && l.label);
   if (lines.length) return lines.slice(0, limit).map((l) => ({ at: l.seconds, name: l.label }));
   const titles = (data && data.titlesByStream && data.titlesByStream.get(stream.id)) || [];
   return titles
      .flatMap((t) => t.watch.filter((w) => w.stream.id === stream.id && w.start >= after).map((w) => ({ at: w.start, name: `${TYPE_LABELS[t.type] || ""} ${t.title}`.trim() })))
      .sort((a, b) => a.at - b.at)
      .slice(0, limit);
}

// Наши рекомендации к тайтлу: общие жанры, тот же вид (кино / сериалы), есть таймкоды и постер, выше оценка
export function similarTitles(data, title, limit = 4) {
   if (!data || !title) return [];
   const genres = new Set(title.genres || []);
   const family = (t) => (t === "film" || t === "cartoon" ? "film" : t === "game" ? "game" : t === "video" ? "video" : "series");
   const mine = family(title.type);
   return data.titles
      .filter((t) => t.key !== title.key && t.watch.length && t.poster && family(t.type) === mine)
      .map((t) => {
         const common = (t.genres || []).filter((g) => genres.has(g)).length;
         const timed = t.watch.some((w) => w.start || w.end) ? 1.5 : 0;
         const rating = Number(String(t.rating || 0).replace(",", ".")) || 0;
         const own = t.zhmilRating != null ? Number(t.zhmilRating) / 4 : 0;
         return { t, score: common * 3 + timed + rating / 3 + own };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.t);
}

export default function EndCard({ title, piece, data, onContinue, onOpen, onClose, mobile }) {
   const next = useMemo(() => nextOnStream(piece && piece.stream, piece && piece.end, data), [piece, data]);
   const picks = useMemo(() => similarTitles(data, title, mobile ? 6 : 4), [data, title, mobile]);
   return (
      <Box
         role="dialog"
         aria-label="Что дальше"
         sx={{
            position: "absolute",
            inset: 0,
            zIndex: 7,
            display: "flex",
            alignItems: mobile ? "flex-start" : "center",
            px: mobile ? 2 : "var(--page-pad)",
            py: mobile ? 2 : 4,
            overflowY: "auto",
            color: "#fff",
            background: "linear-gradient(90deg, rgba(0,0,0,.92) 0%, rgba(0,0,0,.78) 45%, rgba(0,0,0,.6) 100%)",
            backdropFilter: "blur(6px)",
            animation: "end-in .5s ease both",
            "@keyframes end-in": { from: { opacity: 0 } },
         }}
      >
         <IconButton aria-label="Закрыть" onClick={onClose} sx={{ position: "absolute", top: 12, right: 12, color: "#fff", bgcolor: alpha("#fff", 0.08), "&:hover": { bgcolor: alpha("#fff", 0.16) } }}>
            <RiCloseLine size={24} />
         </IconButton>
         <Stack direction={mobile ? "column" : "row"} sx={{ width: 1, gap: mobile ? 3 : 6, alignItems: mobile ? "stretch" : "center" }}>
            {/* Дальше на стриме */}
            <Box sx={{ flex: mobile ? "none" : "0 1 440px", minWidth: 0 }}>
               <Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: alpha("#fff", 0.6) }}>Реакция закончилась</Typography>
               <Typography sx={{ mt: 0.75, fontSize: mobile ? 26 : 34, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.01em" }} className="clamp-2">
                  {title.title}
               </Typography>
               {next.length > 0 && (
                  <Box sx={{ mt: 2.5 }}>
                     <Typography sx={{ fontSize: 13, fontWeight: 700, color: alpha("#fff", 0.6), mb: 1 }}>Дальше на стриме</Typography>
                     <Stack sx={{ gap: 0.75 }}>
                        {next.map((c, i) => (
                           <Stack key={c.at + ":" + i} direction="row" sx={{ gap: 1.5, alignItems: "baseline", fontSize: 15, opacity: i ? 0.65 : 1 }}>
                              <Box component="span" sx={{ flex: "none", width: 64, fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.6) }}>
                                 {formatTime(c.at)}
                              </Box>
                              <Box component="span" sx={{ fontWeight: i ? 500 : 700 }} className="clamp-1">
                                 {c.name}
                              </Box>
                           </Stack>
                        ))}
                     </Stack>
                  </Box>
               )}
               <Button variant="contained" size="large" startIcon={<RiPlayFill />} onClick={onContinue} sx={{ mt: 3, height: 52, px: 3, fontSize: 16, fontWeight: 700 }}>
                  Смотреть стрим дальше
               </Button>
            </Box>

            {/* Наши рекомендации */}
            {picks.length > 0 && (
               <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: alpha("#fff", 0.6), mb: 1.5 }}>Посмотреть ещё</Typography>
                  <Stack direction="row" sx={{ gap: 1.5, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, pt: 1, pb: 1, px: "4px", mx: "-4px", mt: -1 }}>
                     {picks.map((t) => (
                        <ButtonBase
                           key={t.key}
                           onClick={() => onOpen(t)}
                           aria-label={`Смотреть «${t.title}»`}
                           sx={{ flex: "none", width: mobile ? 120 : "clamp(120px, 11vw, 170px)", flexDirection: "column", alignItems: "stretch", textAlign: "left", borderRadius: "var(--r-md)", "&:hover .end-cover": { transform: "translateY(-3px)", outline: "2px solid", outlineColor: "primary.main" } }}
                        >
                           <Box className="end-cover" sx={{ position: "relative", aspectRatio: "2 / 3", borderRadius: "var(--r-md)", overflow: "hidden", bgcolor: "#1b1b20", transition: "transform .25s" }}>
                              <Box component="img" src={t.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />
                              <Box sx={{ position: "absolute", top: 6, left: 6 }}>
                                 <Rating kind={t.ratingFrom || "kp"} value={t.rating} />
                              </Box>
                           </Box>
                           <Typography sx={{ mt: 0.75, fontSize: 14, fontWeight: 600, lineHeight: 1.2 }} className="clamp-2">
                              {t.title}
                           </Typography>
                           <Typography sx={{ fontSize: 12, color: alpha("#fff", 0.55) }} className="clamp-1">
                              {[t.year, (t.genres || [])[0]].filter(Boolean).join(" · ")}
                           </Typography>
                        </ButtonBase>
                     ))}
                  </Stack>
               </Box>
            )}
         </Stack>
      </Box>
   );
}
