/*
 * Карточка тайтла — фильм, сериал, аниме, игра. Вид общий с записями стримов (components/MediaCard.jsx):
 *   слева — логотип (или название), оценка КП, описание, серии одной строкой (нажал — окно: сезоны с % просмотра →
 *   серии), где лежит (VK Видео · дата, нарезки с метками «чистая»), кто ещё реагировал,
 *   кнопки СМОТРЕТЬ / Буду смотреть / Смотреть сейчас и оценка стримера;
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
import MediaCard, { ReactionsLine, CardActions, ScoreTile } from "./MediaCard.jsx";
import EditPiece from "./EditPiece.jsx";
import EndCard from "./EndCard.jsx";
import { saveEdit } from "../lib/edits.js";
import { Rating, StreamerAvatar, ColoredTitle, FocusTitle, InlinePanel, LinkIcon, BrandIcon, StarRating, ZhLogo, color } from "../kit";
import Sheet from "../lib/sheet.js";
import { useJson, watchedSeasons, heroImage } from "../lib/data.js";
import { useReactionIndex, reactionsFor, sampleHref } from "../lib/reactions.js";
import { useStore, KEYS, toggleSeen, setPref, setStatus } from "../lib/store.js";
import { DEV } from "../lib/dev.js";
import { introInfo, hasTimecodes, mainSourceOf } from "../lib/intro.js";
import { TYPE_LABELS, isSeriesType, formatDate, formatDuration, formatTime, toSeconds, plural, count } from "../lib/format.js";
import { streamHref, titleHref, franchiseHref, navigate } from "../lib/router.js";
import CatLinks from "../lib/links.js";
import TitleParser from "../lib/parser.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiCloseLine, RiStarFill, RiCheckLine, RiExternalLinkLine, RiPlayFill, RiPencilLine, RiTableLine, RiLayoutGridLine, RiArrowLeftLine, RiArrowRightSLine, RiStackLine, RiArrowDownSLine, RiBookmarkLine, RiBookmarkFill, RiShareLine } from "../lib/icons.js";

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
      <InlinePanel className="z-title-panel"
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
   const [seasonsOpen, setSeasonsOpen] = useState(false);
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
   const first = firstEp && { stream: firstEp.stream, start: firstEp.time ? toSeconds(firstEp.time) : null, end: (firstPiece && firstPiece.end) || null, episode: firstEp.episode || null, intro: introFor(firstPiece) };
   const v = useInlineVideo({ root, first, positions, mobile, hero });

   // Серия из сетки, полосы серий или «Деталей»: заставка (если есть таймкоды) и видео со звуком, вкладка — «Обзор»
   const play = (stream, start = null, episode = null, fromAddress = false) => {
      if (!stream) return;
      if (!fromAddress && onEpisode) {
         if (episode) onEpisode({ season: episode.season, episode: episode.number });
         else if (title.type === "game") onEpisode({ part: parts.findIndex((s) => s.id === stream.id) + 1 });
      }
      const piece = pieceFor(stream, episode);
      v.startVideo(stream, start, episode, { sound: true, intro: fromAddress ? null : introFor(piece), end: (piece && piece.end) || null });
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
      } else if (autoPlay && first) v.watch({ fullscreen: true }); // браузер может не дать (давно нажимали) — тогда в карточке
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

   // Вкладки — по центру: «О фильме» и «Детали» (серии — строкой «Сезоны» внизу описания, окно со списком)
   const tabs = [
      { id: "about", label: ABOUT_LABELS[title.type] || "О фильме" },
      { id: "details", label: "Детали", badge: title.watch.length > 1 ? title.watch.length : null },
   ];
   const statuses = useStore(KEYS.status);
   const statusKey = "title:" + title.key;
   const [viewingsOpen, setViewingsOpen] = useState(false);
   const editPieces = title.watch.map((w) => ({ w, title }));
   const editIndex = Math.max(0, active ? title.watch.indexOf(active) : 0);

   // Звёзды на весь экран — оценка стримера: правка куска, который играет (уходит в список правок у поиска)
   const [myRating, setMyRating] = useState(title.zhmilRating ?? "");
   const rate = (value) => {
      if (!active) return;
      setMyRating(value);
      const row = active.row || null;
      const target = { row, s: active.stream.id, key: title.key, t0: (active.t0 ?? active.start) || 0 };
      const identity = row
         ? {}
         : { identity: { who: streamer.name || "", rec: active.stream.id, date: active.stream.date ? active.stream.date.split("-").reverse().join(".") : "", name: title.title, type: (Sheet.TYPE_NAMES && Sheet.TYPE_NAMES[title.type]) || "" } };
      saveEdit({ ...target, ...identity }, { rating: value }, { rating: title.zhmilRating != null ? String(title.zhmilRating) : "" });
   };

   // Рекомендация с экрана «что дальше»: из полного экрана — в карточку того тайтла, и сразу «Смотреть»
   const openOther = (other) => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      navigate(titleHref(streamer.id, other), { state: { play: true } });
   };
   const endPiece = v.video ? pieceFor(v.video.stream, v.video.episode) : null;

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
         onEdit={title.watch.length ? () => setEditing({ index: editIndex }) : null}
         seen={seen[title.key]}
         seasonsOpen={seasonsOpen}
         setSeasonsOpen={setSeasonsOpen}
      />
   );

   // Части записи, которая играет: «0:00 Подкаст», «1:12:05 х/ф Казино» — списком слева вверху на весь экран
   const playing = v.video ? v.video.stream : null;
   const chapters = useMemo(() => {
      if (!playing) return [];
      return CatLinks.streamParts(playing, { Parser: TitleParser, titles: (data && data.titlesByStream.get(playing.id)) || [], playlists: [], chapters: [], tagRules: [], cleanTitle: () => playing.shortTitle || playing.title }).filter((p) => p.time !== null);
   }, [playing, data]);
   const fullChapters = playing
      ? {
           source: mainSourceOf(playing, streamer),
           date: playing.date ? watchDate(playing.date) : "",
           items: chapters.map((p) => ({ time: p.time, label: p.label, mine: Boolean(p.title && p.title.key === title.key), onClick: () => v.startVideo(playing, p.time, null, { sound: true }) })),
        }
      : null;

   // Поделиться моментом: ссылка на запись с текущей секундой (или просто на тайтл, если видео не играет)
   const shareMoment = () => {
      const at = v.video && !v.muted ? Math.floor(v.time()) : null;
      const url = v.video && at ? window.location.origin + streamHref(streamer.id, v.video.stream.id, at) : window.location.href;
      if (navigator.share) navigator.share({ title: title.title, url }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
   };

   // На весь экран, рядом с ✕: в «Буду смотреть», поделиться, править
   const bookmarked = statuses[statusKey] === "watchlist";
   const fullActions = [
      { label: bookmarked ? "Убрать из «Буду смотреть»" : "Буду смотреть", icon: bookmarked ? <RiBookmarkFill size={24} /> : <RiBookmarkLine size={24} />, active: bookmarked, onClick: () => setStatus(statusKey, bookmarked ? null : "watchlist") },
      { label: "Поделиться этим моментом", icon: <RiShareLine size={24} />, onClick: shareMoment },
      ...(title.watch.length
         ? [
              {
                 label: "Править",
                 icon: <RiPencilLine size={24} />,
                 // Окно правки — поверх страницы, а не полного экрана: сначала выходим из него
                 onClick: () => {
                    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
                    setEditing({ index: editIndex });
                 },
              },
           ]
         : []),
   ];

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
         corner={!mobile && active ? <WatchCorner title={title} piece={active} streamer={streamer} onOpen={() => setViewingsOpen(true)} /> : null}
         afterTabs={
            DEV && active && title.watch.length ? (
               <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, height: 36, px: 1.25, bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", borderRadius: "2px" }} title={`Оценка ${streamer.name}: поставь — правка попадёт в список правок`}>
                  <ZhLogo size={12} />
                  <StarRating value={myRating} onChange={rate} size={16} />
               </Stack>
            ) : null
         }
         bottom={
            !mobile && series && seasons.length > 0 ? <SeasonLine seasons={seasons} stats={stats} current={v.video && v.video.episode} onOpen={() => setSeasonsOpen(true)} /> : null
         }
         full={{
            actions: fullActions,
            chapters: fullChapters,
            poster: title.poster,
            logo: (kp && kp.logo) || title.logo,
            title: title.title,
            label: nowLabel,
            rating: myRating,
            onRate: active && title.watch.length ? rate : null,
            letter: streamer.ratingLetter || "Ж",
            name: streamer.name,
         }}
         about={about}
         other={other}
         otherScroll={tab !== "details"}
         endCard={
            v.ended && endPiece ? <EndCard title={title} piece={{ ...endPiece, end: v.time() }} data={data} mobile={mobile} onContinue={v.continueStream} onClose={v.closeEnd} onOpen={openOther} /> : null
         }
      >
         <ReactionsDialog open={reactionsOpen} onClose={() => setReactionsOpen(false)} title={title} reactions={reactions} logo={(kp && kp.logo) || title.logo} />
         <ViewingsDialog
            open={viewingsOpen}
            onClose={() => setViewingsOpen(false)}
            title={title}
            streamer={streamer}
            current={active}
            onPlay={(w) => {
               setViewingsOpen(false);
               play(w.stream, w.start || null);
            }}
         />
         {editing && <EditPiece open onClose={() => setEditing(false)} pieces={editPieces} index={editing.index} streamer={streamer} now={v.video ? v.time : null} />}
      </MediaCard>
   );
}

// Первая вкладка — как на Кинопоиске: «О фильме», «О сериале»…
const ABOUT_LABELS = { film: "О фильме", cartoon: "О мультфильме", series: "О сериале", anime: "О сериале", animated: "О сериале", game: "Об игре", video: "О видео" };

// ---------------- «О фильме» ----------------

function TitleAbout({ title, kp, streamer, seasons, series, stats, mobile, v, canPlay, active, franchise, others, onReactions, onPlay, onEdit, seen, seasonsOpen, setSeasonsOpen }) {
   const [logoFailed, setLogoFailed] = useState(false);
   // Логотип с Кинопоиска; не загрузился — обычное название
   const logo = !logoFailed && ((kp && kp.logo) || title.logo);
   const description = (kp && (kp.shortDescription || kp.slogan)) || title.slogan;
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const age = (kp && kp.ageRating) ?? title.age;
   const edited = title.watch.some((w) => w.edited);
   const meta = [title.year, genres.join(", ") || null, age != null ? `${age}+` : null, seasons.length > 1 ? count(seasons.length, "сезон", "сезона", "сезонов") : null].filter(Boolean);
   const big = title.title.length > 22;

   return (
      <Stack sx={{ gap: mobile ? 1.5 : 1.75, minHeight: 0 }}>
         {/* Логотип остаётся, когда видео во всю карточку (data-keep): нажал на него — описание вернулось */}
         <Box data-anim data-keep sx={{ minWidth: 0 }}>
            {logo && !mobile ? (
               <Box component="img" src={logo} alt={title.title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ display: "block", maxWidth: "88%", maxHeight: 104, objectFit: "contain", objectPosition: "left", filter: "drop-shadow(0 4px 24px rgba(0,0,0,.55))" }} />
            ) : (
               <Typography component="h2" className="clamp-2" sx={{ fontSize: mobile ? 32 : big ? 40 : 54, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.02em", wordBreak: "break-word", textShadow: "0 4px 30px rgba(0,0,0,.5)" }}>
                  {title.title}
               </Typography>
            )}
            {/* Оценка стримера под логотипом — ставится только в разработке; на сайте она в плашке «Ж» у кнопок */}
         </Box>

         <Stack data-anim direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1, color: alpha("#fff", 0.75), fontSize: mobile ? 14 : 16 }}>
            {/* Кинопоиск (нет — IMDb / Кинориум из таблицы) — как на постерах: моно-логотип, без рамки */}
            <Rating kind={kp && kp.rating ? "kp" : title.ratingFrom || "kp"} value={(kp && kp.rating) || title.rating} size="md" border={false} />
            <span>{meta.join(" · ") || TYPE_LABELS[title.type]}</span>
            {/* {title.original && !mobile && (
               <Box component="span" sx={{ color: alpha("#fff", 0.45) }} className="clamp-1">
                  {title.original}
               </Box>
            )} */}
            {edited && (
               <Tooltip title="Есть правка, ещё не отправленная в Google Таблицу">
                  <Box component="span" sx={{ fontSize: 11, px: 0.75, py: 0.25, borderRadius: "2px", bgcolor: alpha("#ffb020", 0.18), color: "#ffc24d", letterSpacing: "0.04em", textTransform: "uppercase", fontWeight: 700 }}>
                     правка
                  </Box>
               </Tooltip>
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

         <ReactionsLine reactions={others} onAll={onReactions} hrefOf={(r) => (r.sample ? sampleHref(r, title) : titleHref(r.streamer.id, title))} max={3} />

         <Box sx={{ pt: mobile ? 0.5 : 1 }}>
            <CardActions
               v={v}
               canPlay={canPlay}
               mobile={mobile}
               statusKey={"title:" + title.key}
               item={"t:" + title.key}
               score={<ScoreTile value={title.zhmilRating ?? null} letter={streamer.ratingLetter || "Ж"} name={streamer.name} onEdit={onEdit} />}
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
         {/* Сезоны: на компьютере — по центру внизу карточки (MediaCard bottom), на телефоне — здесь, под кнопками */}
         {series && seasons.length > 0 ? (
            mobile && <SeasonLine seasons={seasons} stats={stats} current={v.video && v.video.episode} onOpen={() => setSeasonsOpen(true)} />
         ) : title.watch.length > 1 ? (
            <Viewings title={title} current={v.video} onPlay={onPlay} />
         ) : null}
         {series && seasons.length > 0 && (
            <SeasonsDialog
               open={seasonsOpen}
               onClose={() => setSeasonsOpen(false)}
               title={title}
               logo={logo}
               seasons={seasons}
               seen={seen}
               current={v.video && v.video.episode}
               startSeason={(v.video && v.video.episode && v.video.episode.season) || (active && active.season) || null}
               mobile={mobile}
               onPlay={(...args) => {
                  setSeasonsOpen(false);
                  onPlay(...args);
               }}
            />
         )}
      </Stack>
   );
}

const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

// Тонкая полоска процента
function Bar({ value, width = 64, sx }) {
   return (
      <Box sx={{ position: "relative", width, height: 4, borderRadius: "2px", bgcolor: alpha("#fff", 0.14), overflow: "hidden", flex: "none", ...sx }}>
         <Box sx={{ position: "absolute", inset: 0, width: `${Math.max(0, Math.min(100, value))}%`, bgcolor: value >= 100 ? "#3BB33B" : "primary.main", borderRadius: "2px" }} />
      </Box>
   );
}

// Серии одной строкой: «▦ Сезоны и серии · 3 сезона · смотрели 12 из 40 ━━ 30% ›»; играет серия — «2 сезон · 5 серия»
function SeasonLine({ seasons, stats, current, onOpen }) {
   const total = seasons.reduce((n, s) => n + s.total, 0);
   const watched = seasons.reduce((n, s) => n + s.watched, 0);
   const percent = pct(watched, total);
   const note = [
      current ? `сейчас ${current.season} сезон · ${current.number} серия` : seasons.length > 1 ? count(seasons.length, "сезон", "сезона", "сезонов") : count(total, "серия", "серии", "серий"),
      total > 1 && `смотрели ${watched} из ${total}`,
   ]
      .filter(Boolean)
      .join(" · ");
   return (
      <ButtonBase
         data-anim
         onClick={onOpen}
         aria-haspopup="dialog"
         sx={{
            alignSelf: "flex-start",
            maxWidth: 1,
            minWidth: 0,
            height: 40,
            pl: 1.25,
            pr: 0.75,
            gap: 1.25,
            borderRadius: "var(--r-sm)",
            bgcolor: alpha("#fff", 0.07),
            color: "#fff",
            fontSize: 14,
            transition: "background-color .2s, transform .15s",
            "&:hover": { bgcolor: alpha("#fff", 0.12) },
            "&:active": { transform: "scale(0.98)" },
         }}
      >
         <RiStackLine size={18} style={{ flex: "none" }} />
         <Box component="span" sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
            Сезон
         </Box>
         <Box component="span" sx={{ color: alpha("#fff", 0.6), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
            {note}
         </Box>
         {total > 1 && (
            <>
               <Bar value={percent} width={48} />
               <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.85) }}>
                  {percent}%
               </Box>
            </>
         )}
         <RiArrowRightSLine size={20} style={{ flex: "none", opacity: 0.7 }} />
      </ButtonBase>
   );
}

/*
 * Окно «Сезоны и серии»: сначала сезоны — сколько серий смотрели на стримах и процент (полоской),
 * нажал сезон — его серии сеткой: смотрели — светлые и играют, играет сейчас — цветная, отмеченные тобой — с галочкой.
 * Один сезон — сразу серии.
 */
function SeasonsDialog({ open, onClose, title, logo, seasons, seen = [], current, startSeason, mobile, onPlay }) {
   const single = seasons.length === 1;
   const [logoFailed, setLogoFailed] = useState(false);
   const [number, setNumber] = useState(null);
   useEffect(() => {
      if (open) setNumber(single ? seasons[0].number : startSeason && seasons.some((s) => s.number === startSeason) ? startSeason : null);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open]);
   const season = number != null ? seasons.find((s) => s.number === number) : null;
   const seenSet = new Set(seen);
   const seenIn = (s) => s.episodes.filter((e) => seenSet.has(`${s.number}:${e.number}`)).length;

   return (
      <Dialog
         open={open}
         onClose={onClose}
         fullWidth
         maxWidth="sm"
         fullScreen={mobile}
         slotProps={{ paper: { sx: { bgcolor: color.elevated, backgroundImage: "none", border: mobile ? 0 : `1px solid ${alpha("#fff", 0.08)}`, borderRadius: mobile ? 0 : "var(--r-xl)", height: mobile ? "100%" : "min(80vh, 680px)", maxHeight: mobile ? "none" : "80vh" } } }}
      >
         <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 1.5, pt: 1.5, pb: 1, flex: "none" }}>
            {season && !single && (
               <IconButton aria-label="Все сезоны" onClick={() => setNumber(null)}>
                  <RiArrowLeftLine size={22} />
               </IconButton>
            )}
            {logo && !logoFailed && (
               <Box component="img" src={logo} alt={title.title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ display: "block", flex: "none", maxWidth: 140, maxHeight: 40, objectFit: "contain", ml: season && !single ? 0 : 1 }} />
            )}
            <Box sx={{ flex: 1, minWidth: 0, pl: season && !single ? 0 : 1 }}>
               <Typography sx={{ fontWeight: 700, fontSize: 18, lineHeight: 1.2 }} className="clamp-1">
                  {season ? `${season.number} сезон` : "Сезоны"}
               </Typography>
               <Typography sx={{ color: "text.secondary", fontSize: 13 }} className="clamp-1">
                  {logo && !logoFailed ? "" : title.title}
                  {season ? ` · смотрели ${season.watched} из ${season.total} · ${pct(season.watched, season.total)}%` : ` · ${count(seasons.length, "сезон", "сезона", "сезонов")}`}
               </Typography>
            </Box>
            <IconButton aria-label="Закрыть" onClick={onClose}>
               <RiCloseLine size={22} />
            </IconButton>
         </Stack>

         <Box sx={{ px: 1.5, pb: 2, overflowY: "auto", minHeight: 0 }}>
            {!season ? (
               <Stack sx={{ gap: 0.5 }}>
                  {seasons.map((s) => {
                     const p = pct(s.watched, s.total);
                     const mine = seenIn(s);
                     const playing = current && current.season === s.number;
                     return (
                        <ButtonBase
                           key={s.number}
                           onClick={() => setNumber(s.number)}
                           sx={{ justifyContent: "flex-start", gap: 2, px: 1.5, py: 1.25, borderRadius: "var(--r-lg)", textAlign: "left", bgcolor: playing ? alpha("#fff", 0.06) : "transparent", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}
                        >
                           <Box sx={{ width: 44, height: 44, flex: "none", display: "grid", placeItems: "center", borderRadius: "var(--r-sm)", bgcolor: s.watched ? alpha("#fff", 0.12) : alpha("#fff", 0.04), fontSize: 20, fontWeight: 700, color: s.watched ? "#fff" : alpha("#fff", 0.4) }}>
                              {s.number}
                           </Box>
                           <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography sx={{ fontWeight: 600, fontSize: 15 }}>
                                 {s.number} сезон
                                 {playing && (
                                    <Box component="span" sx={{ ml: 1, fontSize: 12, color: "primary.light", fontWeight: 700 }}>
                                       играет
                                    </Box>
                                 )}
                              </Typography>
                              <Typography sx={{ color: "text.secondary", fontSize: 13 }}>
                                 {[`смотрели ${s.watched} из ${count(s.total, "серии", "серий", "серий")}`, mine > 0 && `ты отметил ${mine}`].filter(Boolean).join(" · ")}
                              </Typography>
                           </Box>
                           <Bar value={p} width={mobile ? 56 : 96} />
                           <Box component="span" sx={{ width: 44, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums", color: p ? "#fff" : alpha("#fff", 0.4) }}>
                              {p}%
                           </Box>
                           <RiArrowRightSLine size={20} style={{ flex: "none", opacity: 0.6 }} />
                        </ButtonBase>
                     );
                  })}
               </Stack>
            ) : (
               <Stack sx={{ gap: 0.25, pt: 0.5 }}>
                  {season.episodes.map((ep) => {
                     const playing = current && current.season === season.number && current.number === ep.number;
                     const can = Boolean(ep.stream);
                     const isSeen = seenSet.has(`${season.number}:${ep.number}`);
                     return (
                        <ButtonBase
                           key={ep.number}
                           disabled={!can}
                           onClick={() => onPlay(ep.stream, ep.time ? toSeconds(ep.time) : null, { season: season.number, number: ep.number })}
                           sx={{
                              justifyContent: "flex-start",
                              gap: 1.5,
                              px: 1.25,
                              py: 1,
                              textAlign: "left",
                              borderRadius: "var(--r-sm)",
                              color: can ? "#fff" : alpha("#fff", 0.35),
                              bgcolor: playing ? alpha("#fff", 0.1) : "transparent",
                              boxShadow: playing ? "inset 2px 0 0 var(--md-sys-color-primary)" : "none",
                              "&:hover": { bgcolor: alpha("#fff", 0.08) },
                           }}
                        >
                           <Box component="span" sx={{ width: 32, flex: "none", textAlign: "right", fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums", color: playing ? "primary.light" : "inherit" }}>
                              {ep.number}
                           </Box>
                           <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography className="clamp-1" sx={{ fontSize: 15, fontWeight: 600, color: "inherit" }}>
                                 {ep.name || `${ep.number} серия`}
                              </Typography>
                              <Typography sx={{ fontSize: 12.5, color: alpha("#fff", can ? 0.55 : 0.3) }}>
                                 {can ? (ep.stream.date ? `смотрели ${formatDate(ep.stream.date, { short: true })}` : "смотрели") : "на стримах не смотрели"}
                                 {playing && " · играет"}
                              </Typography>
                           </Box>
                           {isSeen && (
                              <Box component="span" sx={{ display: "flex", color: "#3BB33B" }} title="Ты отметил">
                                 <RiCheckLine size={18} />
                              </Box>
                           )}
                           {can && <RiPlayFill size={18} style={{ flex: "none", opacity: 0.6 }} />}
                        </ButtonBase>
                     );
                  })}
               </Stack>
            )}
         </Box>
      </Dialog>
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

// ---------------- слева вверху: где и когда смотрели ----------------

const MONTHS_OF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
// «2026-11-25» → «2026 год - 25 ноября»
export function watchDate(iso) {
   const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
   return m ? `${m[1]} год - ${Number(m[3])} ${MONTHS_OF[Number(m[2]) - 1]}` : "";
}

// «[VK] @karelian_balsam - 2026 (2) ▾   2026 год - 25 ноября»: источник куска, год, сколько раз смотрели; нажал — все просмотры
function WatchCorner({ title, piece, streamer, onOpen }) {
   const source = mainSourceOf(piece.stream, streamer);
   const year = String(piece.stream.date || "").slice(0, 4);
   const times = new Set(title.watch.map((w) => w.stream.id)).size;
   return (
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, minWidth: 0 }}>
         <ButtonBase
            onClick={onOpen}
            aria-haspopup="dialog"
            title="Где и когда смотрели — выбрать другой просмотр"
            sx={{ flex: "none", height: 32, pl: 0.75, pr: 0.5, gap: 0.75, borderRadius: "var(--r-xs)", color: "#fff", fontSize: 13, fontWeight: 600, bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", border: `1px solid ${alpha("#fff", 0.12)}`, "&:hover": { bgcolor: alpha("#000", 0.7) } }}
         >
            <LinkIcon icon={source.icon} size={18} mono />
            <span>
               {source.who ? "@" + String(source.who).replace(/^@/, "") : source.name}
               {year && ` - ${year}`}
               {times > 1 && (
                  <Box component="span" sx={{ color: alpha("#fff", 0.6) }}>
                     {" "}
                     ({times})
                  </Box>
               )}
            </span>
            <RiArrowDownSLine size={18} />
         </ButtonBase>
         {piece.stream.date && (
            <Typography sx={{ fontSize: 13, fontWeight: 600, color: alpha("#fff", 0.75), textShadow: "0 1px 8px rgba(0,0,0,.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
               {watchDate(piece.stream.date)}
            </Typography>
         )}
      </Stack>
   );
}

// Все просмотры тайтла: площадка и канал, дата, запись стрима (кусок с фильмом — цветом темы); нажал — включить этот
function ViewingsDialog({ open, onClose, title, streamer, current, onPlay }) {
   const list = title.watch.slice().sort((a, b) => String(b.stream.date || "").localeCompare(String(a.stream.date || "")));
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: color.elevated, border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-xl)" } } }}>
         <Stack direction="row" sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1 }}>
            <Typography sx={{ flex: 1, fontWeight: 700, fontSize: 18 }}>
               {title.title} — {count(new Set(title.watch.map((w) => w.stream.id)).size, "просмотр", "просмотра", "просмотров")}
            </Typography>
            <IconButton aria-label="Закрыть" onClick={onClose} sx={{ borderRadius: "var(--r-sm)" }}>
               <RiCloseLine size={22} />
            </IconButton>
         </Stack>
         <Stack sx={{ px: 1.5, pb: 2, gap: 0.5 }}>
            {list.map((w, i) => {
               const source = mainSourceOf(w.stream, streamer);
               const on = current && current.stream.id === w.stream.id && (current.start || 0) === (w.start || 0);
               return (
                  <ButtonBase
                     key={w.stream.id + ":" + i}
                     onClick={() => onPlay(w)}
                     sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: 1.25, alignItems: "start", textAlign: "left", p: 1, borderRadius: "var(--r-sm)", bgcolor: on ? alpha("#fff", 0.08) : "transparent", border: `1px solid ${on ? "var(--md-sys-color-primary)" : "transparent"}`, "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
                  >
                     <LinkIcon icon={source.icon} size={28} />
                     <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: 13, color: alpha("#fff", 0.6), fontWeight: 600 }}>
                           {[source.who ? "@" + String(source.who).replace(/^@/, "") : source.name, watchDate(w.stream.date), segmentLabel(w)].filter(Boolean).join(" · ")}
                        </Typography>
                        <Typography sx={{ fontSize: 14.5, lineHeight: 1.35, mt: 0.25 }}>
                           <FocusTitle text={w.stream.shortTitle || w.stream.title || ""} name={title.title} />
                        </Typography>
                     </Box>
                  </ButtonBase>
               );
            })}
         </Stack>
      </Dialog>
   );
}

// Кто реагировал: аватарка — ник, под ним год, сколько посмотрено и оценка. Ссылка — каталог стримера с этим тайтлом
function ReactionsDialog({ open, onClose, title, reactions, logo }) {
   const [logoFailed, setLogoFailed] = useState(false);
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { bgcolor: color.elevated, border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-xl)" } } }}>
         <Stack direction="row" sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1 }}>
            <Stack direction="row" sx={{ flex: 1, minWidth: 0, alignItems: "center", gap: 1.25 }}>
               <Typography sx={{ fontWeight: 600, fontSize: 18, flex: "none" }}>Реакции ·</Typography>
               {logo && !logoFailed ? (
                  <Box component="img" src={logo} alt={title.title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ display: "block", minWidth: 0, maxWidth: 200, maxHeight: 32, objectFit: "contain", objectPosition: "left" }} />
               ) : (
                  <Typography className="clamp-1" sx={{ fontWeight: 600, fontSize: 18 }}>
                     {title.title}
                  </Typography>
               )}
            </Stack>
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
                     <Typography sx={{ fontWeight: 700, fontSize: 16, color: "#fff" }}>
                        {r.streamer.handle || r.streamer.name}
                        {r.sample && (
                           <Box component="span" sx={{ ml: 1, fontSize: 11, fontWeight: 600, color: "text.secondary", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                              пример
                           </Box>
                        )}
                     </Typography>
                     <Typography sx={{ color: alpha("#fff", 0.7), fontSize: 13 }}>
                        {[r.year, count(r.streams, "запись", "записи", "записей")].filter(Boolean).join(" · ")}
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
                  {count(seasons.length, "с.", "с.", "с.")}, {count(total, "серия", "серии", "серий")}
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

   // Компьютер: две колонки, у каждой своя прокрутка — описание отдельно, таблица источников отдельно (шапка таблицы на месте)
   const scroll = mobile
      ? {}
      : {
           overflowY: "auto",
           overscrollBehavior: "contain",
           minHeight: 0,
           scrollbarWidth: "thin",
           scrollbarColor: `${alpha("#fff", 0.25)} transparent`,
        };
   return (
      <Stack direction={mobile ? "column" : "row"} sx={{ gap: mobile ? 3 : { md: 4, lg: 6 }, ...(mobile ? {} : { flex: 1, minHeight: 0 }) }}>
         <Box sx={{ flex: mobile ? "none" : "1 1 0", minWidth: 0, ...scroll, ...(mobile ? {} : { pr: 1.5, pb: 4, maskImage: "linear-gradient(180deg, #000 calc(100% - 40px), transparent)" }) }}>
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

         <Box sx={{ flex: mobile ? "none" : "1 1 0", minWidth: 0, ...(mobile ? {} : { minHeight: 0, display: "flex", flexDirection: "column" }) }}>
            <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 1, mb: 1.5, flex: "none" }}>
               <Typography sx={{ fontSize: 20, fontWeight: 700, flex: 1 }}>
                  Смотрели на {title.watch.length > 1 ? count(title.watch.length, "стриме", "стримах", "стримах") : "стриме"}
               </Typography>
               <ViewToggle view={view} />
            </Stack>
            {!title.watch.length && <Typography sx={{ color: "text.secondary" }}>Записи с реакцией скоро появятся.</Typography>}
            {view === "table" ? (
               <WatchTable title={title} streamer={streamer} onPlay={onPlay} onEdit={onEdit} mobile={mobile} fill={!mobile} />
            ) : (
               <Box sx={{ ...scroll, ...(mobile ? {} : { flex: "0 1 auto", pr: 1, pb: 2 }) }}>
                  <WatchCards title={title} streamer={streamer} onPlay={onPlay} />
               </Box>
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
// fill — таблица листается сама в отведённой высоте (шапка прилипает сверху)
function WatchTable({ title, streamer, onPlay, onEdit, mobile, fill = false }) {
   const head = {
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: alpha("#fff", 0.5),
      py: 1,
      px: 1.25,
      textAlign: "left",
      whiteSpace: "nowrap",
      borderBottom: `1px solid ${alpha("#fff", 0.12)}`,
      ...(fill && { position: "sticky", top: 0, zIndex: 1, bgcolor: "#111114" }),
   };
   const cell = { py: 1, px: 1.25, fontSize: 14, verticalAlign: "middle", borderBottom: `1px solid ${alpha("#fff", 0.06)}` };
   return (
      <Box
         data-anim
         sx={{
            overflowX: "auto",
            border: `1px solid ${alpha("#fff", 0.1)}`,
            borderRadius: "var(--r-sm)",
            bgcolor: alpha("#000", 0.35),
            ...(fill && { flex: "0 1 auto", minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", scrollbarWidth: "thin", scrollbarColor: `${alpha("#fff", 0.25)} transparent` }),
         }}
      >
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
                     {isSeriesType(title.type) ? "Серии · время" : "С — По"}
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
                     {/* Дата в две строки: «2025» / «02-25» */}
                     <Box component="td" sx={{ ...cell, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", lineHeight: 1.25 }}>
                        <Box sx={{ color: alpha("#fff", 0.9) }}>{String(w.stream.date || "").slice(0, 4) || "—"}</Box>
                        <Box sx={{ color: alpha("#fff", 0.55) }}>{String(w.stream.date || "").slice(5, 10)}</Box>
                     </Box>
                     <Box component="td" sx={{ ...cell, minWidth: 220 }}>
                        <Box component="a" href={streamHref(w.stream.streamer || streamer.id, w.stream.id)} sx={{ color: "#fff", textDecoration: "none", fontWeight: 600, "&:hover": { textDecoration: "underline" } }}>
                           <FocusTitle text={w.stream.shortTitle} name={title.title} />
                        </Box>
                        {w.edited && (
                           <Box component="span" sx={{ ml: 0.75, fontSize: 11, px: 0.5, borderRadius: "2px", bgcolor: alpha("#ffb020", 0.18), color: "#ffc24d" }}>
                              правка
                           </Box>
                        )}
                     </Box>
                     {/* Серии и время — в две строки: «5: 34-39» / «12 ч 34 мин» */}
                     <Box component="td" sx={{ ...cell, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", lineHeight: 1.25 }}>
                        {w.episodes.length > 0 && <Box sx={{ color: alpha("#fff", 0.9) }}>{Sheet.formatEpisodes(w.season, w.episodes)}</Box>}
                        <Box sx={{ color: alpha("#fff", w.episodes.length ? 0.55 : 0.8) }}>{segmentLabel(w) || formatDuration(w.stream.duration) || "—"}</Box>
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
                     <FocusTitle text={w.stream.shortTitle} name={title.title} />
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
