/*
 * Карточка тайтла — фильм, сериал, аниме, игра. Вид общий с записями стримов (components/MediaCard.jsx):
 *   слева — когда смотрели, название, оценки КП и Ж, описание, серии (компактно, нажал — играет), где лежит
 *   (VK Видео · дата, нарезки с метками «чистая»), кто ещё реагировал, кнопки СМОТРЕТЬ / Буду смотреть / в плейлист;
 *   справа — видео без кнопок плеера (5 секунд кадр, потом само без звука).
 *   «Серии» — все сезоны сеткой; «Детали» — описание, факты и все просмотры таблицей (или карточками).
 *   «✎ Править» — время, серии, источники, оценка → сразу на сайте и в Google Таблицу.
 * Блоком под рядом, где нажали обложку; hero — вместо главного слайдера (раскрывается на его месте).
 * На телефоне: сверху видео, ниже текст. Адрес каталога с ключом тайтла открывает карточку сразу.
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
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { watchUrl } from "./VideoPlayer.jsx";
import { useInlineVideo, squareButton } from "./InlineShell.jsx";
import MediaCard, { Kicker, SourceLine, ReactionsLine, CardActions, watchedLabel } from "./MediaCard.jsx";
import EditPiece from "./EditPiece.jsx";
import { ScoreBadge, StreamerAvatar, ColoredTitle, InlinePanel, LinkIcon, BrandIcon, color } from "../kit";
import Sheet from "../lib/sheet.js";
import { useJson, watchedSeasons, heroImage } from "../lib/data.js";
import { useReactionIndex, reactionsFor, sampleHref } from "../lib/reactions.js";
import { useStore, KEYS, toggleSeen, setPref } from "../lib/store.js";
import { introInfo, hasTimecodes, mainSourceOf } from "../lib/intro.js";
import { TYPE_LABELS, isSeriesType, formatDate, formatDuration, formatTime, toSeconds, plural, count } from "../lib/format.js";
import { streamHref, titleHref, franchiseHref } from "../lib/router.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiCloseLine, RiStarFill, RiCheckLine, RiExternalLinkLine, RiPlayFill, RiPencilLine, RiTableLine, RiLayoutGridLine } from "../lib/icons.js";

// initialEpisode — серия из адреса ({ season, episode } или { part } у игр); onEpisode — выбрали другую (для адреса)
// hero — карточка на месте главного слайдера; autoPlay — открыли кнопкой «Смотреть»: сразу заставка и видео
export default function TitlePanel({ titleKey, data, cat = null, streamer, streamers, onClose, initialEpisode = null, onEpisode, bleed = true, hero = false, autoPlay = false, slider = null }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const title = (data && titleKey && data.titleByKey.get(titleKey)) || null;
   if (!title) return null;
   const view = (
      <TitleView
         key={title.key}
         title={title}
         data={data}
         cat={cat}
         streamer={streamer}
         streamers={streamers}
         mobile={mobile}
         hero={hero && !mobile}
         autoPlay={autoPlay}
         onClose={onClose}
         slider={slider}
         initialEpisode={initialEpisode}
         onEpisode={onEpisode}
      />
   );
   if (hero && !mobile) return view;

   return (
      <InlinePanel
         openKey={title.key}
         label={title.title}
         sx={{
            bgcolor: "#000",
            overflow: "hidden",
            // Компьютер: блок на всю ширину экрана, от края до края (как экран в зале), без скруглений
            ...(mobile
               ? { border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-md)" }
               : {
                    mx: bleed ? "calc(-1 * var(--page-pad))" : 0,
                    borderTop: `1px solid ${alpha("#fff", 0.1)}`,
                    borderBottom: `1px solid ${alpha("#fff", 0.1)}`,
                    borderRadius: bleed ? 0 : "8px",
                 }),
         }}
      >
         {view}
      </InlinePanel>
   );
}

// Где лежит кусок: площадка записи с датой + ссылки из таблицы (ник, метка)
export function pieceSources(w, streamer) {
   const main = mainSourceOf(w.stream, streamer);
   return [
      // Одна плашка на источник: значок площадки, @ник и дата реакции (дата записи стрима)
      { url: watchUrl(w.stream), icon: main.icon, name: main.name, who: main.who, date: w.stream.date, main: true },
      ...(w.sources || []).map((src) => {
         const x = typeof src === "string" ? { url: src } : src;
         const p = Sheet.platform(x.url);
         return { url: x.url, icon: p.icon, name: p.name, who: x.name || x.who || Sheet.nickOf(x.url), date: x.date || w.stream.date, label: x.label || "" };
      }),
   ];
}

function TitleView({ title, data, cat, streamer, streamers, mobile, hero, autoPlay, onClose, slider, initialEpisode, onEpisode }) {
   const root = useRef(null);
   const [tab, setTab] = useState("about");
   const [reactionsOpen, setReactionsOpen] = useState(false);
   const [editing, setEditing] = useState(false);
   const { data: kp } = useJson(title.kp ? `kp/${title.kp}.json` : null);
   const positions = useStore(KEYS.watch);
   const seen = useStore(KEYS.seen);

   const seasons = useMemo(() => buildSeasons(title, kp, data), [title, kp, data]);
   const series = isSeriesType(title.type) || seasons.length > 1 || (seasons[0] && seasons[0].total > 1);
   const stats = watchStats(seasons, title);
   const reactions = useReactions(title, streamer, streamers, stats);
   const others = reactions.filter((r) => r.streamer.id !== streamer.id);

   // Записи тайтла по порядку: 1-я — самая первая (части прохождения у игр)
   const parts = useMemo(
      () => Array.from(new Map(title.watch.map((w) => [w.stream.id, w.stream])).values()).sort((a, b) => String(a.date || "").localeCompare(String(b.date || ""))),
      [title]
   );
   // Кусок записи по записи и серии — для заставки, источников и правок
   const pieceFor = (stream, episode) =>
      title.watch.find((w) => w.stream.id === stream.id && (!episode || (w.season || 1) === episode.season) && (!episode || !w.episodes.length || w.episodes.includes(episode.number))) ||
      title.watch.find((w) => w.stream.id === stream.id) ||
      null;
   const introFor = (piece) => (piece && hasTimecodes(piece) ? introInfo({ title, piece, streamer, kp }) : null);

   const firstEp = firstEpisode(seasons) || (title.watch[0] && { stream: title.watch[0].stream, time: title.watch[0].start || 0 });
   const firstPiece = firstEp ? pieceFor(firstEp.stream, firstEp.episode) : null;
   const first = firstEp && { stream: firstEp.stream, start: firstEp.time ? toSeconds(firstEp.time) : null, episode: firstEp.episode || null, intro: introFor(firstPiece) };
   const v = useInlineVideo({ root, first, positions, mobile });

   // Серия из сетки, полосы серий или «Деталей»: заставка (если есть таймкоды) и видео со звуком, вкладка — «Обзор»
   const play = (stream, start = null, episode = null, fromAddress = false) => {
      if (!stream) return;
      if (!fromAddress && onEpisode) {
         if (episode) onEpisode({ season: episode.season, episode: episode.number });
         else if (title.type === "game") onEpisode({ part: parts.findIndex((s) => s.id === stream.id) + 1 });
      }
      v.startVideo(stream, start, episode, { sound: true, intro: fromAddress ? null : introFor(pieceFor(stream, episode)) });
      if (episode) toggleSeenOnce(title.key, episode.season, episode.number, seen);
      setTab("about");
   };

   // Серия или часть из адреса — включаем сразу (один раз); «Смотреть» в слайдере — заставка и видео
   useEffect(() => {
      if (initialEpisode) {
         if (initialEpisode.season) {
            const season = seasons.find((s) => s.number === initialEpisode.season);
            const ep = season && season.episodes.find((e) => e.number === initialEpisode.episode && e.stream);
            if (ep) play(ep.stream, ep.time ? toSeconds(ep.time) : null, { season: season.number, number: ep.number }, true);
         } else {
            const n = initialEpisode.part || initialEpisode.episode;
            const stream = parts[Math.min(parts.length, Math.max(1, n)) - 1];
            if (stream) play(stream, null, null, true);
         }
      } else if (autoPlay && first) v.watch({ fullscreen: false });
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);

   // Что сейчас в карточке: играющий кусок или тот, что включит «Смотреть»
   const active = (v.video && pieceFor(v.video.stream, v.video.episode)) || firstPiece;
   const nowLabel = v.video
      ? v.video.episode
         ? `${v.video.episode.season} сезон · ${v.video.episode.number} серия`
         : title.type === "game"
           ? `Часть ${parts.findIndex((s) => s.id === v.video.stream.id) + 1} из ${parts.length}`
           : formatDate(v.video.stream.date)
      : "";

   const tabs = [
      { id: "about", label: ABOUT_LABELS[title.type] || "О фильме" },
      ...(series && seasons.length ? [{ id: "seasons", label: "Серии", badge: stats.total > 1 ? `${stats.watched}/${stats.total}` : null }] : []),
      { id: "details", label: "Детали", badge: title.watch.length > 1 ? title.watch.length : null },
   ];
   const editPieces = title.watch.map((w) => ({ w, title }));
   const editIndex = Math.max(0, active ? title.watch.indexOf(active) : 0);

   const about = (
      <TitleAbout
         title={title}
         kp={kp}
         streamer={streamer}
         seasons={seasons}
         series={series}
         stats={stats}
         mobile={mobile}
         v={v}
         canPlay={Boolean(first)}
         active={active}
         franchise={cat ? cat.franchiseOf(title) : null}
         others={others}
         onReactions={() => setReactionsOpen(true)}
         onPlay={play}
         onAllEpisodes={() => setTab("seasons")}
         onEdit={title.watch.length ? () => setEditing({ index: editIndex }) : null}
         seen={seen[title.key]}
      />
   );

   const other =
      tab === "seasons" ? (
         <SeasonsPanel title={title} seasons={seasons} seen={seen[title.key]} onPlay={play} initialSeason={initialEpisode && initialEpisode.season} mobile={mobile} />
      ) : tab === "details" ? (
         <DetailsPanel title={title} kp={kp} streamer={streamer} onPlay={play} onEdit={(i) => setEditing({ index: i })} mobile={mobile} />
      ) : null;

   return (
      <MediaCard
         root={root}
         v={v}
         mobile={mobile}
         hero={hero}
         image={heroImage(title)}
         tabs={tabs}
         tab={tab}
         onTab={setTab}
         onClose={onClose}
         slider={slider}
         onEdit={title.watch.length ? () => setEditing({ index: editIndex }) : null}
         full={{ poster: title.poster, title: title.title, label: nowLabel }}
         about={about}
         other={other}
      >
         <ReactionsDialog open={reactionsOpen} onClose={() => setReactionsOpen(false)} title={title} reactions={reactions} />
         {editing && <EditPiece open onClose={() => setEditing(false)} pieces={editPieces} index={editing.index} streamer={streamer} now={v.video ? v.time : null} />}
      </MediaCard>
   );
}

// Первая вкладка — как на Кинопоиске: «О фильме», «О сериале»…
const ABOUT_LABELS = { film: "О фильме", cartoon: "О мультфильме", series: "О сериале", anime: "О сериале", animated: "О сериале", game: "Об игре", video: "О видео" };

// ---------------- «О фильме» ----------------

function TitleAbout({ title, kp, streamer, seasons, series, stats, mobile, v, canPlay, active, franchise, others, onReactions, onPlay, onAllEpisodes, onEdit, seen }) {
   const [logoFailed, setLogoFailed] = useState(false);
   // Логотип с Кинопоиска; не загрузился — обычное название
   const logo = !logoFailed && ((kp && kp.logo) || title.logo);
   const description = (kp && (kp.shortDescription || kp.slogan)) || title.slogan;
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const age = (kp && kp.ageRating) ?? title.age;
   const dates = title.watch.map((w) => w.stream.date);
   const edited = title.watch.some((w) => w.edited);
   const kicker = [TYPE_LABELS[title.type], active ? `Смотрели ${formatDate(active.stream.date)}` + (new Set(dates).size > 1 ? ` · ещё ${count(new Set(dates).size - 1, "раз", "раза", "раз")}` : "") : watchedLabel(dates)]
      .filter(Boolean)
      .join(" · ");
   const meta = [title.year, genres.join(", ") || null, age != null ? `${age}+` : null, seasons.length > 1 ? count(seasons.length, "сезон", "сезона", "сезонов") : null].filter(Boolean);
   const big = title.title.length > 22;

   return (
      <Stack sx={{ gap: mobile ? 1.5 : 1.75, minHeight: 0 }}>
         <Kicker edited={edited}>{kicker}</Kicker>
         <Box data-anim sx={{ minWidth: 0 }}>
            {logo && !mobile ? (
               <Box component="img" src={logo} alt={title.title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ display: "block", maxWidth: "88%", maxHeight: 104, objectFit: "contain", objectPosition: "left" }} />
            ) : (
               <Typography component="h2" className="clamp-2" sx={{ fontSize: mobile ? 32 : big ? 40 : 54, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.02em", wordBreak: "break-word" }}>
                  {title.title}
               </Typography>
            )}
         </Box>

         <Stack data-anim direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1, color: alpha("#fff", 0.75), fontSize: mobile ? 14 : 16 }}>
            {/* Кинопоиск (нет — IMDb / Кинориум из таблицы) и оценка стримера */}
            <ScoreBadge kind={kp && kp.rating ? "kp" : title.ratingFrom || "kp"} value={(kp && kp.rating) || title.rating} size="sm" />
            {title.zhmilRating != null ? (
               <ScoreBadge kind="streamer" value={title.zhmilRating} letter={streamer.ratingLetter} size="sm" />
            ) : (
               onEdit && (
                  <Tooltip title={`Оценки ${streamer.name} ещё нет — поставить`}>
                     <ButtonBase onClick={onEdit} sx={{ height: 24, px: 0.75, borderRadius: "var(--r-md)", border: "2px dashed", borderColor: (t) => alpha(t.palette.primary.main, 0.6), color: alpha("#fff", 0.6), fontSize: 13, fontWeight: 600, "&:hover": { color: "#fff", borderColor: "primary.main" } }}>
                        {streamer.ratingLetter || "Ж"} +
                     </ButtonBase>
                  </Tooltip>
               )
            )}
            <span>{meta.join(" · ") || TYPE_LABELS[title.type]}</span>
            {title.original && !mobile && (
               <Box component="span" sx={{ color: alpha("#fff", 0.45) }} className="clamp-1">
                  {title.original}
               </Box>
            )}
            {franchise && (
               <Box component="a" href={franchiseHref(franchise.key)} sx={{ display: "inline-flex", alignItems: "center", height: 24, px: 1, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.1), color: "#fff", fontSize: 12, fontWeight: 600, textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.18) } }}>
                  Франшиза «{franchise.name}» ›
               </Box>
            )}
         </Stack>

         {description && (
            <Typography data-anim className="clamp-2" sx={{ fontSize: mobile ? 15 : 17, fontWeight: 500, lineHeight: 1.35, color: alpha("#fff", 0.88), maxWidth: 560 }}>
               {description}
            </Typography>
         )}

         {/* Серии — прямо здесь: нажал — играет */}
         {series && seasons.length > 0 ? (
            <SeasonStrip seasons={seasons} stats={stats} current={v.video && v.video.episode} active={active} seen={seen} onPlay={onPlay} onAll={onAllEpisodes} />
         ) : title.watch.length > 1 ? (
            <Viewings title={title} current={v.video} onPlay={onPlay} />
         ) : null}

         <SourceLine sources={active ? pieceSources(active, streamer) : []} />
         <ReactionsLine reactions={others} onAll={onReactions} hrefOf={(r) => (r.sample ? sampleHref(r, title) : titleHref(r.streamer.id, title))} max={3} />

         <Box sx={{ pt: mobile ? 0.5 : 1 }}>
            <CardActions
               v={v}
               canPlay={canPlay}
               mobile={mobile}
               statusKey={"title:" + title.key}
               item={"t:" + title.key}
               extra={
                  title.url && !mobile ? (
                     <Tooltip title="Оригинал ролика">
                        <IconButton aria-label="Оригинал ролика" href={title.url} target="_blank" rel="noopener" sx={squareButton}>
                           <RiExternalLinkLine size={22} />
                        </IconButton>
                     </Tooltip>
                  ) : null
               }
            />
         </Box>
      </Stack>
   );
}

// Серии одной строкой: «Сезон 1 2 3» и квадратики серий; смотрели — светлые и нажимаются, играет — цветная
function SeasonStrip({ seasons, stats, current, active, seen = [], onPlay, onAll }) {
   const startSeason = (current && current.season) || (active && active.season) || (seasons.find((s) => s.watched > 0) || seasons[0]).number;
   const [number, setNumber] = useState(startSeason);
   const season = seasons.find((s) => s.number === number) || seasons[0];
   const seenSet = new Set(seen);
   return (
      <Box data-anim sx={{ minWidth: 0 }}>
         <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, mb: 0.75, minWidth: 0 }}>
            <Typography component="span" sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.55), mr: 0.75 }}>
               Сезон
            </Typography>
            <Stack direction="row" sx={{ gap: 0.5, overflowX: "auto", scrollbarWidth: "none", minWidth: 0 }}>
               {seasons.map((s) => (
                  <ButtonBase
                     key={s.number}
                     onClick={() => setNumber(s.number)}
                     aria-pressed={s.number === season.number}
                     sx={{ flex: "none", minWidth: 28, height: 26, px: 0.75, borderRadius: "var(--r-xs)", fontSize: 13, fontWeight: 700, color: s.number === season.number ? "#000" : s.watched ? "#fff" : alpha("#fff", 0.4), bgcolor: s.number === season.number ? "#fff" : alpha("#fff", 0.08) }}
                  >
                     {s.number}
                  </ButtonBase>
               ))}
            </Stack>
            <Typography component="span" sx={{ ml: "auto", pl: 1, fontSize: 13, color: alpha("#fff", 0.55), whiteSpace: "nowrap" }}>
               {stats.total > 1 && `смотрели ${stats.watched} из ${stats.total}`}
            </Typography>
            <ButtonBase onClick={onAll} sx={{ fontSize: 13, fontWeight: 600, color: "primary.light", px: 0.75, height: 26, borderRadius: "var(--r-xs)", whiteSpace: "nowrap", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}>
               Все ›
            </ButtonBase>
         </Stack>
         <Stack
            direction="row"
            sx={{ gap: 0.5, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, maskImage: "linear-gradient(90deg, #000 88%, transparent)", pr: 3 }}
         >
            {season.episodes.map((ep) => {
               const playing = current && current.season === season.number && current.number === ep.number;
               const can = Boolean(ep.stream);
               return (
                  <Tooltip key={ep.number} title={[`${ep.number} серия`, ep.name, can ? (ep.time ? `с ${ep.time}` : "смотрели") : "не смотрели"].filter(Boolean).join(" · ")}>
                     <span>
                        <ButtonBase
                           disabled={!can}
                           onClick={() => onPlay(ep.stream, ep.time ? toSeconds(ep.time) : null, { season: season.number, number: ep.number })}
                           sx={{
                              position: "relative",
                              width: 36,
                              height: 36,
                              flex: "none",
                              borderRadius: "var(--r-xs)",
                              fontSize: 14,
                              fontWeight: 700,
                              fontVariantNumeric: "tabular-nums",
                              color: playing ? "primary.contrastText" : can ? "#fff" : alpha("#fff", 0.28),
                              bgcolor: playing ? "primary.main" : can ? alpha("#fff", 0.12) : "transparent",
                              border: "1px solid",
                              borderColor: playing ? "primary.main" : can ? "transparent" : alpha("#fff", 0.1),
                              transition: "background-color .15s, transform .15s",
                              "&:hover": { bgcolor: playing ? "primary.main" : "primary.dark", color: "primary.contrastText", transform: "translateY(-1px)" },
                              "&::after": seenSet.has(`${season.number}:${ep.number}`) && !playing ? { content: '""', position: "absolute", right: 3, top: 3, width: 5, height: 5, borderRadius: "1px", bgcolor: "#3BB33B" } : undefined,
                           }}
                        >
                           {ep.number}
                        </ButtonBase>
                     </span>
                  </Tooltip>
               );
            })}
         </Stack>
      </Box>
   );
}

// Фильм / игра, которые смотрели несколько раз: «▶ 17.11.26 · 1:23–3:10» по одному нажатию
function Viewings({ title, current, onPlay }) {
   const game = title.type === "game";
   const list = game ? title.watch.slice().sort((a, b) => String(a.stream.date || "").localeCompare(String(b.stream.date || ""))) : title.watch;
   return (
      <Box data-anim sx={{ minWidth: 0 }}>
         <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.55), mb: 0.75 }}>
            {game ? `Прохождение · ${count(list.length, "часть", "части", "частей")}` : `Смотрели ${count(list.length, "раз", "раза", "раз")}`}
         </Typography>
         <Stack direction="row" sx={{ gap: 0.5, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, maskImage: "linear-gradient(90deg, #000 88%, transparent)", pr: 3 }}>
            {list.map((w, i) => {
               const on = current && current.stream.id === w.stream.id;
               return (
                  <ButtonBase
                     key={w.stream.id + i}
                     onClick={() => onPlay(w.stream, w.start || null)}
                     sx={{ flex: "none", gap: 0.5, height: 32, px: 1, borderRadius: "var(--r-xs)", fontSize: 13, fontWeight: 600, fontVariantNumeric: "tabular-nums", color: on ? "primary.contrastText" : "#fff", bgcolor: on ? "primary.main" : alpha("#fff", 0.1), "&:hover": { bgcolor: on ? "primary.main" : alpha("#fff", 0.18) } }}
                  >
                     <RiPlayFill size={14} />
                     {[game && `${i + 1}`, formatDate(w.stream.date, { short: true }), segmentLabel(w)].filter(Boolean).join(" · ")}
                  </ButtonBase>
               );
            })}
         </Stack>
      </Box>
   );
}

// Кто реагировал: аватарка — ник, под ним год, сколько посмотрено и оценка. Ссылка — каталог стримера с этим тайтлом
function ReactionsDialog({ open, onClose, title, reactions }) {
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { bgcolor: color.elevated, border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-xl)" } } }}>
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
                  href={r.sample ? sampleHref(r, title) : titleHref(r.streamer.id, title)}
                  target={r.sample ? "_blank" : undefined}
                  rel={r.sample ? "noopener" : undefined}
                  onClick={onClose}
                  sx={{ alignItems: "center", gap: 1.5, p: 1, borderRadius: "var(--r-lg)", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
               >
                  <StreamerAvatar streamer={r.streamer} size={48} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                     <Typography sx={{ fontWeight: 700, fontSize: 16 }}>
                        {r.streamer.handle || r.streamer.name}
                        {r.sample && (
                           <Box component="span" sx={{ ml: 1, fontSize: 11, fontWeight: 600, color: "text.secondary", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                              пример
                           </Box>
                        )}
                     </Typography>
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
                        borderRadius: "var(--r-lg)",
                        font: "inherit",
                        fontSize: mobile ? 22 : 40,
                        fontWeight: 600,
                        letterSpacing: "-0.03em",
                        color: ep.stream ? "#fff" : alpha("#fff", 0.22),
                        bgcolor: isSeen ? alpha("#fff", 0.2) : ep.stream ? "#232329" : "transparent",
                        cursor: ep.stream ? "pointer" : "default",
                        transition: "background-color .15s, transform .15s",
                        "&:hover": ep.stream ? { bgcolor: "primary.main", color: "primary.contrastText", transform: "translateY(-2px)" } : undefined,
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

function DetailsPanel({ title, kp, streamer, onPlay, onEdit, mobile }) {
   const prefs = useStore(KEYS.prefs);
   const view = prefs.details === "cards" ? "cards" : "table";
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

   const links = [
      title.kp && { href: `https://www.kinopoisk.ru/film/${title.kp}/`, label: "Кинопоиск", icon: <BrandIcon name="kp" size={16} /> },
      title.imdb && { href: `https://www.imdb.com/title/${title.imdb}/`, label: "IMDb", bg: alpha("#f5c518", 0.15), color: "#f5c518" },
      title.kinorium && { href: `https://ru.kinorium.com/${title.kinorium}/`, label: "Кинориум", bg: alpha("#22b5e8", 0.15), color: "#5cc8ee" },
      kp && kp.trailer && { href: kp.trailer, label: "Трейлер", icon: <BrandIcon name="yt" size={18} /> },
      title.url && { href: title.url, label: "Оригинал" },
   ].filter(Boolean);

   return (
      <Stack direction={{ xs: "column", lg: "row" }} sx={{ gap: { xs: 3, lg: 6 } }}>
         <Box sx={{ flex: "0 1 460px", minWidth: 0 }}>
            <Typography data-anim sx={{ fontSize: { xs: 26, md: 32 }, fontWeight: 700, lineHeight: 1.1, mb: 1.5 }}>
               {title.title}
            </Typography>
            <Typography data-anim sx={{ color: "text.secondary", fontSize: 16, lineHeight: 1.6, whiteSpace: "pre-line" }}>
               {(kp && kp.description) ||
                  (title.kp ? "Описание загружается…" : "Описания пока нет: запусти npm run sync с ключом KP_TOKEN — подтянутся постер, слоган, описание и серии с Кинопоиска.")}
            </Typography>
            <Box data-anim component="dl" sx={{ display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 3, rowGap: 1, mt: 2.5, mb: 0, fontSize: 15 }}>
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
            <Stack data-anim direction="row" sx={{ gap: 1, mt: 2.5, flexWrap: "wrap" }}>
               {links.map((l) => (
                  <Button key={l.label} href={l.href} target="_blank" rel="noopener" startIcon={l.icon} endIcon={l.icon ? null : <RiExternalLinkLine size={16} />} sx={{ borderRadius: "var(--r-sm)", bgcolor: l.bg || alpha("#fff", 0.08), color: l.color || "text.primary" }}>
                     {l.label}
                  </Button>
               ))}
            </Stack>
         </Box>

         <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 1, mb: 1.5 }}>
               <Typography sx={{ fontSize: 20, fontWeight: 700, flex: 1 }}>
                  Смотрели на {title.watch.length > 1 ? count(title.watch.length, "стриме", "стримах", "стримах") : "стриме"}
               </Typography>
               <ViewToggle view={view} />
            </Stack>
            {!title.watch.length && <Typography sx={{ color: "text.secondary" }}>Записи с реакцией скоро появятся.</Typography>}
            {view === "table" ? (
               <WatchTable title={title} streamer={streamer} onPlay={onPlay} onEdit={onEdit} mobile={mobile} />
            ) : (
               <WatchCards title={title} streamer={streamer} onPlay={onPlay} />
            )}
         </Box>
      </Stack>
   );
}

// Таблица / карточки — запоминается
function ViewToggle({ view }) {
   const item = (id, icon, label) => (
      <Tooltip title={label}>
         <IconButton aria-label={label} aria-pressed={view === id} onClick={() => setPref("details", id)} sx={{ width: 36, height: 36, borderRadius: "var(--r-xs)", color: view === id ? "#fff" : alpha("#fff", 0.5), bgcolor: view === id ? alpha("#fff", 0.14) : "transparent" }}>
            {icon}
         </IconButton>
      </Tooltip>
   );
   return (
      <Stack direction="row" sx={{ gap: 0.25, p: 0.25, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.05) }}>
         {item("table", <RiTableLine size={18} />, "Таблицей")}
         {item("cards", <RiLayoutGridLine size={18} />, "Карточками")}
      </Stack>
   );
}

// Все просмотры таблицей: дата, запись (название видно целиком), серии, время, источники; ▶ — играет тут же, ✎ — править
function WatchTable({ title, streamer, onPlay, onEdit, mobile }) {
   const head = { fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: alpha("#fff", 0.5), py: 1, px: 1.25, textAlign: "left", whiteSpace: "nowrap", borderBottom: `1px solid ${alpha("#fff", 0.12)}` };
   const cell = { py: 1, px: 1.25, fontSize: 14, verticalAlign: "middle", borderBottom: `1px solid ${alpha("#fff", 0.06)}` };
   return (
      <Box data-anim sx={{ overflowX: "auto", border: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.35) }}>
         <Box component="table" sx={{ width: 1, borderCollapse: "collapse", minWidth: mobile ? 640 : 0 }}>
            <thead>
               <tr>
                  <Box component="th" sx={{ ...head, width: 40 }} />
                  <Box component="th" sx={head}>
                     Дата
                  </Box>
                  <Box component="th" sx={head}>
                     Запись
                  </Box>
                  <Box component="th" sx={head}>
                     Серии
                  </Box>
                  <Box component="th" sx={head}>
                     С — По
                  </Box>
                  <Box component="th" sx={head}>
                     Источники
                  </Box>
                  <Box component="th" sx={{ ...head, width: 40 }} />
               </tr>
            </thead>
            <tbody>
               {title.watch.map((w, i) => (
                  <Box component="tr" key={w.stream.id + i} sx={{ "&:hover": { bgcolor: alpha("#fff", 0.04) }, "&:hover .row-actions": { opacity: 1 } }}>
                     <Box component="td" sx={{ ...cell, pr: 0 }}>
                        <IconButton aria-label="Смотреть" onClick={() => onPlay(w.stream, w.start || null, w.episodes.length ? { season: w.season || 1, number: Math.min(...w.episodes) } : null)} sx={{ width: 32, height: 32, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.08), "&:hover": { bgcolor: "primary.main", color: "primary.contrastText" } }}>
                           <RiPlayFill size={16} />
                        </IconButton>
                     </Box>
                     <Box component="td" sx={{ ...cell, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.8) }}>
                        {formatDate(w.stream.date, { short: true })}
                     </Box>
                     <Box component="td" sx={{ ...cell, minWidth: 220 }}>
                        <Box component="a" href={streamHref(w.stream.streamer || streamer.id, w.stream.id)} sx={{ color: "#fff", textDecoration: "none", fontWeight: 600, "&:hover": { textDecoration: "underline" } }}>
                           <ColoredTitle text={w.stream.shortTitle} />
                        </Box>
                        {w.edited && (
                           <Box component="span" sx={{ ml: 0.75, fontSize: 11, px: 0.5, borderRadius: "3px", bgcolor: alpha("#ffb020", 0.18), color: "#ffc24d" }}>
                              правка
                           </Box>
                        )}
                     </Box>
                     <Box component="td" sx={{ ...cell, whiteSpace: "nowrap", color: alpha("#fff", 0.8) }}>
                        {w.episodes.length ? Sheet.formatEpisodes(w.season, w.episodes) : "—"}
                     </Box>
                     <Box component="td" sx={{ ...cell, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.8) }}>
                        {segmentLabel(w) || formatDuration(w.stream.duration) || "—"}
                     </Box>
                     <Box component="td" sx={cell}>
                        <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
                           {pieceSources(w, streamer).map((s) => (
                              <Tooltip key={s.url} title={s.url}>
                                 <Box component="a" href={s.url} target="_blank" rel="noopener" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, height: 26, pl: 0.25, pr: 0.75, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.07), color: "inherit", textDecoration: "none", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", "&:hover": { bgcolor: alpha("#fff", 0.15) } }}>
                                    <LinkIcon icon={s.icon} size={18} mono />
                                    {s.who || s.name}
                                    {s.label && <Box component="span" sx={{ color: "#6fdc6f" }}>· {s.label}</Box>}
                                 </Box>
                              </Tooltip>
                           ))}
                        </Stack>
                     </Box>
                     <Box component="td" sx={{ ...cell, pl: 0 }}>
                        <IconButton className="row-actions" aria-label="Править" onClick={() => onEdit(i)} sx={{ width: 32, height: 32, borderRadius: "var(--r-xs)", opacity: mobile ? 1 : 0.35, transition: "opacity .2s" }}>
                           <RiPencilLine size={16} />
                        </IconButton>
                     </Box>
                  </Box>
               ))}
            </tbody>
         </Box>
      </Box>
   );
}

// Карточками: превью записи 16:9, название, дата и серии
function WatchCards({ title, streamer, onPlay }) {
   return (
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 2 }}>
         {title.watch.map((w, i) => (
            <Box key={w.stream.id + i} data-anim sx={{ minWidth: 0 }}>
               <Box
                  component="a"
                  href={streamHref(w.stream.streamer || streamer.id, w.stream.id)}
                  onClick={(e) => {
                     if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                     e.preventDefault();
                     onPlay(w.stream, w.start || null);
                  }}
                  sx={{ display: "block", color: "inherit", textDecoration: "none", "&:hover .thumb": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 } }}
               >
                  <Box className="thumb" sx={{ position: "relative", aspectRatio: "16 / 9", borderRadius: "var(--r-sm)", overflow: "hidden", bgcolor: "#1b1b24" }}>
                     {w.stream.image && <Box component="img" src={w.stream.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                     <Box sx={{ position: "absolute", left: 6, bottom: 6, display: "flex", alignItems: "center", gap: 0.5, px: 0.75, height: 24, borderRadius: "var(--r-xs)", bgcolor: alpha("#000", 0.75), fontSize: 12, fontWeight: 700 }}>
                        <RiPlayFill size={14} /> {segmentLabel(w) || formatDuration(w.stream.duration)}
                     </Box>
                  </Box>
                  <Typography sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, mt: 1 }} className="clamp-2">
                     <ColoredTitle text={w.stream.shortTitle} />
                  </Typography>
                  <Typography sx={{ fontSize: 13, color: "text.secondary", mt: 0.5 }}>{[formatDate(w.stream.date), episodesLabel(w)].filter(Boolean).join(" · ")}</Typography>
               </Box>
            </Box>
         ))}
      </Box>
   );
}

// ---------------- помощники ----------------

function Pill({ children, icon, color, title }) {
   return (
      <Stack
         direction="row"
         title={title}
         sx={{ alignItems: "center", gap: 0.5, px: 1, height: 26, borderRadius: "var(--r-md)", border: `1.5px solid ${color || alpha("#fff", 0.35)}`, color: color || "text.primary", fontWeight: 600, fontSize: 14 }}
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

// Кто из стримеров реагировал на тайтл: [{ streamer, streams, year, percent, rating, sample? }] — первым текущий стример.
// Каталоги других берутся из общего индекса (lib/reactions.js); в разработке — с примерами
function useReactions(title, streamer, streamers, stats) {
   useReactionIndex(streamers);
   const others = reactionsFor(title.key, streamer.id).map((r) => {
      if (!r.hit) return { ...r, percent: null };
      const episodes = new Set((r.hit.watch || []).flatMap((w) => (w.ep || []).map((n) => `${w.season || 1}:${n}`)));
      const percent = stats.total > 1 ? Math.min(100, Math.round((episodes.size / stats.total) * 100)) : 100;
      return { ...r, percent };
   });
   const own = { streamer, streams: title.watch.length, year: String(title.lastDate || "").slice(0, 4), percent: stats.percent, rating: title.zhmilRating ?? null };
   return title.watch.length ? [own, ...others] : others;
}

function toggleSeenOnce(key, season, number, seen) {
   const list = seen[key] || [];
   if (!list.includes(`${season}:${number}`)) toggleSeen(key, season, number);
}
