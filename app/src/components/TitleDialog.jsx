/*
 * Карточка тайтла поверх любой страницы (адрес …?t=<ключ>), как на скриншотах:
 *   «О фильме» — большая картинка или плеер, оценки, слоган, кнопка СМОТРЕТЬ
 *   «Сезоны и серии» — сетка серий, где смотрели — подсвечено и кликается
 *   «Детали» — описание с Кинопоиска, факты, записи с реакцией
 * На телефоне открывается на весь экран: сверху видео, ниже текст.
 */
import { useMemo, useRef, useState, useEffect } from "react";
import Dialog from "@mui/material/Dialog";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import AvatarGroup from "@mui/material/AvatarGroup";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import VideoPlayer, { watchUrl } from "./VideoPlayer.jsx";
import { ScoreBadge, StreamerAvatar, ColoredTitle } from "../kit";
import { useJson, loadJson, watchedSeasons, heroImage } from "../lib/data.js";
import { useStore, KEYS, MEDIA_STATUSES, setStatus, savePosition, rememberOpened, toggleSeen } from "../lib/store.js";
import { TYPE_LABELS, isSeriesType, formatDate, formatDuration, toSeconds, plural, count } from "../lib/format.js";
import { href } from "../lib/router.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import {
   RiCloseLine,
   RiBookmarkLine,
   RiBookmarkFill,
   RiVolumeMuteLine,
   RiVolumeUpLine,
   RiFullscreenLine,
   RiStarFill,
   RiEyeLine,
   RiCheckLine,
   RiExternalLinkLine,
   RiYoutubeFill,
   RiPlayFill,
} from "../lib/icons.js";

export default function TitleDialog({ titleKey, data, streamer, streamers, onClose }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const title = (data && titleKey && data.titleByKey.get(titleKey)) || null;

   return (
      <Dialog
         open={Boolean(title)}
         onClose={onClose}
         fullScreen={mobile}
         maxWidth={false}
         aria-labelledby="title-dialog-name"
         slotProps={{
            paper: {
               sx: {
                  bgcolor: "#000",
                  overflow: "hidden",
                  ...(mobile ? {} : { width: "min(1400px, 94vw)", height: "min(820px, 90vh)", maxHeight: "none", borderRadius: "20px", m: 0 }),
               },
            },
            backdrop: { sx: { backdropFilter: "blur(6px)", bgcolor: alpha("#000", 0.7) } },
         }}
      >
         {title && <TitleView key={title.key} title={title} data={data} streamer={streamer} streamers={streamers} mobile={mobile} onClose={onClose} />}
      </Dialog>
   );
}

function TitleView({ title, data, streamer, streamers, mobile, onClose }) {
   const root = useRef(null);
   const player = useRef(null);
   const [tab, setTab] = useState("about");
   const [playing, setPlaying] = useState(null); // { stream, start }
   const [muted, setMuted] = useState(false);
   const { data: kp } = useJson(title.kp ? `kp/${title.kp}.json` : null);
   const positions = useStore(KEYS.watch);
   const seen = useStore(KEYS.seen);

   const seasons = useMemo(() => buildSeasons(title, kp, data), [title, kp, data]);
   const series = isSeriesType(title.type) || seasons.length > 1 || (seasons[0] && seasons[0].total > 1);
   const reactions = useReactions(title, streamer, streamers);
   const stats = watchStats(seasons, title);

   const tabs = [
      { id: "about", label: series ? "О сериале" : "О фильме" },
      ...(series && seasons.length ? [{ id: "seasons", label: "Сезоны и серии" }] : []),
      { id: "details", label: "Детали" },
   ];

   // Появление содержимого вкладки
   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from(`[data-panel="${tab}"] [data-anim]`, { autoAlpha: 0, y: 20, stagger: 0.05, duration: 0.55, clearProps: "all" });
      },
      { scope: root, dependencies: [tab] }
   );

   const play = (stream, start = null, episode = null) => {
      if (!stream) return;
      const saved = positions[stream.id] || 0;
      setPlaying({ stream, start: start ?? (saved > 30 ? saved : 0) });
      rememberOpened(stream.id);
      if (episode) toggleSeenOnce(title.key, episode.season, episode.number, seen);
      setTab("about");
      setMuted(false);
   };

   const first = firstEpisode(seasons) || (title.watch[0] && { stream: title.watch[0].stream, time: 0 });

   const media = (
      <Box sx={{ position: "relative", width: 1, height: 1, bgcolor: "#000" }}>
         {playing ? (
            <VideoPlayer
               ref={player}
               stream={playing.stream}
               start={playing.start}
               sx={{ position: "absolute", inset: 0 }}
               onTime={(t) => t > 5 && savePosition(playing.stream.id, t)}
            />
         ) : (
            heroImage(title) && (
               <Box
                  component="img"
                  src={heroImage(title)}
                  alt=""
                  referrerPolicy="no-referrer"
                  sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.85 }}
               />
            )
         )}
      </Box>
   );

   const streamerBadge = (
      <Stack
         direction="row"
         sx={{
            alignItems: "center",
            gap: 1.25,
            p: 1,
            pr: 1.5,
            borderRadius: "14px",
            bgcolor: alpha("#000", 0.75),
            backdropFilter: "blur(10px)",
            border: `1px solid ${alpha("#fff", 0.08)}`,
         }}
      >
         <StreamerAvatar streamer={streamer} size={mobile ? 36 : 48} />
         <Box>
            <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
               <Typography sx={{ fontWeight: 800, color: "primary.main", fontSize: mobile ? 15 : 18, lineHeight: 1.2 }}>{streamer.name}</Typography>
               {streamer.handle && !mobile && (
                  <Typography sx={{ color: "primary.main", fontSize: 14, display: "flex", alignItems: "center", gap: 0.25, opacity: 0.85 }}>
                     <RiYoutubeFill size={16} /> {streamer.handle}
                  </Typography>
               )}
            </Stack>
            <Stack direction="row" sx={{ gap: 0.75, mt: 0.5 }}>
               {title.zhmilRating != null && (
                  <Pill color="#3BB33B" icon={<RiStarFill size={14} />} title="Оценка стримера">
                     {title.zhmilRating}
                  </Pill>
               )}
               {stats.percent != null && (
                  <Pill icon={<RiEyeLine size={14} />} title={`Посмотрено на стримах: ${stats.watched} из ${stats.total}`}>
                     {stats.percent}%
                  </Pill>
               )}
            </Stack>
         </Box>
      </Stack>
   );

   const topBar = (
      <Stack
         direction="row"
         sx={{
            position: mobile ? "sticky" : "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 3,
            alignItems: "flex-start",
            justifyContent: mobile ? "space-between" : "center",
            gap: 1,
            p: mobile ? 1 : 2,
            bgcolor: mobile ? "#000" : "transparent",
            pointerEvents: "none",
            "& > *": { pointerEvents: "auto" },
         }}
      >
         <Stack
            direction="row"
            role="tablist"
            sx={{ p: 0.5, gap: 0.5, borderRadius: "14px", bgcolor: alpha("#1a1a1a", 0.9), backdropFilter: "blur(10px)", overflowX: "auto", maxWidth: 1, scrollbarWidth: "none" }}
         >
            {tabs.map((t) => (
               <Button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  sx={{
                     flex: "none",
                     px: { xs: 1.5, md: 2.5 },
                     fontSize: { xs: 14, md: 16 },
                     borderRadius: "10px",
                     color: tab === t.id ? "#fff" : "text.secondary",
                     bgcolor: tab === t.id ? alpha("#fff", 0.12) : "transparent",
                     "&:hover": { bgcolor: alpha("#fff", 0.08) },
                  }}
               >
                  {t.label}
               </Button>
            ))}
         </Stack>
         {!mobile && <Box sx={{ position: "absolute", right: 72, top: 12 }}>{streamerBadge}</Box>}
         <IconButton aria-label="Закрыть" onClick={onClose} sx={{ position: mobile ? "static" : "absolute", right: 12, top: 12, width: 44, height: 44, bgcolor: mobile ? alpha("#fff", 0.08) : "transparent" }}>
            <RiCloseLine size={mobile ? 24 : 32} />
         </IconButton>
      </Stack>
   );

   const about = (
      <AboutPanel
         title={title}
         kp={kp}
         streamer={streamer}
         reactions={reactions}
         seasonsCount={seasons.length}
         mobile={mobile}
         canPlay={Boolean(first)}
         playing={Boolean(playing)}
         muted={muted}
         onPlay={() => first && play(first.stream, first.time ? toSeconds(first.time) : null, first.episode)}
         onMute={() => {
            if (!player.current) return;
            if (muted) player.current.unmute();
            else player.current.mute();
            setMuted(!muted);
         }}
         onFullscreen={() => player.current && player.current.fullscreen()}
      />
   );

   // ---------- телефон ----------
   if (mobile) {
      return (
         <Box ref={root} sx={{ height: 1, overflowY: "auto", bgcolor: "#000" }}>
            {topBar}
            <Box sx={{ position: "relative", aspectRatio: "16 / 9", width: 1 }}>{media}</Box>
            <Box sx={{ p: 2, pb: "calc(24px + env(safe-area-inset-bottom))" }}>
               <Box sx={{ mb: 2 }}>{streamerBadge}</Box>
               <Box data-panel={tab}>
                  {tab === "about" && about}
                  {tab === "seasons" && <SeasonsPanel title={title} seasons={seasons} seen={seen[title.key]} onPlay={play} mobile />}
                  {tab === "details" && <DetailsPanel title={title} kp={kp} streamer={streamer} />}
               </Box>
            </Box>
         </Box>
      );
   }

   // ---------- компьютер ----------
   return (
      <Box ref={root} sx={{ position: "relative", height: 1 }}>
         {topBar}
         {/* Картинка/плеер справа, слева затемнение под текст */}
         <Box sx={{ position: "absolute", top: 0, right: 0, bottom: 0, width: "64%" }}>{media}</Box>
         <Box
            sx={{
               position: "absolute",
               inset: 0,
               pointerEvents: "none",
               background: playing
                  ? "linear-gradient(90deg, #000 36%, transparent 37%)"
                  : "linear-gradient(90deg, #000 34%, rgba(0,0,0,.75) 48%, transparent 72%), linear-gradient(0deg, rgba(0,0,0,.6), transparent 30%)",
            }}
         />
         <Box data-panel="about" sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "40%", p: 7, pt: 12, display: tab === "about" ? "flex" : "none", flexDirection: "column" }}>
            {about}
         </Box>
         {tab !== "about" && (
            <Box data-panel={tab} sx={{ position: "absolute", inset: 0, bgcolor: "#000", pt: 11, px: 7, pb: 4, zIndex: 2, overflowY: "auto" }}>
               {tab === "seasons" && <SeasonsPanel title={title} seasons={seasons} seen={seen[title.key]} onPlay={play} />}
               {tab === "details" && <DetailsPanel title={title} kp={kp} streamer={streamer} />}
            </Box>
         )}
      </Box>
   );
}

// ---------------- «О фильме» ----------------

function AboutPanel({ title, kp, streamer, reactions, seasonsCount, mobile, canPlay, playing, muted, onPlay, onMute, onFullscreen }) {
   const statuses = useStore(KEYS.status);
   const [statusMenu, setStatusMenu] = useState(null);
   const status = statuses["title:" + title.key];
   const logo = (kp && kp.logo) || title.logo;
   const slogan = (kp && (kp.shortDescription || kp.slogan)) || title.slogan;
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const age = (kp && kp.ageRating) || title.age;

   const iconButton = { width: 64, height: 64, flex: "none", borderRadius: "7px", bgcolor: "#212223", "&:hover": { bgcolor: "#2b2b2b" } };

   return (
      <>
         <Box data-anim sx={{ mt: mobile ? 0 : "auto" }}>
            {logo && !mobile ? (
               <Box component="img" id="title-dialog-name" src={logo} alt={title.title} referrerPolicy="no-referrer" sx={{ maxWidth: "85%", maxHeight: 140, objectFit: "contain", objectPosition: "left" }} />
            ) : (
               <Typography id="title-dialog-name" variant="h1" sx={{ fontSize: mobile ? 34 : title.title.length > 22 ? 52 : 72, wordBreak: "break-word" }}>
                  {title.title}
               </Typography>
            )}
            {title.original && (
               <Typography sx={{ color: "text.secondary", mt: 1, fontSize: mobile ? 14 : 16 }}>{title.original}</Typography>
            )}
         </Box>

         <Stack data-anim direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.25, mt: 2, color: "text.secondary", fontSize: mobile ? 15 : 18 }}>
            <ScoreBadge kind="kp" value={(kp && kp.rating) || title.rating} />
            <ScoreBadge kind="streamer" value={title.zhmilRating} letter={streamer.ratingLetter} />
            {[title.year, genres.join(", ")].filter(Boolean).length > 0 && <span>{[title.year, genres.join(", ")].filter(Boolean).join(", ")}</span>}
            {!genres.length && <span>{TYPE_LABELS[title.type]}</span>}
            {seasonsCount > 1 && <span>{count(seasonsCount, "сезон", "сезона", "сезонов")}</span>}
            {age != null && <span>{age}+</span>}
         </Stack>

         {slogan && (
            <Typography data-anim className="clamp-3" sx={{ mt: 2.5, fontSize: mobile ? 17 : 24, fontWeight: 600, lineHeight: 1.3 }}>
               {slogan}
            </Typography>
         )}

         {reactions.length > 0 && (
            <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 1.5, mt: mobile ? 2 : 6 }}>
               <AvatarGroup max={4} sx={{ "& .MuiAvatar-root": { width: 36, height: 36, borderColor: "#000" } }}>
                  {reactions.map((r) => (
                     <StreamerAvatar key={r.streamer.id} streamer={r.streamer} size={36} />
                  ))}
               </AvatarGroup>
               <Typography sx={{ color: "text.secondary", fontSize: mobile ? 14 : 18 }}>
                  <Box component="span" sx={{ color: "primary.main", fontWeight: 700 }}>
                     {reactions[0].streamer.name}
                  </Box>{" "}
                  {reactionsText(reactions)}
               </Typography>
            </Stack>
         )}

         <Stack data-anim direction="row" sx={{ gap: 1, mt: mobile ? 2.5 : 3, flexWrap: mobile ? "wrap" : "nowrap" }}>
            <Button
               variant="contained"
               size="large"
               onClick={onPlay}
               disabled={!canPlay}
               startIcon={mobile ? <RiPlayFill /> : null}
               sx={{ minWidth: mobile ? 0 : 200, flex: mobile ? 1 : "none", height: 64, textTransform: "uppercase", fontSize: 20, fontWeight: 800, borderRadius: "7px" }}
            >
               {canPlay ? "Смотреть" : "Скоро"}
            </Button>
            <Tooltip title={status ? MEDIA_STATUSES.find((s) => s.id === status).label : "В библиотеку"}>
               <IconButton aria-label="В библиотеку" onClick={(e) => setStatusMenu(e.currentTarget)} sx={{ ...iconButton, color: status ? "primary.main" : "inherit" }}>
                  {status ? <RiBookmarkFill size={28} /> : <RiBookmarkLine size={28} />}
               </IconButton>
            </Tooltip>
            {playing && (
               <>
                  <IconButton aria-label={muted ? "Включить звук" : "Выключить звук"} onClick={onMute} sx={iconButton}>
                     {muted ? <RiVolumeMuteLine size={28} /> : <RiVolumeUpLine size={28} />}
                  </IconButton>
                  <IconButton aria-label="На весь экран" onClick={onFullscreen} sx={iconButton}>
                     <RiFullscreenLine size={28} />
                  </IconButton>
               </>
            )}
         </Stack>

         <Menu anchorEl={statusMenu} open={Boolean(statusMenu)} onClose={() => setStatusMenu(null)}>
            {MEDIA_STATUSES.map((s) => (
               <MenuItem
                  key={s.id}
                  selected={status === s.id}
                  onClick={() => {
                     setStatus("title:" + title.key, status === s.id ? "" : s.id);
                     setStatusMenu(null);
                  }}
               >
                  <ListItemIcon>{status === s.id ? <RiCheckLine size={18} /> : null}</ListItemIcon>
                  {s.label}
               </MenuItem>
            ))}
         </Menu>
      </>
   );
}

// ---------------- «Сезоны и серии» ----------------

function SeasonsPanel({ title, seasons, seen = [], onPlay, mobile }) {
   const scope = useRef(null);
   const [active, setActive] = useState(() => (seasons.find((s) => s.watched > 0) || seasons[0] || {}).number);
   const season = seasons.find((s) => s.number === active) || seasons[0];
   const seenSet = new Set(seen);

   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-ep]", { autoAlpha: 0, scale: 0.9, stagger: { amount: 0.35, from: "start" }, duration: 0.35, clearProps: "all" });
      },
      { scope, dependencies: [active] }
   );

   if (!season) return null;
   const total = seasons.reduce((n, s) => n + s.total, 0);

   return (
      <Box ref={scope}>
         <Stack direction={mobile ? "column" : "row"} sx={{ justifyContent: "space-between", alignItems: mobile ? "stretch" : "flex-end", gap: 2, mb: 3 }}>
            <Box data-anim>
               <Typography variant="h2" sx={{ fontSize: mobile ? 32 : 56 }}>
                  {title.title}
               </Typography>
               <Typography sx={{ color: "text.secondary", fontSize: mobile ? 15 : 20, mt: 0.5 }}>
                  {count(seasons.length, "сезон", "сезона", "сезонов")}, {count(total, "серия", "серии", "серий")}
                  {season.watched > 0 && ` · на стримах ${season.watched} из ${season.total} в ${season.number} сезоне`}
               </Typography>
            </Box>
            {seasons.length > 1 && (
               <Box data-anim sx={{ textAlign: mobile ? "left" : "right" }}>
                  <Typography sx={{ fontWeight: 800, mb: 1, fontSize: 14, letterSpacing: "0.04em" }}>СЕЗОН</Typography>
                  <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", justifyContent: mobile ? "flex-start" : "flex-end" }}>
                     {seasons.map((s) => (
                        <Button
                           key={s.number}
                           onClick={() => setActive(s.number)}
                           aria-pressed={s.number === season.number}
                           sx={{
                              minWidth: mobile ? 56 : 72,
                              height: mobile ? 44 : 52,
                              fontSize: mobile ? 18 : 22,
                              fontWeight: 800,
                              color: "#fff",
                              bgcolor: s.number === season.number ? "primary.main" : alpha("#fff", 0.1),
                              "&:hover": { bgcolor: s.number === season.number ? "primary.dark" : alpha("#fff", 0.16) },
                              position: "relative",
                           }}
                        >
                           <Box component="span" sx={{ opacity: 0.5, mr: 0.5 }}>
                              /
                           </Box>
                           {s.number}
                           {s.watched > 0 && s.number !== season.number && (
                              <Box sx={{ position: "absolute", top: 6, right: 6, width: 6, height: 6, borderRadius: "50%", bgcolor: "primary.main" }} />
                           )}
                        </Button>
                     ))}
                  </Stack>
               </Box>
            )}
         </Stack>

         <Box
            className={season.total > 24 ? "fade-bottom" : undefined}
            sx={{
               display: "grid",
               gridTemplateColumns: `repeat(auto-fill, minmax(${mobile ? 64 : 112}px, 1fr))`,
               gap: mobile ? 1 : 1.5,
               pb: 6,
            }}
         >
            {season.episodes.map((ep) => {
               const isSeen = seenSet.has(`${season.number}:${ep.number}`);
               const tile = (
                  <Box
                     component={ep.stream ? "button" : "div"}
                     data-ep
                     onClick={ep.stream ? () => onPlay(ep.stream, ep.time ? toSeconds(ep.time) : null, { season: season.number, number: ep.number }) : undefined}
                     sx={{
                        position: "relative",
                        aspectRatio: mobile ? "1" : "16 / 9",
                        display: "grid",
                        placeItems: "center",
                        border: ep.stream ? 0 : `1px solid ${alpha("#fff", 0.06)}`,
                        borderRadius: "10px",
                        font: "inherit",
                        fontSize: mobile ? 22 : 40,
                        fontWeight: 800,
                        letterSpacing: "-0.03em",
                        color: ep.stream ? "#fff" : alpha("#fff", 0.22),
                        bgcolor: isSeen ? alpha("#fff", 0.2) : ep.stream ? "#232329" : "transparent",
                        cursor: ep.stream ? "pointer" : "default",
                        transition: "background-color .15s, transform .15s",
                        "&:hover": ep.stream ? { bgcolor: "primary.main", transform: "translateY(-2px)" } : undefined,
                        "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main" },
                     }}
                  >
                     {ep.number}
                     {isSeen && (
                        <Box sx={{ position: "absolute", top: 6, right: 6, color: "primary.light", display: "flex" }}>
                           <RiCheckLine size={mobile ? 14 : 18} />
                        </Box>
                     )}
                  </Box>
               );
               const tip = [ep.name && `«${ep.name}»`, ep.stream ? `смотрели ${formatDate(ep.stream.date, { short: true }) || "на стриме"}` : "на стримах не смотрели"]
                  .filter(Boolean)
                  .join(" · ");
               return (
                  <Tooltip key={ep.number} title={`Серия ${ep.number}${tip ? " · " + tip : ""}`} disableInteractive>
                     {tile}
                  </Tooltip>
               );
            })}
         </Box>
      </Box>
   );
}

// ---------------- «Детали» ----------------

function DetailsPanel({ title, kp, streamer }) {
   const facts = [
      ["Тип", TYPE_LABELS[title.type]],
      ["Год", (kp && kp.releaseYears && kp.releaseYears[0] && kp.releaseYears[0].end ? `${kp.releaseYears[0].start}–${kp.releaseYears[0].end}` : title.year) || null],
      ["Страна", kp && kp.countries && kp.countries.join(", ")],
      ["Жанр", ((kp && kp.genres) || title.genres || []).join(", ")],
      ["Слоган", kp && kp.slogan && `«${kp.slogan}»`],
      ["Возраст", kp && kp.ageRating != null && `${kp.ageRating}+`],
      ["Длительность", kp && (kp.movieLength ? `${kp.movieLength} мин` : kp.seriesLength ? `${kp.seriesLength} мин серия` : null)],
      ["Кинопоиск", kp && kp.rating ? `${kp.rating}${kp.votes ? ` (${kp.votes.toLocaleString("ru-RU")} оценок)` : ""}` : title.rating],
      ["IMDb", kp && kp.imdb],
      [`Оценка ${streamer.name}`, title.zhmilRating],
   ].filter(([, value]) => value !== null && value !== undefined && value !== "");

   return (
      <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: { xs: 3, md: 6 } }}>
         <Box sx={{ flex: 1.2, minWidth: 0 }}>
            <Typography data-anim variant="h4" sx={{ mb: 2 }}>
               {title.title}
            </Typography>
            <Typography data-anim sx={{ color: "text.secondary", fontSize: 17, lineHeight: 1.6, whiteSpace: "pre-line" }}>
               {(kp && kp.description) ||
                  (title.kp ? "Описание загружается…" : "Описания пока нет: запусти npm run sync с ключом KP_TOKEN — подтянутся постер, слоган, описание и серии с Кинопоиска.")}
            </Typography>
            <Box data-anim component="dl" sx={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 3, rowGap: 1.25, mt: 3, mb: 0 }}>
               {facts.map(([label, value]) => (
                  <Box key={label} sx={{ display: "contents" }}>
                     <Box component="dt" sx={{ color: "text.secondary" }}>
                        {label}
                     </Box>
                     <Box component="dd" sx={{ m: 0, fontWeight: 600 }}>
                        {value}
                     </Box>
                  </Box>
               ))}
            </Box>
            <Stack data-anim direction="row" sx={{ gap: 1, mt: 3, flexWrap: "wrap" }}>
               {title.kp && (
                  <Button href={`https://www.kinopoisk.ru/film/${title.kp}/`} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />} sx={{ bgcolor: alpha("#FF5500", 0.15), color: "#FF8A4C" }}>
                     Кинопоиск
                  </Button>
               )}
               {kp && kp.trailer && (
                  <Button href={kp.trailer} target="_blank" rel="noopener" startIcon={<RiYoutubeFill size={18} />} sx={{ bgcolor: alpha("#fff", 0.08), color: "text.primary" }}>
                     Трейлер
                  </Button>
               )}
            </Stack>
         </Box>

         <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography data-anim variant="h6" sx={{ mb: 1.5 }}>
               Смотрели на {title.watch.length > 1 ? count(title.watch.length, "стриме", "стримах", "стримах") : "стриме"}
            </Typography>
            <Stack sx={{ gap: 1 }}>
               {title.watch.map((w, i) => (
                  <Box
                     data-anim
                     key={w.stream.id + i}
                     component="a"
                     href={href(streamer.id, "watch", w.stream.id)}
                     sx={{ display: "flex", gap: 1.5, p: 1, borderRadius: "12px", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
                  >
                     <Box sx={{ width: 128, flex: "none", aspectRatio: "16 / 9", borderRadius: "8px", overflow: "hidden", bgcolor: "#1b1b24" }}>
                        {w.stream.image && <Box component="img" src={w.stream.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                     </Box>
                     <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }} className="clamp-2">
                           <ColoredTitle text={w.stream.shortTitle} />
                        </Typography>
                        <Typography sx={{ fontSize: 13, color: "text.secondary", mt: 0.5 }}>
                           {[formatDate(w.stream.date), episodesLabel(w), formatDuration(w.stream.duration)].filter(Boolean).join(" · ")}
                        </Typography>
                     </Box>
                  </Box>
               ))}
               {!title.watch.length && <Typography sx={{ color: "text.secondary" }}>Записи с реакцией скоро появятся.</Typography>}
            </Stack>
            {title.watch[0] && (
               <Button data-anim href={watchUrl(title.watch[0].stream)} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />} sx={{ mt: 1.5, color: "text.secondary" }}>
                  Открыть последнюю запись на площадке
               </Button>
            )}
         </Box>
      </Stack>
   );
}

// ---------------- помощники ----------------

function Pill({ children, icon, color, title }) {
   return (
      <Stack
         direction="row"
         title={title}
         sx={{ alignItems: "center", gap: 0.5, px: 1, height: 26, borderRadius: "8px", border: `1.5px solid ${color || alpha("#fff", 0.35)}`, color: color || "text.primary", fontWeight: 800, fontSize: 14 }}
      >
         {icon}
         {children}
      </Stack>
   );
}

/*
 * Сезоны для сетки: серии с Кинопоиска (если есть) + отметки, где их смотрели на стримах.
 * [{ number, total, watched, episodes: [{ number, name, stream, time }] }]
 */
function buildSeasons(title, kp, data) {
   const watched = watchedSeasons(title);
   const manual = manualEpisodes(title, data);
   const numbers = new Set([...watched.keys(), ...manual.keys()]);
   const kpSeasons = new Map(((kp && (kp.seasons || kp.seasonsInfo)) || []).map((s) => [s.number, s]));
   kpSeasons.forEach((_, n) => numbers.add(n));

   return Array.from(numbers)
      .sort((a, b) => a - b)
      .map((number) => {
         const fromKp = kpSeasons.get(number);
         const onStreams = watched.get(number) || new Map();
         const fromManual = manual.get(number) || new Map();
         const maxWatched = Math.max(0, ...onStreams.keys(), ...fromManual.keys());
         const total = Math.max((fromKp && (fromKp.episodesCount || (fromKp.episodes || []).length)) || 0, maxWatched);
         const names = new Map(((fromKp && fromKp.episodes) || []).map((e) => [e.number, e.name]));
         const episodes = Array.from({ length: total }, (_, i) => {
            const n = i + 1;
            const manualEp = fromManual.get(n);
            return { number: n, name: names.get(n), stream: (manualEp && manualEp.stream) || onStreams.get(n) || null, time: manualEp && manualEp.time };
         });
         return { number, total, watched: episodes.filter((e) => e.stream).length, episodes };
      })
      .filter((s) => s.total > 0);
}

// Ручные серии из data/catalog.js: ссылки вида vkvideo.ru/video-123_456 и время начала
function manualEpisodes(title, data) {
   const result = new Map();
   if (!title.manual || !title.manual.seasons) return result;
   title.manual.seasons.forEach((season, si) => {
      const number = Number(String(season.name).match(/\d+/)?.[0]) || si + 1;
      const map = new Map();
      (season.episodes || []).forEach((ep, ei) => {
         const id = String(ep.url || "").match(/video(-?\d+_\d+)/);
         if (!id) return;
         const stream = data.streamById.get(id[1]) || { id: id[1], title: title.title, shortTitle: title.title, platform: "vk" };
         map.set(ei + 1, { stream, time: ep.time });
      });
      result.set(number, map);
   });
   return result;
}

function firstEpisode(seasons) {
   for (const season of seasons) {
      const ep = season.episodes.find((e) => e.stream);
      if (ep) return { stream: ep.stream, time: ep.time, episode: { season: season.number, number: ep.number } };
   }
   return null;
}

function watchStats(seasons, title) {
   const total = seasons.reduce((n, s) => n + s.total, 0);
   const watched = seasons.reduce((n, s) => n + s.watched, 0);
   if (total > 0) return { total, watched, percent: Math.round((watched / total) * 100) };
   return { total: 1, watched: title.watch.length ? 1 : 0, percent: title.watch.length ? 100 : null };
}

function episodesLabel(w) {
   if (!w.episodes.length) return "";
   const list = w.episodes.slice().sort((a, b) => a - b);
   const ranges = [];
   let start = list[0];
   let prev = list[0];
   for (const n of list.slice(1).concat(Infinity)) {
      if (n !== prev + 1) {
         ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
         start = n;
      }
      prev = n;
   }
   return `${w.season ? w.season + " сезон, " : ""}${plural(list.length, "серия", "серии", "серии")} ${ranges.join(", ")}`;
}

function reactionsText(reactions) {
   const others = reactions.length - 1;
   const own = reactions[0].streams;
   if (!others) return `— ${count(own, "запись", "записи", "записей")} с реакцией`;
   return `и ещё ${count(others, "реакция", "реакции", "реакций")}`;
}

// Кто ещё из стримеров смотрел этот тайтл (каталоги других грузятся только при открытии карточки)
function useReactions(title, streamer, streamers) {
   const [others, setOthers] = useState([]);
   useEffect(() => {
      let alive = true;
      const rest = (streamers || []).filter((s) => s.id !== streamer.id);
      Promise.all(
         rest.map((s) =>
            loadJson(`${s.id}/catalog.json`)
               .then((catalog) => {
                  const hit = (catalog.titles || []).find((t) => t.key === title.key);
                  return hit ? { streamer: s, streams: (hit.watch || []).length } : null;
               })
               .catch(() => null)
         )
      ).then((list) => alive && setOthers(list.filter(Boolean)));
      return () => {
         alive = false;
      };
   }, [title.key, streamer.id, streamers]);
   return title.watch.length ? [{ streamer, streams: title.watch.length }, ...others] : others;
}

function toggleSeenOnce(key, season, number, seen) {
   const list = seen[key] || [];
   if (!list.includes(`${season}:${number}`)) toggleSeen(key, season, number);
}
