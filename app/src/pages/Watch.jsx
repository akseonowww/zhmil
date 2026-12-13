/*
 * Страница видео — кинотеатр + YouTube:
 *   слева плеер (за ним мягкое свечение кадра, как «фоновое освещение» YouTube), название, дата и длительность,
 *   «▶ 3 тайтла · 2 источника», кнопки-пилюли (Сохранить / в хронологию, Отметить момент, Поделиться,
 *   Кинотеатр, на площадку), «Что смотрели» — куски записи со временем, «Где смотреть» — источники,
 *   части стрима и таймкоды;
 *   справа лента как на YouTube: очередь хронологии (если пришли из неё), «Дальше» с автовоспроизведением,
 *   чипсы «Все · Этот тайтл · Франшиза · Похожие · Свежие» и рекомендации (lib/catalog.js → recommend).
 * Кинотеатр (кнопка или клавиша T) — плеер на всю ширину, лента уходит под него. Запоминается.
 * Прокрутил вниз — видео в мини-плеере справа внизу (MiniDock); «Поверх окон» (или P) — плеер поверх всего (lib/pip.js).
 * Телефон: плеер прилипает сверху, ниже — описание и лента одной колонкой.
 *
 * Адрес /app/cat/@Жмиль/s/<id>?t=23m40s — с нужного момента; &list=chrono:<id> — играть хронологию по порядку
 * (у куска с концом — на его конце сразу следующий).
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "../components/VideoPlayer.jsx";
import MiniDock from "../components/MiniDock.jsx";
import { cardsOpen } from "../components/InlineShell.jsx";
import { openPip, closePip, usePip, willDock, reportPipTime, pipSourceGone } from "../lib/pip.js";
import SaveToList, { pill } from "../components/SaveToList.jsx";
import StreamParts from "../components/StreamParts.jsx";
import { Loader as PageLoader, EmptyState, ColoredTitle, MediaCounts, SourceChips, StreamerAvatar, Grain, color, font, typeLabel, streamSummary } from "../kit";
import { useStore, KEYS, savePosition, rememberOpened, updateStore } from "../lib/store.js";
import { navigate, catHref, watchHref, titleHref, chronoHref } from "../lib/router.js";
import { useCatalog, recommend, queueOf, watchUrl } from "../lib/catalog.js";
import { formatDate, formatDuration, formatTime, parseTimestampLines, count } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";
import { useHeroMode } from "../lib/ui.js";
import { DEV } from "../lib/dev.js";
import {
   RiExternalLinkLine,
   RiPushpinLine,
   RiShareLine,
   RiDeleteBinLine,
   RiTimeLine,
   RiTvLine,
   RiPlayFill,
   RiSkipForwardFill,
   RiRoadMapLine,
   RiArrowDownSLine,
   RiArrowUpSLine,
   RiPictureInPicture2Line,
   RiPictureInPictureExitLine,
} from "../lib/icons.js";

// Тайтл со стрима открывается блоком прямо под карточками
const TitlePanel = lazy(() => import("../components/TitlePanel.jsx"));

const THEATER_KEY = "zhmil.theater";
const AUTOPLAY_KEY = "zhmil.autoplay";
const readFlag = (key, fallback) => {
   try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v === "1";
   } catch {
      return fallback;
   }
};
const writeFlag = (key, on) => {
   try {
      localStorage.setItem(key, on ? "1" : "0");
   } catch {
      // без localStorage — до перезагрузки
   }
};

const FILTERS = [
   { id: "all", label: "Все" },
   { id: "title", label: "Этот тайтл" },
   { id: "franchise", label: "Франшиза и циклы" },
   { id: "tags", label: "Похожие" },
   { id: "fresh", label: "Свежие" },
];

export default function Watch({ streamer, streamers, data, route, scope = "", playlists = [] }) {
   const root = useRef(null);
   const player = useRef(null);
   const current = useRef(0);
   const positions = useStore(KEYS.watch);
   const marks = useStore(KEYS.marks);
   const history = useStore(KEYS.history);
   const [toast, setToast] = useState("");
   const [openTitleKey, setOpenTitleKey] = useState("");
   const [theater, setTheater] = useState(() => readFlag(THEATER_KEY, true));
   const [autoplay, setAutoplay] = useState(() => readFlag(AUTOPLAY_KEY, true));
   const [filter, setFilter] = useState("all");
   const [moreText, setMoreText] = useState(false);
   const [feedSize, setFeedSize] = useState(16);
   const [started, setStarted] = useState(false); // видео пошло — прокрутил вниз, и оно в мини-плеере справа внизу
   const cat = useCatalog(data, { playlists });
   useHeroMode(theater); // в кинотеатре шапка прозрачная над залом

   const stream = data ? data.streamById.get(route.param) : null;
   const at = (route.cat && route.cat.time) || null;
   const listId = route.query.get("list") || "";
   const queue = useMemo(() => (cat && stream ? queueOf(cat.allChronologies, listId, stream, at) : null), [cat, stream, listId, at]);
   const queueItem = queue && queue.index >= 0 ? queue.items[queue.index] : null;
   // Плеер поверх окон: эта запись там — здесь плеер на паузе
   const pip = usePip();
   const inPip = Boolean(pip.item && pip.item.source === "watch" && stream && pip.item.stream.id === stream.id);
   const shownId = useRef(null); // какая запись сейчас на странице (страница живёт, а запись в ней меняется)
   shownId.current = stream ? stream.id : null;
   const popOutRef = useRef(null); // для клавиши P; ниже, когда запись найдена, — popOut
   popOutRef.current = null;

   useEffect(() => {
      if (stream) rememberOpened(stream.id);
      current.current = 0;
      setStarted(false);
      // Ушли со страницы (или на другую запись), а iframe этой записи стоял в окне поверх — окно ставит свой плеер
      return () => pipSourceGone("watch");
   }, [stream]);
   useEffect(() => setOpenTitleKey(""), [route.param]);

   const toggleTheater = () => {
      setTheater((on) => {
         writeFlag(THEATER_KEY, !on);
         return !on;
      });
   };
   const toggleAutoplay = () => {
      writeFlag(AUTOPLAY_KEY, !autoplay);
      setAutoplay(!autoplay);
   };

   // T — кинотеатр, P — поверх окон (если открыта карточка тайтла — P её)
   useEffect(() => {
      const onKey = (e) => {
         if (/input|textarea|select/i.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
         if ((e.key === "t" || e.key === "е") && !inPip) toggleTheater(); // пока видео поверх окон — зал не перестраиваем
         if (e.code === "KeyP" && !e.repeat && !cardsOpen() && popOutRef.current) {
            e.preventDefault();
            popOutRef.current();
         }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   });

   useGSAP(() => stream && reveal("[data-reveal]", { y: 14, stagger: 0.03 }), { scope: root, dependencies: [stream && stream.id] });

   const lines = useMemo(() => parseTimestampLines(stream && stream.description), [stream]);
   const feed = useMemo(() => (stream && cat ? recommend(data, cat, stream, { history, filter }) : []), [data, cat, stream, filter]); // eslint-disable-line react-hooks/exhaustive-deps

   if (!data || !cat) return <PageLoader />;
   if (!stream) {
      return (
         <EmptyState title="Видео не найдено">
            <ButtonBase href={catHref(scope, { kind: DEV ? "records" : "catalog" })} sx={pill}>
               {DEV ? "Все видео" : "В каталог"}
            </ButtonBase>
         </EmptyState>
      );
   }

   const chapters = lines.filter((l) => l.seconds !== undefined && (!stream.duration || l.seconds <= stream.duration));
   const text = lines.filter((l) => l.text).map((l) => l.text).join("\n");
   const myMarks = marks[stream.id] || [];
   const pieces = cat.piecesOf(stream);
   const titles = Array.from(new Map(pieces.map((p) => [p.title.key, p.title])).values());
   const sources = cat.sourcesOf(stream);
   const channels = new Set(sources.map((s) => s.name + "|" + (s.who || ""))).size;
   const summary = streamSummary(stream);

   const saved = positions[stream.id] || 0;
   const start = at ?? (queueItem && queueItem.start ? queueItem.start : saved > 30 && saved < stream.duration - 60 ? saved : 0);

   // Что дальше: следующий в очереди хронологии или первая рекомендация
   const nextInQueue = queue && queue.index >= 0 ? queue.items[queue.index + 1] : null;
   const nextUp = nextInQueue ? { stream: nextInQueue.stream, start: nextInQueue.start, list: listId } : feed[0] ? { stream: feed[0].stream, start: null, list: "" } : null;
   const goNext = () => nextUp && navigate(watchHref(scope, nextUp.stream.id, { time: nextUp.start || null, list: nextUp.list }));

   // Поверх окон с того же места; здесь — пауза. Вернули — перемотка сюда и играет; закрыли окно — перемотка и пауза.
   // Ушли на другую запись — «Вернуть» откроет ту, что была в окне
   const popOut = () => {
      if (inPip) return closePip({ back: true });
      const id = stream.id;
      const dock = willDock(); // внутри сайта — этот же iframe переезжает в окно и играет дальше
      openPip({
         dock,
         stream,
         start: current.current || start,
         end: queueItem && queueItem.end ? queueItem.end : null,
         title: stream.shortTitle || stream.title,
         sub: formatDate(stream.date),
         source: "watch",
         alive: () => shownId.current === id && Boolean(player.current),
         onBack: (t, play, docked) => {
            if (!player.current) return;
            if (!docked) player.current.seek(t);
            if (!play) return player.current.pause();
            player.current.play();
            // Вернули на сайт — к плееру (на телефоне он и так прилип сверху)
            if (!window.matchMedia("(max-width: 899.95px)").matches) window.scrollTo({ top: 0, behavior: "smooth" });
         },
      });
      if (!player.current) return;
      if (dock) player.current.play();
      else player.current.pause();
   };
   popOutRef.current = popOut;

   const seek = (seconds) => {
      if (player.current) player.current.seek(seconds);
      if (window.matchMedia("(max-width: 899.95px)").matches) return; // на телефоне плеер и так прилип сверху
      window.scrollTo({ top: 0, behavior: "smooth" });
   };

   const addMark = () => {
      const t = Math.floor(current.current);
      updateStore(KEYS.marks, (all) => ({ ...all, [stream.id]: [...(all[stream.id] || []), { t, label: "" }].sort((a, b) => a.t - b.t) }));
      setToast(`Отметил ${formatTime(t)}`);
   };

   const share = async () => {
      const url = location.origin + watchHref(scope, stream.id, { time: Math.floor(current.current) || null });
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

   // ---------- плеер ----------
   const playerBlock = (
      <Box sx={{ position: { xs: "sticky", md: "relative" }, top: { xs: "var(--header-h)", md: "auto" }, zIndex: 5, bgcolor: { xs: "#000", md: "transparent" } }}>
         {/* Фоновое свечение кадра (как ambient mode на YouTube) */}
         {stream.image && !theater && (
            <Box
               aria-hidden
               component="img"
               src={stream.image}
               alt=""
               referrerPolicy="no-referrer"
               sx={{ display: { xs: "none", md: "block" }, position: "absolute", inset: "-6%", width: "112%", height: "112%", objectFit: "cover", filter: "blur(60px) saturate(1.6)", opacity: 0.38, pointerEvents: "none", transform: "translateZ(0)" }}
            />
         )}
         {/* Прокрутил вниз (к ленте, описанию) — видео играет дальше в мини-плеере справа внизу */}
         <MiniDock
            on={started && !inPip}
            pinned={inPip && pip.docked}
            title={stream.shortTitle || stream.title}
            sub={formatDate(stream.date)}
            onClose={() => player.current && player.current.pause()}
            onPip={popOut}
            // Запись смотрят поверх окон — здесь обложка и «Вернуть сюда» (слой не уезжает вместе с кадром)
            cover={
               inPip && (
                  <Stack sx={{ position: "absolute", inset: 0, zIndex: 2, alignItems: "center", justifyContent: "center", gap: 1.25, bgcolor: "#000", textAlign: "center", px: 2 }}>
                     {stream.image && <Box component="img" src={stream.image} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.3 }} />}
                     <Typography sx={{ position: "relative", fontSize: { xs: 14, md: 16 }, fontWeight: 700 }}>Смотрите поверх окон</Typography>
                     <ButtonBase onClick={popOut} sx={{ position: "relative", height: 40, px: 2, gap: 1, fontSize: 15, fontWeight: 700, color: "#09090B", bgcolor: "#fff", borderRadius: "var(--r-btn)", "&:hover": { bgcolor: alpha("#fff", 0.88) } }}>
                        <RiPictureInPictureExitLine size={18} /> Вернуть сюда
                     </ButtonBase>
                  </Stack>
               )
            }
            placeholder={
               <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
                  {stream.image && <Box component="img" src={stream.image} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.3 }} />}
                  <Box sx={{ position: "relative", fontSize: 15, fontWeight: 600, color: alpha("#fff", 0.75) }}>Играет в мини-плеере</Box>
               </Box>
            }
            sx={{
               position: "relative",
               aspectRatio: "16 / 9",
               mx: "auto",
               overflow: "hidden",
               bgcolor: "#000",
               // В кинотеатре экран целиком помещается в окно и остаётся 16:9
               width: { xs: "100%", md: theater ? "min(100%, calc((100vh - var(--header-h) - 150px) * 16 / 9))" : "100%" },
               borderRadius: { xs: 0, md: theater ? "2px" : "8px" },
               boxShadow: { md: theater ? "0 0 0 1px rgba(255,255,255,.06), 0 30px 120px rgba(0,0,0,.9)" : "0 24px 60px rgba(0,0,0,.5)" },
            }}
         >
            <VideoPlayer
               ref={player}
               stream={stream}
               start={start}
               // Что-то уже играет поверх окон — эта запись ждёт нажатия, а не играет вторым звуком
               autoplay={!pip.item}
               onTime={(t) => {
                  current.current = t;
                  if (inPip) reportPipTime(t); // iframe стоит в окне поверх — оно знает, где мы
                  if (t > 5) savePosition(stream.id, t);
                  // Кусок хронологии кончился — следующий
                  if (autoplay && queueItem && queueItem.end && t >= queueItem.end && nextInQueue) goNext();
               }}
               onEnded={() => autoplay && goNext()}
               onPlaying={() => setStarted(true)}
               sx={{ position: "absolute", inset: 0 }}
            />
         </MiniDock>
      </Box>
   );

   // ---------- описание под плеером ----------
   const info = (
      <Box sx={{ px: { xs: "var(--page-pad)", md: 0 }, mt: 2, minWidth: 0 }}>
         {queue && (
            <Stack data-reveal direction="row" component="a" href={chronoHref(queue.id)} sx={{ alignItems: "center", gap: 0.75, color: "primary.main", fontSize: 14, fontWeight: 700, textDecoration: "none", mb: 0.75 }}>
               <RiRoadMapLine size={16} /> {queue.name} · {queue.index + 1} из {queue.items.length}
               {queueItem && queueItem.label ? <Box component="span" sx={{ color: color.muted, fontWeight: 500 }}>· {queueItem.label}</Box> : null}
            </Stack>
         )}
         <Typography data-reveal component="h1" sx={{ fontSize: { xs: 19, md: 24 }, fontWeight: 700, lineHeight: 1.3, letterSpacing: "-0.01em" }}>
            <ColoredTitle text={stream.shortTitle} />
         </Typography>

         <Stack data-reveal direction="row" sx={{ mt: 1.5, gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, mr: 1 }}>
               <StreamerAvatar streamer={streamers ? streamers.find((s) => s.id === stream.streamer) || streamer : streamer} size={40} />
               <Box>
                  <Typography sx={{ fontWeight: 700, lineHeight: 1.2 }}>{(streamers && (streamers.find((s) => s.id === stream.streamer) || {}).name) || streamer.name}</Typography>
                  <Typography sx={{ color: color.muted, fontSize: 13 }}>{[formatDate(stream.date), formatDuration(stream.duration)].filter(Boolean).join(" · ") || "дата неизвестна"}</Typography>
               </Box>
            </Stack>
            {/* Кнопки-пилюли, как под видео на YouTube: на телефоне листаются вбок */}
            <Stack direction="row" sx={{ gap: 1, flex: { xs: "1 1 100%", md: 1 }, minWidth: 0, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, "& > :first-of-type": { ml: { md: "auto" } }, mx: { xs: "calc(-1 * var(--page-pad))", md: 0 }, px: { xs: "var(--page-pad)", md: 0 } }}>
               <SaveToList variant="pill" item={"s:" + stream.id} chrono={() => ({ s: stream.id, t: Math.floor(current.current) || 0 })} />
               <ButtonBase onClick={addMark} sx={pill}>
                  <RiPushpinLine size={18} /> Отметить
               </ButtonBase>
               <ButtonBase onClick={share} sx={pill}>
                  <RiShareLine size={18} /> Поделиться
               </ButtonBase>
               <Tooltip title={inPip ? "Вернуть сюда (P)" : "Смотреть поверх окон (P)"}>
                  <ButtonBase onClick={popOut} aria-pressed={inPip} sx={{ ...pill, bgcolor: inPip ? (t) => alpha(t.palette.primary.main, 0.35) : pill.bgcolor }}>
                     {inPip ? <RiPictureInPictureExitLine size={18} /> : <RiPictureInPicture2Line size={18} />} Поверх окон
                  </ButtonBase>
               </Tooltip>
               <Tooltip title="Кинотеатр (T)">
                  <ButtonBase onClick={toggleTheater} disabled={inPip} aria-pressed={theater} sx={{ ...pill, display: { xs: "none", md: "inline-flex" }, bgcolor: theater ? (t) => alpha(t.palette.primary.main, 0.35) : pill.bgcolor }}>
                     <RiTvLine size={18} /> Кинотеатр
                  </ButtonBase>
               </Tooltip>
               <ButtonBase component="a" href={watchUrl(stream)} target="_blank" rel="noopener" sx={pill}>
                  {stream.platform === "youtube" ? "YouTube" : "VK Видео"} <RiExternalLinkLine size={16} />
               </ButtonBase>
            </Stack>
         </Stack>

         {/* Карточка описания: счётчики, что смотрели, источники, таймкоды */}
         <Box data-reveal sx={{ mt: 2, p: { xs: 1.5, md: 2 }, borderRadius: "var(--r-md)", bgcolor: alpha("#fff", 0.06) }}>
            <Stack direction="row" sx={{ gap: 1.5, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
               <MediaCounts videos={null} pieces={null} sources={channels} />
               {titles.length > 0 && <Box sx={{ color: alpha("#fff", 0.72), fontWeight: 500 }}>{count(titles.length, "тайтл", "тайтла", "тайтлов")}</Box>}
               {saved > 30 && <Box sx={{ color: color.muted }}>остановился на {formatTime(saved)}</Box>}
               {stream.tags.slice(0, 6).map((t) => (
                  <Box key={t} component="a" href={catHref(scope, { kind: DEV ? "records" : "catalog", tag: t.toLowerCase() })} sx={{ color: "primary.light", textDecoration: "none", fontWeight: 600, "&:hover": { textDecoration: "underline" } }}>
                     #{t.replace(/\s+/g, "")}
                  </Box>
               ))}
            </Stack>
            {summary.labels.length > 0 && !titles.length && <Typography sx={{ mt: 1, color: alpha("#fff", 0.85) }}>{summary.labels.join(" · ")}</Typography>}

            {/* Что смотрели: куски записи со временем — ▶ перематывает плеер */}
            {pieces.length > 0 && (
               <Box sx={{ mt: 2 }}>
                  <Typography sx={sectionLabel}>Что смотрели</Typography>
                  <Stack direction="row" sx={{ gap: 1.25, overflowX: "auto", pb: 0.5, scrollbarWidth: "thin" }}>
                     {pieces.map((p) => (
                        <PieceCard
                           key={p.id}
                           piece={p}
                           active={openTitleKey === p.title.key}
                           href={titleHref(scope, p.title)}
                           onPlay={() => seek(p.start || 0)}
                           onOpen={() => setOpenTitleKey(openTitleKey === p.title.key ? "" : p.title.key)}
                           franchise={cat.franchiseOf(p.title)}
                        />
                     ))}
                  </Stack>
                  {openTitleKey && titles.some((t) => t.key === openTitleKey) && (
                     <Box sx={{ mt: 2 }}>
                        <Suspense fallback={<PageLoader sx={{ minHeight: 240 }} />}>
                           <TitlePanel titleKey={openTitleKey} data={data} cat={cat} streamer={streamer} streamers={streamers} onClose={() => setOpenTitleKey("")} />
                        </Suspense>
                     </Box>
                  )}
               </Box>
            )}

            {/* Где смотреть */}
            <Box sx={{ mt: 2 }}>
               <Typography sx={sectionLabel}>Где смотреть · {count(channels, "источник", "источника", "источников")}</Typography>
               <SourceChips sources={sources} size="sm" />
            </Box>

            <StreamParts
               stream={stream}
               data={data}
               scope={scope}
               playlists={playlists}
               tagRules={[]}
               chapters={chapters}
               onSeek={seek}
               onOpenTitle={(key) => setOpenTitleKey(key)}
               sx={{ mt: 2, mx: -0.75 }}
            />

            {(chapters.length > 0 || myMarks.length > 0) && (
               <Box sx={{ mt: 1.5 }}>
                  {chapters.length > 0 && (
                     <>
                        <Typography sx={sectionLabel}>Таймкоды</Typography>
                        <Box sx={{ maxHeight: moreText ? "none" : 220, overflow: "hidden", mx: -1 }} className={moreText ? "" : "fade-bottom"}>
                           {chapters.map((c, i) => (
                              <TimeButton key={i} seconds={c.seconds} label={c.label || "Перейти"} onClick={() => seek(c.seconds)} />
                           ))}
                        </Box>
                     </>
                  )}
                  {myMarks.length > 0 && (
                     <>
                        <Typography sx={{ ...sectionLabel, mt: 1.5 }}>Мои отметки</Typography>
                        <Box sx={{ mx: -1 }}>
                           {myMarks.map((m, i) => (
                              <TimeButton
                                 key={m.t + "-" + i}
                                 seconds={m.t}
                                 label={m.label || "Моя отметка"}
                                 onClick={() => seek(m.t)}
                                 onDelete={() => updateStore(KEYS.marks, (all) => ({ ...all, [stream.id]: (all[stream.id] || []).filter((_, j) => j !== i) }))}
                              />
                           ))}
                        </Box>
                     </>
                  )}
               </Box>
            )}

            {text && (
               <Typography sx={{ mt: 1.5, color: alpha("#fff", 0.8), whiteSpace: "pre-line", lineHeight: 1.6, fontSize: 14, maxHeight: moreText ? "none" : 66, overflow: "hidden" }}>
                  {text}
               </Typography>
            )}
            {(text || chapters.length > 8) && (
               <ButtonBase onClick={() => setMoreText(!moreText)} sx={{ mt: 1, gap: 0.5, fontWeight: 700, fontSize: 14, color: "#fff", font: "inherit" }}>
                  {moreText ? "Свернуть" : "Ещё"} {moreText ? <RiArrowUpSLine size={18} /> : <RiArrowDownSLine size={18} />}
               </ButtonBase>
            )}
         </Box>

         <Typography sx={{ fontSize: 12, color: color.muted, mt: 1.5, px: 0.5 }}>
            Плеер пишет «Видео недоступно»? Площадка не даёт встроить эту запись — открой её кнопкой «{stream.platform === "youtube" ? "YouTube" : "VK Видео"} ↗».
         </Typography>
      </Box>
   );

   // ---------- лента справа ----------
   const sidebar = (
      <Stack sx={{ gap: 1.5, px: { xs: "var(--page-pad)", md: 0 }, mt: { xs: 3, lg: 0 }, minWidth: 0 }}>
         {queue && <QueueCard queue={queue} scope={scope} listId={listId} positions={positions} />}

         {nextUp && (
            <Box data-reveal sx={{ p: 1.5, borderRadius: "var(--r-md)", bgcolor: alpha("#fff", 0.06) }}>
               <Stack direction="row" sx={{ alignItems: "center", mb: 1 }}>
                  <Typography sx={{ fontWeight: 700, flex: 1 }}>Дальше</Typography>
                  <ButtonBase onClick={toggleAutoplay} role="switch" aria-checked={autoplay} sx={{ gap: 1, fontSize: 13, color: color.muted, font: "inherit", borderRadius: "2px", px: 0.5 }}>
                     Автовоспроизведение
                     <Switch on={autoplay} />
                  </ButtonBase>
               </Stack>
               <FeedItem stream={nextUp.stream} href={watchHref(scope, nextUp.stream.id, { time: nextUp.start || null, list: nextUp.list })} position={positions[nextUp.stream.id]} why={nextInQueue ? "следующее в хронологии" : feed[0] && feed[0].why} />
               <ButtonBase onClick={goNext} sx={{ ...pill, mt: 1, width: 1, justifyContent: "center", bgcolor: (t) => alpha(t.palette.primary.main, 0.3) }}>
                  <RiSkipForwardFill size={18} /> Смотреть дальше
               </ButtonBase>
            </Box>
         )}

         {/* Чипсы ленты, как на YouTube */}
         <Stack direction="row" sx={{ gap: 1, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, flex: "none" }}>
            {FILTERS.map((f) => (
               <ButtonBase
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  aria-pressed={filter === f.id}
                  sx={{ flex: "none", height: 32, px: 1.5, borderRadius: "var(--r-md)", font: "inherit", fontSize: 14, fontWeight: 600, bgcolor: filter === f.id ? "#fff" : alpha("#fff", 0.1), color: filter === f.id ? "#000" : "#fff", transition: "all .2s" }}
               >
                  {f.label}
               </ButtonBase>
            ))}
         </Stack>

         <Stack sx={{ gap: 0.5 }}>
            {feed.slice(nextInQueue ? 0 : 1, feedSize).map((r) => (
               <FeedItem key={r.stream.id} stream={r.stream} href={watchHref(scope, r.stream.id)} position={positions[r.stream.id]} why={r.why} />
            ))}
            {feed.length > feedSize && (
               <ButtonBase onClick={() => setFeedSize(feedSize + 16)} sx={{ ...pill, justifyContent: "center", mt: 1 }}>
                  Показать ещё
               </ButtonBase>
            )}
            {!feed.length && <Typography sx={{ color: color.muted, py: 3, textAlign: "center" }}>Тут пусто — попробуй другой фильтр.</Typography>}
         </Stack>
      </Stack>
   );

   return (
      <Box className="z-watch" ref={root} sx={{ pb: 6 }}>
         {theater ? (
            <>
               <CinemaHall stream={stream} label={[formatDate(stream.date), summary.text].filter(Boolean).join(" · ")}>
                  {playerBlock}
               </CinemaHall>
               <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 420px" }, gap: { xs: 0, lg: 3 }, px: { xs: 0, md: "var(--page-pad)" }, maxWidth: 1800, mx: "auto" }}>
                  {info}
                  <Box sx={{ mt: { lg: 2 } }}>{sidebar}</Box>
               </Box>
            </>
         ) : (
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) 420px" }, gap: { xs: 0, lg: 3 }, px: { xs: 0, md: "var(--page-pad)" }, pt: { xs: 0, md: 3 }, maxWidth: 1800, mx: "auto" }}>
               <Box sx={{ minWidth: 0 }}>
                  {playerBlock}
                  {info}
               </Box>
               {sidebar}
            </Box>
         )}

         <Snackbar open={Boolean(toast)} autoHideDuration={2500} onClose={() => setToast("")} message={toast} anchorOrigin={{ vertical: "bottom", horizontal: "center" }} sx={{ mb: "var(--bottom-nav-h)" }} />
      </Box>
   );
}

/*
 * Кинотеатр: тёмный зал. Сверху табло с лампочками «ЖМИЛЬ HD · ЗАЛ 1», по бокам — бархатный занавес
 * (раздвигается, когда включаешь кинотеатр), под экраном — свет от кадра на полу и ряд кресел, поверх — зерно плёнки.
 * На телефоне — просто плеер (зал прячется).
 */
function CinemaHall({ stream, label, children }) {
   return (
      <Box sx={{ position: "relative", overflow: { xs: "visible", md: "hidden" }, bgcolor: "#030303", mt: { md: "calc(-1 * var(--header-h))" }, pt: { md: "calc(var(--header-h) + 20px)" }, pb: { md: "84px" } }}>
         {/* Свет экрана: размытый кадр за экраном и отражение на полу */}
         {stream.image && (
            <Box aria-hidden sx={{ display: { xs: "none", md: "block" }, position: "absolute", inset: 0, pointerEvents: "none" }}>
               <Box component="img" src={stream.image} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", left: "15%", right: "15%", top: "8%", width: "70%", height: "70%", objectFit: "cover", filter: "blur(80px) saturate(1.5)", opacity: 0.45 }} />
               <Box sx={{ position: "absolute", left: "10%", right: "10%", bottom: 0, height: 140, background: "radial-gradient(50% 100% at 50% 0%, rgba(255,255,255,.16), rgba(255,255,255,0) 70%)" }} />
            </Box>
         )}
         {/* Табло над экраном */}
         <Stack aria-hidden direction="row" sx={{ display: { xs: "none", md: "flex" }, position: "relative", zIndex: 3, mx: "auto", mb: 1.5, width: "fit-content", alignItems: "center", gap: 1.5, px: 2, height: 30, border: `1px solid ${alpha("#ffcf7a", 0.35)}`, borderRadius: "2px", bgcolor: alpha("#000", 0.6), boxShadow: `0 0 18px ${alpha("#ffb547", 0.15)}`, "&::before, &::after": { content: '""', width: 64, height: 6, backgroundImage: `radial-gradient(circle, #ffd27a 0 2px, transparent 2.5px)`, backgroundSize: "10px 6px", filter: "drop-shadow(0 0 3px #ffb547)", animation: "bulbs 1.2s steps(2) infinite" }, "@keyframes bulbs": { "50%": { opacity: 0.45 } } }}>
            <Typography component="span" sx={{ fontFamily: font.display, fontSize: 20, letterSpacing: "0.14em", color: "#ffe2a8", textShadow: "0 0 10px rgba(255,190,90,.6)", lineHeight: 1, pt: "3px" }}>
               ЖМИЛЬ HD · ЗАЛ 1
            </Typography>
         </Stack>
         {/* Занавес */}
         {["left", "right"].map((side) => (
            <Box
               key={side}
               aria-hidden
               sx={{
                  display: { xs: "none", md: "block" },
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  [side]: 0,
                  zIndex: 4,
                  width: "max(40px, calc((100% - min(100%, calc((100vh - var(--header-h) - 150px) * 16 / 9))) / 2 - 16px))",
                  pointerEvents: "none",
                  background: `linear-gradient(${side === "left" ? 90 : 270}deg, rgba(0,0,0,.65), rgba(0,0,0,0) 40%, rgba(0,0,0,.55)), repeating-linear-gradient(90deg, #4a0a12 0 14px, #7a1520 14px 26px, #3a070e 26px 40px)`,
                  boxShadow: "inset 0 -60px 60px rgba(0,0,0,.6)",
                  transformOrigin: side,
                  animation: "curtain .9s cubic-bezier(.65,0,.35,1) both",
                  "@keyframes curtain": { from: { transform: "scaleX(4)" } },
               }}
            />
         ))}
         <Box sx={{ position: "relative", zIndex: 3 }}>{children}</Box>
         {/* Ряд кресел */}
         <Box
            aria-hidden
            sx={{
               display: { xs: "none", md: "block" },
               position: "absolute",
               left: 0,
               right: 0,
               bottom: 0,
               height: 56,
               zIndex: 5,
               pointerEvents: "none",
               backgroundImage: "radial-gradient(60% 90% at 50% 100%, #0c0c0c 0 70%, transparent 71%), linear-gradient(0deg, #000 0 14px, transparent 14px)",
               backgroundSize: "64px 56px, 100% 100%",
               backgroundPosition: "center bottom",
               borderTop: "0",
            }}
         />
         <Grain opacity={0.05} sx={{ zIndex: 6, display: { xs: "none", md: "block" } }} />
         {label && (
            <Typography sx={{ display: { xs: "none", md: "block" }, position: "absolute", zIndex: 6, left: "15%", right: "15%", bottom: 62, textAlign: "center", fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: alpha("#fff", 0.35), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
               Сеанс · {label}
            </Typography>
         )}
      </Box>
   );
}

const sectionLabel = { fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted, mb: 1 };

// Переключатель как в Material 3
function Switch({ on }) {
   return (
      <Box component="span" sx={{ position: "relative", width: 36, height: 20, borderRadius: "var(--r-sm)", bgcolor: on ? "primary.main" : alpha("#fff", 0.2), transition: "background-color .2s", flex: "none" }}>
         <Box component="span" sx={{ position: "absolute", top: 3, left: on ? 19 : 3, width: 14, height: 14, borderRadius: "50%", bgcolor: "#fff", transition: "left .2s cubic-bezier(.2,.8,.2,1)" }} />
      </Box>
   );
}

// Кусок записи: постер, название, серии, время. ▶ — перемотать плеер; название — карточка тайтла тут же
function PieceCard({ piece, href, active, onPlay, onOpen, franchise }) {
   const t = piece.title;
   const eps = piece.episodes.length ? (piece.season ? `${piece.season} сезон, ` : "") + (piece.episodes.length > 1 ? `серии ${piece.episodes[0]}–${piece.episodes[piece.episodes.length - 1]}` : `серия ${piece.episodes[0]}`) : "";
   return (
      <Stack direction="row" sx={{ flex: "none", width: 300, gap: 1.25, p: 1, borderRadius: "var(--r-sm)", bgcolor: active ? alpha("#fff", 0.12) : alpha("#000", 0.3), border: `1px solid ${active ? alpha("#fff", 0.25) : "transparent"}` }}>
         <Box
            component="a"
            href={href}
            onClick={(e) => {
               if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
               e.preventDefault();
               onOpen();
            }}
            sx={{ width: 56, flex: "none", aspectRatio: "2 / 3", borderRadius: "var(--r-sm)", overflow: "hidden", bgcolor: color.cover, display: "grid", placeItems: "center", fontFamily: font.display, fontSize: 12, color: alpha("#fff", 0.5), textDecoration: "none", textAlign: "center" }}
         >
            {t.poster ? <Box component="img" src={t.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} /> : t.title.slice(0, 12)}
         </Box>
         <Box sx={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column" }}>
            <Typography
               component="a"
               href={href}
               onClick={(e) => {
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  onOpen();
               }}
               className="clamp-2"
               sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.25, color: "#fff", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
            >
               {t.title}
            </Typography>
            <Typography sx={{ color: color.muted, fontSize: 12, mt: 0.25 }} className="clamp-2">
               {[typeLabel[t.type], t.year, eps].filter(Boolean).join(" · ")}
               {franchise ? ` · ${franchise.name}` : ""}
            </Typography>
            <ButtonBase onClick={onPlay} sx={{ mt: "auto", alignSelf: "flex-start", gap: 0.5, height: 26, px: 1, borderRadius: "var(--r-sm)", bgcolor: (th) => alpha(th.palette.primary.main, 0.3), font: "inherit", fontSize: 12, fontWeight: 700, fontFamily: font.mono }}>
               <RiPlayFill size={14} /> {formatTime(piece.start || 0)}
               {piece.end ? `–${formatTime(piece.end)}` : ""}
            </ButtonBase>
         </Box>
      </Stack>
   );
}

// Строка ленты: превью 16:9, название, дата, почему советуем
export function FeedItem({ stream, href, position, why, index, active }) {
   const progress = position && stream.duration ? Math.min(100, Math.round((position / stream.duration) * 100)) : 0;
   const summary = streamSummary(stream);
   return (
      <ButtonBase
         component="a"
         href={href}
         data-page
         aria-current={active ? "true" : undefined}
         sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, p: 0.75, borderRadius: "var(--r-sm)", textAlign: "left", color: "inherit", bgcolor: active ? alpha("#fff", 0.1) : "transparent", "&:hover": { bgcolor: alpha("#fff", 0.07) } }}
      >
         {index != null && <Box sx={{ width: 18, flex: "none", alignSelf: "center", textAlign: "center", color: active ? "primary.main" : color.muted, fontSize: 13, fontWeight: 700 }}>{active ? "▶" : index}</Box>}
         <Box sx={{ position: "relative", width: { xs: 150, md: 168 }, flex: "none", aspectRatio: "16 / 9", borderRadius: "var(--r-md)", overflow: "hidden", bgcolor: color.cover }}>
            {stream.image && <Box component="img" src={stream.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
            {stream.duration > 0 && (
               <Box sx={{ position: "absolute", right: 4, bottom: progress ? 6 : 4, px: 0.5, borderRadius: "var(--r-xs)", bgcolor: alpha("#000", 0.8), fontSize: 11, fontWeight: 600 }}>{formatTime(stream.duration)}</Box>
            )}
            {progress > 0 && (
               <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, bgcolor: alpha("#fff", 0.25) }}>
                  <Box sx={{ width: `${progress}%`, height: 1, bgcolor: "primary.main" }} />
               </Box>
            )}
         </Box>
         <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
               {summary.text || stream.shortTitle}
               {summary.more > 0 && <Box component="span" sx={{ color: color.muted }}> +{summary.more}</Box>}
            </Typography>
            <Typography sx={{ color: color.muted, fontSize: 12, mt: 0.5 }}>{formatDate(stream.date) || "без даты"}</Typography>
            {why && (
               <Typography className="clamp-2" sx={{ color: alpha("#fff", 0.55), fontSize: 12 }}>
                  {why}
               </Typography>
            )}
         </Box>
      </ButtonBase>
   );
}

// Очередь хронологии: все видео по порядку, текущее подсвечено
function QueueCard({ queue, scope, listId, positions }) {
   return (
      <Box data-reveal sx={{ borderRadius: "var(--r-md)", border: `1px solid ${alpha("#fff", 0.12)}`, overflow: "hidden" }}>
         <Box component="a" href={chronoHref(queue.id)} sx={{ display: "block", p: 1.5, bgcolor: (t) => alpha(t.palette.primary.main, 0.22), color: "#fff", textDecoration: "none" }}>
            <Typography sx={{ fontWeight: 800, display: "flex", alignItems: "center", gap: 0.75 }}>
               <RiRoadMapLine size={18} /> {queue.name}
            </Typography>
            <Typography sx={{ fontSize: 13, color: alpha("#fff", 0.7) }}>
               Хронология · {queue.index + 1} / {queue.items.length}
            </Typography>
         </Box>
         <Stack sx={{ maxHeight: 360, overflowY: "auto", p: 0.5 }}>
            {queue.items.map((item, i) => (
               <FeedItem
                  key={item.stream.id + ":" + i}
                  index={i + 1}
                  active={i === queue.index}
                  stream={item.stream}
                  href={watchHref(scope, item.stream.id, { time: item.start || null, list: listId })}
                  position={positions[item.stream.id]}
                  why={[item.date && formatDate(item.date), item.label].filter(Boolean).join(" · ")}
               />
            ))}
         </Stack>
      </Box>
   );
}

function TimeButton({ seconds, label, onClick, onDelete }) {
   return (
      <Stack direction="row" sx={{ alignItems: "center", borderRadius: "var(--r-sm)", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}>
         <Box
            component="button"
            onClick={onClick}
            sx={{ flex: 1, display: "flex", gap: 1.5, alignItems: "center", p: 1, border: 0, bgcolor: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer" }}
         >
            <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, color: "primary.light", fontWeight: 700, fontVariantNumeric: "tabular-nums", minWidth: 72 }}>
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
