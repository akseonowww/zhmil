/*
 * Страница записи: плеер, части стрима (фильмы, игры, плейлисты — со временем и ссылками),
 * таймкоды из описания, свои отметки, что смотрели на стриме, соседние записи.
 * Адрес /app/cat/@Жмиль/s/<id>?t=23m40s — открыть с нужного момента (t=1420 — то же самое).
 */
import { lazy, Suspense, useMemo, useRef, useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import { alpha } from "@mui/material/styles";
import VideoPlayer, { watchUrl } from "../components/VideoPlayer.jsx";
import { Loader as PageLoader, EmptyState, ColoredTitle, Row, PosterTile, StreamTile } from "../kit";
import { useStore, KEYS, savePosition, rememberOpened, updateStore } from "../lib/store.js";
import { navigate, catHref, streamHref, titleHref } from "../lib/router.js";
import { usePlaylists } from "../lib/data.js";
import StreamParts from "../components/StreamParts.jsx";
import { formatDate, formatDuration, formatTime, parseTimestampLines } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";
import { RiExternalLinkLine, RiPushpinLine, RiShareLine, RiDeleteBinLine, RiArrowLeftSLine, RiArrowRightSLine, RiTimeLine } from "../lib/icons.js";

// Тайтл со стрима открывается блоком прямо под обложками
const TitlePanel = lazy(() => import("../components/TitlePanel.jsx"));

export default function Watch({ streamer, streamers, data, route, scope = "" }) {
   const root = useRef(null);
   const player = useRef(null);
   const current = useRef(0);
   const positions = useStore(KEYS.watch);
   const marks = useStore(KEYS.marks);
   const statuses = useStore(KEYS.status);
   const [toast, setToast] = useState("");
   const [openTitleKey, setOpenTitleKey] = useState("");
   const { playlists, tagRules } = usePlaylists();

   const stream = data ? data.streamById.get(route.param) : null;
   const at = (route.cat && route.cat.time) || null;
   const index = data && stream ? data.streams.indexOf(stream) : -1;

   useEffect(() => {
      if (stream) rememberOpened(stream.id);
      current.current = 0;
   }, [stream]);
   useEffect(() => setOpenTitleKey(""), [route.param]);

   useGSAP(() => stream && reveal("[data-reveal]", { y: 16 }), { scope: root, dependencies: [stream && stream.id] });

   const lines = useMemo(() => parseTimestampLines(stream && stream.description), [stream]);
   const chapters = lines.filter((l) => l.seconds !== undefined && (!stream.duration || l.seconds <= stream.duration));
   const text = lines.filter((l) => l.text).map((l) => l.text).join("\n");
   const myMarks = (stream && marks[stream.id]) || [];
   const titles = (stream && data.titlesByStream.get(stream.id)) || [];

   const related = useMemo(() => {
      if (!stream || !data) return [];
      const tags = new Set(stream.tags);
      return data.streams
         .filter((s) => s.id !== stream.id && s.tags.some((t) => tags.has(t)))
         .slice(0, 14);
   }, [stream, data]);

   if (!data) return <PageLoader />;
   if (!stream) {
      return (
         <EmptyState title="Запись не найдена">
            <Button href={catHref(scope, { kind: "records" })}>Все записи</Button>
         </EmptyState>
      );
   }

   const saved = positions[stream.id] || 0;
   const start = at ?? (saved > 30 && saved < stream.duration - 60 ? saved : 0);

   const seek = (seconds) => {
      if (player.current) player.current.seek(seconds);
      window.scrollTo({ top: 0, behavior: "smooth" });
   };

   const addMark = () => {
      const t = Math.floor(current.current);
      updateStore(KEYS.marks, (all) => ({ ...all, [stream.id]: [...(all[stream.id] || []), { t, label: "" }].sort((a, b) => a.t - b.t) }));
      setToast(`Отметил ${formatTime(t)}`);
   };

   const share = async () => {
      const url = location.origin + streamHref(scope, stream.id, Math.floor(current.current) || null);
      try {
         if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: stream.shortTitle, url });
         else {
            await navigator.clipboard.writeText(url);
            setToast("Ссылка на этот момент скопирована");
         }
      } catch {
         // пользователь закрыл окно «поделиться»
      }
   };

   const prev = data.streams[index + 1];
   const next = data.streams[index - 1];

   return (
      <Box ref={root} sx={{ pt: { xs: 0, md: 3 }, pb: 6 }}>
         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) 380px" }, gap: { xs: 2, lg: 3 }, px: { xs: 0, md: "var(--page-pad)" } }}>
            {/* ---------- плеер и описание ---------- */}
            <Box sx={{ minWidth: 0 }}>
               <VideoPlayer
                  ref={player}
                  stream={stream}
                  start={start}
                  onTime={(t) => {
                     current.current = t;
                     if (t > 5) savePosition(stream.id, t);
                  }}
                  onEnded={() => next && navigate(streamHref(scope, next.id))}
                  sx={{ aspectRatio: "16 / 9", borderRadius: { xs: 0, md: "16px" }, position: { xs: "sticky", md: "relative" }, top: { xs: "var(--header-h)", md: "auto" }, zIndex: 5 }}
               />

               <Box sx={{ px: { xs: "var(--page-pad)", md: 0 }, mt: 2 }}>
                  <Typography data-reveal variant="h4" component="h1" sx={{ fontSize: { xs: 20, md: 28 }, lineHeight: 1.25 }}>
                     <ColoredTitle text={stream.shortTitle} />
                  </Typography>
                  <Stack data-reveal direction="row" sx={{ flexWrap: "wrap", gap: 1, mt: 1, color: "text.secondary", fontSize: 14, alignItems: "center" }}>
                     {stream.date && <span>{formatDate(stream.date)}</span>}
                     {stream.duration > 0 && <span>· {formatDuration(stream.duration)}</span>}
                     <span>· {stream.platform === "youtube" ? "YouTube" : "VK Видео"}</span>
                     {saved > 30 && <span>· остановился на {formatTime(saved)}</span>}
                  </Stack>

                  {stream.tags.length > 0 && (
                     <Stack data-reveal direction="row" sx={{ gap: 0.75, flexWrap: "wrap", mt: 1.5 }}>
                        {stream.tags.map((t) => (
                           <Chip key={t} label={t} size="small" component="a" clickable href={catHref(scope, { kind: "records", tag: t.toLowerCase() })} />
                        ))}
                     </Stack>
                  )}

                  <StreamParts
                     stream={stream}
                     data={data}
                     scope={scope}
                     playlists={playlists}
                     tagRules={tagRules}
                     chapters={chapters}
                     onSeek={seek}
                     onOpenTitle={(key) => setOpenTitleKey(key)}
                     sx={{ mt: 3, p: 1, borderRadius: "16px", bgcolor: alpha("#fff", 0.04) }}
                  />

                  {titles.length > 0 && (
                     <Box data-reveal sx={{ mt: 3 }}>
                        <Typography variant="h6" sx={{ mb: 1.5 }}>
                           Смотрели на этом стриме
                        </Typography>
                        <Stack direction="row" sx={{ gap: 1.5, overflowX: "auto", pb: 1 }}>
                           {titles.map((t) => (
                              <PosterTile
                                 key={t.key}
                                 title={t}
                                 letter={streamer.ratingLetter}
                                 status={statuses["title:" + t.key]}
                                 width={{ xs: 110, md: 130 }}
                                 active={openTitleKey === t.key}
                                 href={titleHref(scope, t)}
                                 onClick={(e) => {
                                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                                    e.preventDefault();
                                    setOpenTitleKey(openTitleKey === t.key ? "" : t.key);
                                 }}
                              />
                           ))}
                        </Stack>
                        {openTitleKey && titles.some((t) => t.key === openTitleKey) && (
                           <Box sx={{ mt: 2 }}>
                              <Suspense fallback={<PageLoader sx={{ minHeight: 240 }} />}>
                                 <TitlePanel titleKey={openTitleKey} data={data} streamer={streamer} streamers={streamers} onClose={() => setOpenTitleKey("")} />
                              </Suspense>
                           </Box>
                        )}
                     </Box>
                  )}

                  {text && (
                     <Typography data-reveal sx={{ mt: 3, color: "text.secondary", whiteSpace: "pre-line", lineHeight: 1.6 }}>
                        {text}
                     </Typography>
                  )}
               </Box>
            </Box>

            {/* ---------- боковая колонка ---------- */}
            <Stack sx={{ gap: 2, px: { xs: "var(--page-pad)", md: 0 } }}>
               <Stack data-reveal direction="row" sx={{ gap: 1 }}>
                  <Button variant="contained" startIcon={<RiPushpinLine size={18} />} onClick={addMark} sx={{ flex: 1 }}>
                     Отметить момент
                  </Button>
                  <IconButton aria-label="Поделиться моментом" onClick={share} sx={{ bgcolor: alpha("#fff", 0.08) }}>
                     <RiShareLine size={20} />
                  </IconButton>
                  <IconButton aria-label="Открыть на площадке" href={watchUrl(stream)} target="_blank" rel="noopener" sx={{ bgcolor: alpha("#fff", 0.08) }}>
                     <RiExternalLinkLine size={20} />
                  </IconButton>
               </Stack>

               {(chapters.length > 0 || myMarks.length > 0) && (
                  <Box data-reveal sx={{ p: 1.5, borderRadius: "16px", bgcolor: alpha("#fff", 0.04) }}>
                     {chapters.length > 0 && (
                        <>
                           <Typography variant="overline" sx={{ color: "text.secondary", fontWeight: 700, px: 1 }}>
                              Таймкоды
                           </Typography>
                           {chapters.map((c, i) => (
                              <TimeButton key={i} seconds={c.seconds} label={c.label || "Перейти"} onClick={() => seek(c.seconds)} />
                           ))}
                        </>
                     )}
                     {myMarks.length > 0 && (
                        <>
                           <Typography variant="overline" sx={{ color: "text.secondary", fontWeight: 700, px: 1, display: "block", mt: chapters.length ? 1 : 0 }}>
                              Мои отметки
                           </Typography>
                           {myMarks.map((m, i) => (
                              <TimeButton
                                 key={m.t + "-" + i}
                                 seconds={m.t}
                                 label={m.label || "Моя отметка"}
                                 onClick={() => seek(m.t)}
                                 onDelete={() => updateStore(KEYS.marks, (all) => ({ ...all, [stream.id]: (all[stream.id] || []).filter((_, j) => j !== i) }))}
                              />
                           ))}
                        </>
                     )}
                  </Box>
               )}

               <Typography data-reveal sx={{ fontSize: 13, color: "text.secondary", px: 0.5 }}>
                  Плеер пишет «Видео недоступно»? Площадка не даёт встроить эту запись — открой её по кнопке ↗.
               </Typography>

               <Stack data-reveal direction="row" sx={{ gap: 1 }}>
                  <Button disabled={!prev} href={prev ? streamHref(scope, prev.id) : undefined} startIcon={<RiArrowLeftSLine />} sx={{ flex: 1, bgcolor: alpha("#fff", 0.05) }}>
                     Раньше
                  </Button>
                  <Button disabled={!next} href={next ? streamHref(scope, next.id) : undefined} endIcon={<RiArrowRightSLine />} sx={{ flex: 1, bgcolor: alpha("#fff", 0.05) }}>
                     Позже
                  </Button>
               </Stack>
            </Stack>
         </Box>

         {related.length > 0 && (
            <Box sx={{ mt: 5 }}>
               <Row title="Похожие записи">
                  {related.map((s) => (
                     <StreamTile key={s.id} stream={s} href={streamHref(scope, s.id)} position={positions[s.id]} meta={formatDate(s.date)} />
                  ))}
               </Row>
            </Box>
         )}

         <Snackbar open={Boolean(toast)} autoHideDuration={2500} onClose={() => setToast("")} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ mb: "var(--bottom-nav-h)" }} />
      </Box>
   );
}

function TimeButton({ seconds, label, onClick, onDelete }) {
   return (
      <Stack direction="row" sx={{ alignItems: "center", borderRadius: "10px", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}>
         <Box
            component="button"
            onClick={onClick}
            sx={{ flex: 1, display: "flex", gap: 1.5, alignItems: "center", p: 1, border: 0, bgcolor: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
         >
            <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, color: "primary.main", fontWeight: 700, fontVariantNumeric: "tabular-nums", minWidth: 72 }}>
               <RiTimeLine size={14} /> {formatTime(seconds)}
            </Stack>
            <Typography sx={{ fontSize: 14 }}>{label}</Typography>
         </Box>
         {onDelete && (
            <IconButton aria-label="Удалить отметку" size="small" onClick={onDelete}>
               <RiDeleteBinLine size={16} />
            </IconButton>
         )}
      </Stack>
   );
}

