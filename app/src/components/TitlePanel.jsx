/*
 * Карточка тайтла — блоком прямо под рядом, где нажали на обложку (не модалкой), 70% высоты экрана.
 * Вид общий с записями (components/InlineShell.jsx): справа видео на всю высоту — 5 секунд картинка, потом
 * само включается без звука, плеер нажимается; слева — название, оценки, слоган, стример и кнопки
 * СМОТРЕТЬ (со звуком на весь экран), закладка, в плейлист, звук, весь экран.
 *   слева вверху — «Тоха и ещё 5 реакций от других» (только если другие реагировали), по нажатию список;
 *   «Сезоны и серии» — сетка серий, где смотрели — подсвечено и кликается
 *   «Детали» — описание с Кинопоиска, факты, записи с реакцией (играют тут же)
 * На телефоне: сверху видео, ниже текст. Адрес каталога с ?t=<ключ> открывает блок сразу.
 */
import { useMemo, useRef, useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import AvatarGroup from "@mui/material/AvatarGroup";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { watchUrl } from "./VideoPlayer.jsx";
import { useInlineVideo, MediaFrame, FullInfo, TOP_BAR, squareButton } from "./InlineShell.jsx";
import SaveToList from "./SaveToList.jsx";
import { ScoreBadge, StreamerAvatar, ColoredTitle, InlinePanel, LinkIcon, font } from "../kit";
import Sheet from "../lib/sheet.js";
import { useJson, loadJson, watchedSeasons, heroImage } from "../lib/data.js";
import { useStore, KEYS, MEDIA_STATUSES, setStatus, savePosition, rememberOpened, toggleSeen } from "../lib/store.js";
import { TYPE_LABELS, isSeriesType, formatDate, formatDuration, formatTime, toSeconds, plural, count } from "../lib/format.js";
import { streamHref, titleHref } from "../lib/router.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import {
   RiCloseLine,
   RiBookmarkLine,
   RiBookmarkFill,
   RiVolumeMuteLine,
   RiVolumeUpLine,
   RiFullscreenLine,
   RiFullscreenExitLine,
   RiStarFill,
   RiEyeLine,
   RiCheckLine,
   RiExternalLinkLine,
   RiYoutubeFill,
   RiPlayFill,
} from "../lib/icons.js";

// initialEpisode — серия из адреса ({ season, episode } или { part } у игр); onEpisode — выбрали другую (для адреса)
export default function TitlePanel({ titleKey, data, streamer, streamers, onClose, initialEpisode = null, onEpisode }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const title = (data && titleKey && data.titleByKey.get(titleKey)) || null;
   if (!title) return null;

   return (
      <InlinePanel
         openKey={title.key}
         label={title.title}
         sx={{
            bgcolor: "#000",
            overflow: "hidden",
            border: `1px solid ${alpha("#fff", 0.08)}`,
            borderRadius: { xs: "16px", md: "20px" },
            // Блок — 70% высоты экрана, картинка/видео — фон на всю его высоту и ширину
            ...(mobile ? {} : { height: "70vh", minHeight: 480 }),
         }}
      >
         <TitleView
            key={title.key}
            title={title}
            data={data}
            streamer={streamer}
            streamers={streamers}
            mobile={mobile}
            onClose={onClose}
            initialEpisode={initialEpisode}
            onEpisode={onEpisode}
         />
      </InlinePanel>
   );
}

function TitleView({ title, data, streamer, streamers, mobile, onClose, initialEpisode, onEpisode }) {
   const root = useRef(null);
   const [tab, setTab] = useState("about");
   const [reactionsOpen, setReactionsOpen] = useState(false);
   const { data: kp } = useJson(title.kp ? `kp/${title.kp}.json` : null);
   const positions = useStore(KEYS.watch);
   const seen = useStore(KEYS.seen);

   const seasons = useMemo(() => buildSeasons(title, kp, data), [title, kp, data]);
   const series = isSeriesType(title.type) || seasons.length > 1 || (seasons[0] && seasons[0].total > 1);
   const stats = watchStats(seasons, title);
   const reactions = useReactions(title, streamer, streamers, stats);

   const tabs = [
      { id: "about", label: series ? "О сериале" : title.type === "game" ? "Об игре" : "О фильме" },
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

   // Записи тайтла по порядку: 1-я — самая первая (части прохождения у игр)
   const parts = useMemo(
      () => Array.from(new Map(title.watch.map((w) => [w.stream.id, w.stream])).values()).sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))),
      [title]
   );
   const firstEp = firstEpisode(seasons) || (title.watch[0] && { stream: title.watch[0].stream, time: title.watch[0].start || 0 });
   const first = firstEp && { stream: firstEp.stream, start: firstEp.time ? toSeconds(firstEp.time) : null, episode: firstEp.episode || null };
   const v = useInlineVideo({ root, first, positions, mobile });

   // Серия из «Сезонов» или «Деталей»: играет со звуком, вкладка — «О фильме»
   const play = (stream, start = null, episode = null, fromAddress = false) => {
      if (!stream) return;
      if (!fromAddress && onEpisode) {
         if (episode) onEpisode({ season: episode.season, episode: episode.number });
         else if (title.type === "game") onEpisode({ part: parts.findIndex((s) => s.id === stream.id) + 1 });
      }
      v.startVideo(stream, start, episode, { sound: true });
      if (episode) toggleSeenOnce(title.key, episode.season, episode.number, seen);
      setTab("about");
   };

   // Серия или часть из адреса — включаем сразу (один раз)
   useEffect(() => {
      if (!initialEpisode) return;
      if (initialEpisode.season) {
         const season = seasons.find((s) => s.number === initialEpisode.season);
         const ep = season && season.episodes.find((e) => e.number === initialEpisode.episode && e.stream);
         if (ep) play(ep.stream, ep.time ? toSeconds(ep.time) : null, { season: season.number, number: ep.number }, true);
      } else {
         const n = initialEpisode.part || initialEpisode.episode;
         const stream = parts[Math.min(parts.length, Math.max(1, n)) - 1];
         if (stream) play(stream, null, null, true);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);

   const nowLabel = v.video
      ? v.video.episode
         ? `${v.video.episode.season} сезон · ${v.video.episode.number} серия`
         : title.type === "game"
           ? `Часть ${parts.findIndex((s) => s.id === v.video.stream.id) + 1} из ${parts.length}`
           : formatDate(v.video.stream.date)
      : "";

   const others = reactions.filter((r) => r.streamer.id !== streamer.id);

   // Слева вверху: «Тоха и ещё 5 реакций от других» — только если другие реагировали
   const reactionsLine = others.length > 0 && (
      <ButtonBase onClick={() => setReactionsOpen(true)} sx={{ gap: 1.25, p: 0.5, pr: 1.25, borderRadius: "12px", justifyContent: "flex-start", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}>
         <AvatarGroup max={4} sx={{ "& .MuiAvatar-root": { width: 32, height: 32, borderColor: "#000" } }}>
            {others.map((r) => (
               <StreamerAvatar key={r.streamer.id} streamer={r.streamer} size={32} />
            ))}
         </AvatarGroup>
         <Typography sx={{ color: alpha("#fff", 0.7), fontSize: { xs: 14, md: 17 }, textAlign: "left" }}>
            <Box component="span" sx={{ color: "primary.main", fontWeight: 600 }}>
               {others[0].streamer.name}
            </Box>
            {others.length > 1 ? ` и ещё ${count(others.length - 1, "реакция", "реакции", "реакций")} от других` : " тоже реагировал"}
         </Typography>
      </ButtonBase>
   );

   const tabsBar = (
      <Stack direction="row" role="tablist" sx={{ p: 0.5, gap: 0.5, borderRadius: "12px", overflowX: "auto", maxWidth: 1, scrollbarWidth: "none" }}>
         {tabs.map((t) => (
            <Button
               key={t.id}
               role="tab"
               aria-selected={tab === t.id}
               onClick={() => setTab(t.id)}
               sx={{ flex: "none", px: { xs: 1.5, md: 2.5 }, fontSize: { xs: 14, md: 16 }, borderRadius: "10px", color: tab === t.id ? "#fff" : "text.secondary", bgcolor: tab === t.id ? alpha("#fff", 0.1) : "transparent", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}
            >
               {t.label}
            </Button>
         ))}
      </Stack>
   );

   const closeButton = (
      <IconButton aria-label="Закрыть" onClick={onClose} sx={{ width: 44, height: 44, flex: "none" }}>
         <RiCloseLine size={30} />
      </IconButton>
   );

   const about = (
      <AboutPanel
         title={title}
         kp={kp}
         streamer={streamer}
         stats={stats}
         seasonsCount={seasons.length}
         mobile={mobile}
         canPlay={Boolean(first)}
         v={v}
      />
   );

   const other =
      tab === "seasons" ? (
         <SeasonsPanel title={title} seasons={seasons} seen={seen[title.key]} onPlay={play} initialSeason={initialEpisode && initialEpisode.season} mobile={mobile} />
      ) : tab === "details" ? (
         <DetailsPanel title={title} kp={kp} streamer={streamer} onPlay={play} />
      ) : null;

   const dialog = <ReactionsDialog open={reactionsOpen} onClose={() => setReactionsOpen(false)} title={title} reactions={reactions} />;

   // ---------- телефон ----------
   if (mobile) {
      return (
         <Box ref={root} sx={{ bgcolor: "#000" }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, p: 1 }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
               {closeButton}
            </Stack>
            <MediaFrame v={v} image={heroImage(title)} mobile />
            {v.full && <FullInfo poster={title.poster} title={title.title} label={nowLabel} onExit={v.toggleFullscreen} />}
            <Box sx={{ p: 2, pb: 3 }}>
               {reactionsLine && <Box sx={{ mb: 1.5 }}>{reactionsLine}</Box>}
               <Box data-panel={tab}>{tab === "about" ? about : other}</Box>
            </Box>
            {dialog}
         </Box>
      );
   }

   // ---------- компьютер: слева текст, справа видео на всю высоту ----------
   return (
      <Box ref={root} sx={{ position: "relative", height: 1, bgcolor: "#000" }}>
         <MediaFrame v={v} image={heroImage(title)} />
         {v.full && <FullInfo poster={title.poster} title={title.title} label={nowLabel} onExit={v.toggleFullscreen} />}
         {!v.full && (
            <>
               {/* Верхняя полоса: реакции слева, вкладки над видео, крестик справа */}
               <Stack direction="row" sx={{ position: "absolute", top: 0, left: 0, right: 0, height: TOP_BAR, alignItems: "center", gap: 2, px: 3, zIndex: 3 }}>
                  <Box sx={{ width: "34%", minWidth: 0, flex: "none" }}>{reactionsLine}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
                  {closeButton}
               </Stack>
               {tab === "about" ? (
                  <Box data-panel="about" sx={{ position: "absolute", top: TOP_BAR, bottom: 0, left: 0, width: "38%", minWidth: 360, px: 6, pb: 5, display: "flex", flexDirection: "column", zIndex: 2 }}>
                     {about}
                  </Box>
               ) : (
                  <Box data-panel={tab} sx={{ position: "absolute", top: TOP_BAR, inset: `${TOP_BAR}px 0 0 0`, bgcolor: alpha("#000", 0.94), backdropFilter: "blur(6px)", px: 6, pt: 2, pb: 4, zIndex: 2, overflowY: "auto" }}>
                     {other}
                  </Box>
               )}
            </>
         )}
         {dialog}
      </Box>
   );
}

// ---------------- «О фильме» ----------------

function AboutPanel({ title, kp, streamer, stats, seasonsCount, mobile, canPlay, v }) {
   const statuses = useStore(KEYS.status);
   const [statusMenu, setStatusMenu] = useState(null);
   const [logoFailed, setLogoFailed] = useState(false);
   const status = statuses["title:" + title.key];
   // Логотип с Кинопоиска; не загрузился — обычное название
   const logo = !logoFailed && ((kp && kp.logo) || title.logo);
   const slogan = (kp && (kp.shortDescription || kp.slogan)) || title.slogan;
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const age = (kp && kp.ageRating) || title.age;

   return (
      <>
         <Box data-anim sx={{ mt: mobile ? 0 : "auto" }}>
            {logo && !mobile ? (
               <Box component="img" id="title-panel-name" src={logo} alt={title.title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ maxWidth: "90%", maxHeight: 130, objectFit: "contain", objectPosition: "left" }} />
            ) : (
               <Typography id="title-panel-name" component="h2" sx={{ fontSize: mobile ? 34 : title.title.length > 22 ? 44 : 64, fontWeight: 600, lineHeight: 1.02, letterSpacing: "-0.02em", wordBreak: "break-word" }}>
                  {title.title}
               </Typography>
            )}
            {title.original && <Typography sx={{ color: "text.secondary", mt: 1, fontSize: mobile ? 14 : 16 }}>{title.original}</Typography>}
         </Box>

         <Stack data-anim direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.25, mt: 2, color: alpha("#fff", 0.75), fontSize: mobile ? 15 : 18 }}>
            {/* Кинопоиск; тайтла там нет — IMDb / Кинориум из Google Таблицы */}
            <ScoreBadge kind={kp && kp.rating ? "kp" : title.ratingFrom || "kp"} value={(kp && kp.rating) || title.rating} />
            <ScoreBadge kind="streamer" value={title.zhmilRating} letter={streamer.ratingLetter} />
            {[title.year, genres.join(", ")].filter(Boolean).length > 0 && <span>{[title.year, genres.join(", ")].filter(Boolean).join(", ")}</span>}
            {!genres.length && <span>{TYPE_LABELS[title.type]}</span>}
            {seasonsCount > 1 && <span>{count(seasonsCount, "сезон", "сезона", "сезонов")}</span>}
            {age != null && <span>{age}+</span>}
         </Stack>

         {slogan && (
            <Typography data-anim className="clamp-3" sx={{ mt: 2.5, fontSize: mobile ? 17 : 22, fontWeight: 500, lineHeight: 1.3 }}>
               {slogan}
            </Typography>
         )}

         {/* Стример: аватарка, ник, оценка и сколько посмотрено */}
         <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 1.5, mt: mobile ? 2.5 : "auto", pt: mobile ? 0 : 3 }}>
            <StreamerAvatar streamer={streamer} size={mobile ? 44 : 60} />
            <Box>
               <Stack direction="row" sx={{ alignItems: "center", gap: 0.75 }}>
                  <Typography sx={{ fontWeight: 600, color: "primary.main", fontSize: mobile ? 16 : 20, lineHeight: 1.2 }}>{streamer.name}</Typography>
                  {streamer.handle && (
                     <Typography sx={{ color: "primary.main", fontSize: 14, display: "flex", alignItems: "center", gap: 0.25, opacity: 0.85 }}>
                        <RiYoutubeFill size={18} /> {streamer.handle}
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

         <Stack data-anim direction="row" sx={{ gap: 1, mt: 2.5, flexWrap: mobile ? "wrap" : "nowrap" }}>
            <Button
               variant="contained"
               size="large"
               onClick={v.watch}
               disabled={!canPlay}
               startIcon={<RiPlayFill />}
               sx={{ minWidth: mobile ? 0 : 200, flex: mobile ? 1 : "none", height: 64, textTransform: "uppercase", fontSize: 20, borderRadius: "7px" }}
            >
               {canPlay ? "Смотреть" : "Скоро"}
            </Button>
            <Tooltip title={status ? MEDIA_STATUSES.find((s) => s.id === status).label : "В библиотеку"}>
               <IconButton aria-label="В библиотеку" onClick={(e) => setStatusMenu(e.currentTarget)} sx={{ ...squareButton, color: status ? "primary.main" : "inherit" }}>
                  {status ? <RiBookmarkFill size={28} /> : <RiBookmarkLine size={28} />}
               </IconButton>
            </Tooltip>
            <SaveToList item={"t:" + title.key} sx={squareButton} />
            {/* Ролик: ссылка на оригинал из Google Таблицы */}
            {title.url && (
               <Tooltip title="Оригинал ролика">
                  <IconButton aria-label="Оригинал ролика" href={title.url} target="_blank" rel="noopener" sx={squareButton}>
                     <RiExternalLinkLine size={26} />
                  </IconButton>
               </Tooltip>
            )}
            {canPlay && (
               <>
                  <Tooltip title={v.muted ? "Включить звук" : "Выключить звук"}>
                     <IconButton aria-label={v.muted ? "Включить звук" : "Выключить звук"} onClick={v.toggleSound} sx={squareButton}>
                        {v.muted ? <RiVolumeMuteLine size={28} /> : <RiVolumeUpLine size={28} />}
                     </IconButton>
                  </Tooltip>
                  <Tooltip title="На весь экран">
                     <IconButton aria-label="На весь экран" onClick={v.fullscreen} sx={squareButton}>
                        <RiFullscreenLine size={28} />
                     </IconButton>
                  </Tooltip>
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

// Кто реагировал: аватарка — ник, под ним год, сколько посмотрено и оценка. Ссылка — каталог стримера с этим тайтлом
function ReactionsDialog({ open, onClose, title, reactions }) {
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { bgcolor: "#141416", border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "16px" } } }}>
         <Stack direction="row" sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1 }}>
            <Typography sx={{ flex: 1, fontWeight: 600, fontSize: 18 }}>Реакции · {title.title}</Typography>
            <IconButton aria-label="Закрыть" onClick={onClose}>
               <RiCloseLine size={22} />
            </IconButton>
         </Stack>
         <Stack sx={{ px: 1.5, pb: 2, gap: 0.5 }}>
            {reactions.map((r) => (
               <Stack
                  key={r.streamer.id}
                  direction="row"
                  component="a"
                  href={titleHref(r.streamer.id, title)}
                  onClick={onClose}
                  sx={{ alignItems: "center", gap: 1.5, p: 1, borderRadius: "12px", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
               >
                  <StreamerAvatar streamer={r.streamer} size={48} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                     <Typography sx={{ fontWeight: 700, fontSize: 16 }}>{r.streamer.handle || r.streamer.name}</Typography>
                     <Typography sx={{ color: "text.secondary", fontSize: 13 }}>
                        {[r.year, r.percent != null && `посмотрено ${r.percent}%`, count(r.streams, "запись", "записи", "записей")].filter(Boolean).join(" · ")}
                     </Typography>
                  </Box>
                  {r.rating != null && (
                     <Pill color="#3BB33B" icon={<RiStarFill size={14} />} title="Оценка">
                        {r.rating}
                     </Pill>
                  )}
               </Stack>
            ))}
         </Stack>
      </Dialog>
   );
}

// ---------------- «Сезоны и серии» ----------------

function SeasonsPanel({ title, seasons, seen = [], onPlay, mobile, initialSeason }) {
   const scope = useRef(null);
   const [active, setActive] = useState(() => (seasons.find((s) => s.number === initialSeason) || seasons.find((s) => s.watched > 0) || seasons[0] || {}).number);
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
                  <Typography sx={{ fontWeight: 600, mb: 1, fontSize: 14, letterSpacing: "0.04em" }}>СЕЗОН</Typography>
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
                              fontWeight: 600,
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
                        fontWeight: 600,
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

function DetailsPanel({ title, kp, streamer, onPlay }) {
   const facts = [
      ["Тип", TYPE_LABELS[title.type]],
      ["Год", (kp && kp.releaseYears && kp.releaseYears[0] && kp.releaseYears[0].end ? `${kp.releaseYears[0].start}–${kp.releaseYears[0].end}` : title.year) || null],
      ["Страна", kp && kp.countries && kp.countries.join(", ")],
      ["Жанр", ((kp && kp.genres) || title.genres || []).join(", ")],
      ["Слоган", kp && kp.slogan && `«${kp.slogan}»`],
      ["Возраст", kp && kp.ageRating != null && `${kp.ageRating}+`],
      ["Длительность", kp && (kp.movieLength ? `${kp.movieLength} мин` : kp.seriesLength ? `${kp.seriesLength} мин серия` : null)],
      [
         title.ratingFrom === "imdb" ? "IMDb" : title.ratingFrom === "kinorium" ? "Кинориум" : "Кинопоиск",
         kp && kp.rating ? `${kp.rating}${kp.votes ? ` (${kp.votes.toLocaleString("ru-RU")} оценок)` : ""}` : title.rating,
      ],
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
               {title.imdb && (
                  <Button href={`https://www.imdb.com/title/${title.imdb}/`} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />} sx={{ bgcolor: alpha("#f5c518", 0.15), color: "#f5c518" }}>
                     IMDb
                  </Button>
               )}
               {title.kinorium && (
                  <Button href={`https://ru.kinorium.com/${title.kinorium}/`} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />} sx={{ bgcolor: alpha("#22b5e8", 0.15), color: "#5cc8ee" }}>
                     Кинориум
                  </Button>
               )}
               {kp && kp.trailer && (
                  <Button href={kp.trailer} target="_blank" rel="noopener" startIcon={<RiYoutubeFill size={18} />} sx={{ bgcolor: alpha("#fff", 0.08), color: "text.primary" }}>
                     Трейлер
                  </Button>
               )}
               {title.url && (
                  <Button href={title.url} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />} sx={{ bgcolor: alpha("#fff", 0.08), color: "text.primary" }}>
                     Оригинал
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
                  <Box key={w.stream.id + i} data-anim>
                  <Box
                     component="a"
                     href={streamHref(w.stream.streamer || streamer.id, w.stream.id)}
                     onClick={(e) => {
                        // Обычный клик — играет тут же, в блоке; Ctrl/⌘-клик — страница записи в новой вкладке
                        if (!onPlay || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        onPlay(w.stream, w.start || null);
                     }}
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
                           {[formatDate(w.stream.date), episodesLabel(w), segmentLabel(w) || formatDuration(w.stream.duration)].filter(Boolean).join(" · ")}
                        </Typography>
                     </Box>
                  </Box>
                  {/* Ещё ссылки на этот кусок из Google Таблицы: нарезки, перезаливы */}
                  {w.sources.length > 0 && (
                     <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", pl: { xs: 1, sm: "152px" }, mt: -0.25, mb: 0.5 }}>
                        {w.sources.map((source) => {
                           const src = typeof source === "string" ? { url: source } : source;
                           const where = Sheet.platform(src.url);
                           // Значок площадки / ник: из таблицы («Маркин https://…»), из ссылки (@ник) или название площадки
                           const nick = src.name || Sheet.nickOf(src.url);
                           return (
                              <Button
                                 key={src.url}
                                 size="small"
                                 href={src.url}
                                 target="_blank"
                                 rel="noopener"
                                 title={src.url}
                                 startIcon={where.icon ? <LinkIcon icon={where.icon} size={18} /> : <RiExternalLinkLine size={16} />}
                                 sx={{ minHeight: 0, py: 0.25, px: 1, fontSize: 13, color: "text.primary", bgcolor: alpha("#fff", 0.06), textTransform: "none", "& .MuiButton-startIcon": { mr: 0.75 } }}
                              >
                                 {nick || where.name}
                              </Button>
                           );
                        })}
                     </Stack>
                  )}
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
         sx={{ alignItems: "center", gap: 0.5, px: 1, height: 26, borderRadius: "8px", border: `1.5px solid ${color || alpha("#fff", 0.35)}`, color: color || "text.primary", fontWeight: 600, fontSize: 14 }}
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
   // Начало куска из Google Таблицы — время первой серии этого куска
   const sheetTimes = new Map();
   for (const w of title.watch) {
      if (!w.start || !w.episodes.length) continue;
      const key = (w.season || 1) + ":" + Math.min(...w.episodes);
      if (!sheetTimes.has(key)) sheetTimes.set(key, w.start);
   }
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
            return { number: n, name: names.get(n), stream: (manualEp && manualEp.stream) || onStreams.get(n) || null, time: (manualEp && manualEp.time) || sheetTimes.get(number + ":" + n) };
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

// Кусок записи из Google Таблицы: «12:30–1:40:00»
function segmentLabel(w) {
   if (!w.start && !w.end) return "";
   return (w.start ? formatTime(w.start) : "0:00") + (w.end ? "–" + formatTime(w.end) : "");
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

// Кто ещё из стримеров смотрел этот тайтл (каталоги других грузятся только при открытии карточки).
// [{ streamer, streams, year, percent, rating }] — первым текущий стример
function useReactions(title, streamer, streamers, stats) {
   const [others, setOthers] = useState([]);
   useEffect(() => {
      let alive = true;
      const rest = (streamers || []).filter((s) => s.id !== streamer.id);
      Promise.all(
         rest.map((s) =>
            loadJson(`${s.id}/catalog.json`)
               .then((catalog) => {
                  const hit = (catalog.titles || []).find((t) => t.key === title.key);
                  if (!hit) return null;
                  const episodes = new Set((hit.watch || []).flatMap((w) => (w.ep || []).map((n) => `${w.season || 1}:${n}`)));
                  const percent = stats.total > 1 ? Math.min(100, Math.round((episodes.size / stats.total) * 100)) : (hit.watch || []).length ? 100 : null;
                  return { streamer: s, streams: (hit.watch || []).length, year: String(hit.lastDate || "").slice(0, 4), percent, rating: hit.zhmilRating ?? hit.rating ?? null };
               })
               .catch(() => null)
         )
      ).then((list) => alive && setOthers(list.filter(Boolean)));
      return () => {
         alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [title.key, streamer.id, streamers, stats.total]);
   const own = { streamer, streams: title.watch.length, year: String(title.lastDate || "").slice(0, 4), percent: stats.percent, rating: title.zhmilRating ?? null };
   return title.watch.length ? [own, ...others] : others;
}

function toggleSeenOnce(key, season, number, seen) {
   const list = seen[key] || [];
   if (!list.includes(`${season}:${number}`)) toggleSeen(key, season, number);
}
