/*
 * Каталог — как приложение Кинопоиска:
 *   шапка с вкладками «Всё · Моё · Другие · 🔍» лежит поверх большого слайдера (components/Hero.jsx),
 *   под ним — счётчики (сколько видео, тайтлов, кусков, источников) и ряды:
 *   Продолжить просмотр · Топ-10 за месяц · Новинки · Франшизы · Кино · Хронологии · Аниме · Жанры ·
 *   Сериалы и мульты · Игры · Плейлисты · Записи стримов.
 *   Всё — каталог основного стримера, Моё — закладки, плейлисты, свои хронологии и история, Другие — другие стримеры.
 *
 * Адреса (схема — lib/router.js): /app/cat, /app/cat/@Жмиль, …/p/дудь (плейлист), …/g (все игры),
 * фильтры — ?tag=аниме&q=…&type=film&mode=mine. Нажал на обложку — на компьютере блок открывается прямо
 * под этим рядом (в сетке — под строкой), на телефоне — листом снизу, как в Android. Адрес меняется на
 * …/707636 (…/g/мафия-2, …/s/<запись>). По такой ссылке блок открывается вверху каталога.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import {
   DisplayTitle,
   Row,
   PosterTile,
   StreamTile,
   GenreTile,
   PlaylistTile,
   TopTile,
   FranchiseTile,
   ChronoTile,
   DecorHead,
   DecorCover,
   Btn,
   Loader,
   EmptyState,
   Segmented,
   InlineGrid,
   StreamerAvatar,
   LinkIcon,
   color,
   font,
   radius,
   typeLabel,
} from "../kit";
import Hero, { CatalogStats, Crossfade, HeroCards } from "../components/Hero.jsx";
import Sheet from "../components/Sheet.jsx";
import { historyByDay } from "./History.jsx";
import { useStore, KEYS, MEDIA_STATUSES, listsOf, createChrono, createList, updateList, setPref } from "../lib/store.js";
import { CollectionDialog, CollectionHead } from "../components/CoverEdit.jsx";
import { navigate, parseRoute, catHref, titleHref, streamHref, playlistHref, href, chronoHref, franchiseHref } from "../lib/router.js";
import CatLinks from "../lib/links.js";
import { simplify, count, formatDate } from "../lib/format.js";
import { useStreamerData } from "../lib/data.js";
import { useCatalog, chronologySpan } from "../lib/catalog.js";
import { useGSAP, reveal, revealOnScroll } from "../lib/gsap.js";
import { RiCloseLine, RiFlashlightFill, RiAddLine, RiRoadMapLine } from "../lib/icons.js";
import { DEV, devMark } from "../lib/dev.js";
import { useDecor, decorOf, decorHref, sectionByType } from "../lib/decor.js";

const byLastDate = (a, b) => String(b.lastDate || "").localeCompare(String(a.lastDate || ""));

// Блоки грузятся отдельным файлом — только когда что-то открыли
const TitlePanel = lazy(() => import("../components/TitlePanel.jsx"));
// Карточки подгружаем заранее, пока страница стоит: открытие обложки без задержки и без прыжка «загрузка → блок»
const preloadPanels = () => {
   import("../components/TitlePanel.jsx");
   import("../components/StreamPanel.jsx");
};
const StreamPanel = lazy(() => import("../components/StreamPanel.jsx"));

// Обычный клик открывает блок; Ctrl/⌘/Shift-клик и средняя кнопка — ссылка в новой вкладке, как обычно
const plainClick = (e) => !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0);

// Слайды главного слайдера: свежие фильмы, аниме и сериалы, у которых есть большой кадр
function heroTitles(titles) {
   const sorted = titles.filter((t) => t.type !== "game").sort(byLastDate);
   const withBackdrop = sorted.filter((t) => t.backdrop);
   const rest = sorted.filter((t) => !t.backdrop && t.watch.some((w) => w.stream.image));
   return withBackdrop.concat(rest).slice(0, 8);
}

export default function Catalog({ streamer, streamers, data, route, scope = "", playlists = [] }) {
   const root = useRef(null);
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const statuses = useStore(KEYS.status);
   const history = useStore(KEYS.history);
   const positions = useStore(KEYS.watch);
   const cat = useCatalog(data, { playlists });
   const decor = useDecor(); // оформление из Telegram: жанры, разделы, плейлисты (lib/decor.js)

   // Адрес блока (фильм, игра, запись) или списка. Пока блок открыт, список берём из прошлого адреса списка
   const catRoute = route.cat || { kind: "catalog", slugs: [] };
   const panelKind = catRoute.kind === "title" || catRoute.kind === "game" || catRoute.kind === "stream";
   const listUrl = useRef(null);
   if (!panelKind) listUrl.current = window.location.pathname + window.location.search;
   const listHref = () => listUrl.current || catHref(scope, { kind: "catalog" });
   const list = panelKind ? parseRoute(new URL(listHref(), window.location.origin), null) : route;
   const listCat = list.cat || { kind: "catalog", slugs: [] };

   const q = list.query.get("q") || "";
   const tagParam = list.query.get("tag") || "";
   const type = listCat.kind === "games" ? "game" : list.query.get("type") || "";
   const status = list.query.get("status") || "";
   const mode = list.query.get("mode") || "all";
   const chain = listCat.kind === "playlist" ? CatLinks.findPlaylist(playlists, listCat.slugs) : [];
   const playlist = chain[chain.length - 1] || null;
   // Открыл плейлист (или другой в нём) — сразу его начало: каталог не новая страница и сам наверх не прокручивается,
   // поэтому плейлист, открытый снизу каталога, раньше показывался с конца
   const playlistKey = listCat.kind === "playlist" ? listCat.slugs.join("/") : "";
   useEffect(() => {
      if (playlistKey) window.scrollTo({ top: 0, behavior: "instant" });
   }, [playlistKey]);
   // Порядок плейлиста: по умолчанию с начала (старые записи первыми), «Сначала новые» — по кнопке, запоминается
   const prefs = useStore(KEYS.prefs);
   const playlistOrder = (prefs.playlistOrder || {})[playlistKey] || "old";
   const setPlaylistOrder = (order) => setPref("playlistOrder", { ...(prefs.playlistOrder || {}), [playlistKey]: order });
   // ?tag=аниме → тег «Аниме» (регистр в адресе не важен)
   const tag = (data && tagParam && (data.tags.find((t) => simplify(t.name) === simplify(tagParam)) || {}).name) || tagParam;
   // Всё — основной стример (Жмиль), Другие — любой другой стример
   const mainId = streamers && streamers[0] ? streamers[0].id : streamer.id;
   const section = mode === "mine" ? "mine" : mode === "other" || (scope && scope !== mainId) ? "other" : "all";

   // Поменять фильтры списка (закрывает открытый блок)
   const updateList = (changes, options) => {
      const url = new URL(listHref(), window.location.origin);
      for (const [key, value] of Object.entries(changes)) {
         if (value) url.searchParams.set(key, value);
         else url.searchParams.delete(key);
      }
      setOpen(null);
      const search = url.searchParams.toString();
      navigate(url.pathname + (search ? "?" + search : ""), options);
   };

   // Что открыто блоком: { kind: "title" | "stream", key, row, episode, time } — row = ряд/сетка, под которой блок
   const [open, setOpen] = useState(null);

   // Адрес → блок: по ссылке — вверху каталога; открытый кликом — остаётся под своим рядом
   const routeKey = catRoute.kind + "|" + catRoute.id + "|" + CatLinks.formatEpisode(catRoute.episode) + "|" + (catRoute.time || "");
   useEffect(() => {
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
      idle(preloadPanels);
   }, []);

   useEffect(() => {
      if (!data) return;
      if (catRoute.kind === "title" || catRoute.kind === "game") {
         const title = CatLinks.matchTitle(data.titles, catRoute.id, catRoute.kind);
         if (!title) {
            navigate(listHref(), { replace: true }); // нет такого — просто каталог
            return;
         }
         // state.play — открыли из «Посмотреть ещё» после конца куска: сразу «Смотреть»
         const play = Boolean(window.history.state && window.history.state.play);
         setOpen((current) =>
            current && current.kind === "title" && current.key === title.key ? current : { kind: "title", key: title.key, row: "link", episode: catRoute.episode, play }
         );
         // Адрес по правилам: имя → id Кинопоиска, S02E24 → s2e24
         const canonical = titleHref(scope, title, catRoute.episode);
         if (decodeURI(window.location.pathname + window.location.search) !== decodeURI(canonical)) navigate(canonical, { replace: true });
      } else if (catRoute.kind === "stream") {
         setOpen((current) => (current && current.kind === "stream" && current.key === catRoute.id ? current : { kind: "stream", key: catRoute.id, row: "link", time: catRoute.time }));
      } else {
         setOpen(null);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [data, routeKey]);

   // Повторный клик по той же обложке закрывает блок. extra.play — открыли «Смотреть»: сразу заставка и видео.
   // На телефоне карточка — как новая страница: новый шаг в истории, и «назад» (кнопка или жест) её закрывает
   const select = (kind, key, row, extra = {}) => {
      const same = open && open.kind === kind && open.key === key && open.row === row;
      if (same && !extra.play) return close();
      setOpen({ kind, key, row, ...extra });
      const sheet = mobile ? { sheet: true } : null;
      if (kind === "title") navigate(titleHref(scope, data.titleByKey.get(key) || key), { replace: !mobile, state: sheet });
      else navigate(streamHref(scope, key), { replace: !mobile, state: { view: "catalog", ...sheet } });
   };
   const close = () => {
      setOpen(null);
      if (mobile && window.history.state && window.history.state.sheet) window.history.back();
      else navigate(listHref(), { replace: true });
   };

   const filtering = Boolean(q || tag || type || status || playlist);
   const progressOf = useMemo(() => {
      const opened = new Set(Object.keys(history));
      return (title) => {
         if (!title.watch.length) return 0;
         const seen = title.watch.filter((w) => opened.has(w.stream.id)).length;
         return seen ? Math.round((seen / title.watch.length) * 100) : 0;
      };
   }, [history]);

   const filtered = useMemo(() => {
      if (!data || !filtering) return null;
      const words = simplify(q).split(" ").filter(Boolean);
      const inPlaylist = (item, text) => !chain.length || CatLinks.chainHas(chain, { tags: item.tags, text });
      const titles = data.titles
         .filter((t) => !type || t.type === type || (type === "cartoon" && t.type === "animated"))
         .filter((t) => !tag || t.tags.includes(tag))
         .filter((t) => !status || statuses["title:" + t.key] === status)
         .filter((t) => words.every((w) => t.search.includes(w)))
         .filter((t) => inPlaylist(t, t.title))
         .sort(byLastDate);
      let streams = status ? [] : data.streams.filter((s) => (!tag || s.tags.includes(tag)) && words.every((w) => s.search.includes(w)) && inPlaylist(s, s.text));
      if (type) {
         // Записи, где смотрели тайтлы этого типа (у игр — прохождения)
         const ids = new Set(titles.flatMap((t) => t.watch.map((w) => w.stream.id)));
         streams = type === "game" ? streams.filter((s) => ids.has(s.id)) : [];
      }
      if (playlist && playlistOrder === "old") streams = streams.slice().reverse();
      return { titles, streams: playlist ? streams : streams.slice(0, 60) };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [data, filtering, q, tag, type, status, statuses, playlist, playlistOrder]);

   useGSAP(() => data && reveal("[data-reveal]", { y: 16, stagger: 0.04 }), { scope: root, dependencies: [Boolean(data), filtering, mode] });
   useGSAP(() => filtered && revealOnScroll("[data-grid] [data-card]"), { scope: root, dependencies: [filtered] });

   if (!data || !cat) return <Loader />;

   // Только два плейлиста: «Буду смотреть» и «Смотреть сейчас» (старые статусы не считаем)
   const libraryKeys = Object.keys(statuses).filter((k) => k.startsWith("title:") && data.titleByKey.has(k.slice(6)) && MEDIA_STATUSES.some((s) => s.id === statuses[k]));
   const isOpen = (kind, key, row) => Boolean(open && open.kind === kind && open.key === key && open.row === row);
   const showHero = !filtering && section === "all" && data.titles.length > 0;
   // Страница раздела «Кино», «Аниме», «Игры» без других фильтров — шапка с оформлением, если оно есть
   const sectionDecor = type && !q && !tag && !playlist && !status && sectionByType(type) ? decorOf(decor, "sections", sectionByType(type).key) : null;

   // Обложка тайтла в ряду row
   const poster = (row) => (title) => (
      <PosterTile
         key={title.key}
         title={title}
         letter={streamer.ratingLetter}
         owner={streamer.id}
         progress={progressOf(title)}
         status={statuses["title:" + title.key]}
         active={isOpen("title", title.key, row)}
         href={titleHref(scope, title)}
         onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            select("title", title.key, row);
         }}
      />
   );

   // Превью записи в ряду row
   const streamTile = (row, props = {}) => (s) => (
      <StreamTile
         key={s.id}
         stream={s}
         href={streamHref(scope, s.id)}
         position={positions[s.id]}
         meta={formatDate(s.date)}
         active={isOpen("stream", s.id, row)}
         onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            select("stream", s.id, row);
         }}
         {...props}
      />
   );

   // hero — карточка на месте главного слайдера (открыли из слайдера или по ссылке)
   const panelContent = (hero = false) =>
      open && (
         <Suspense fallback={hero ? <Loader sx={{ minHeight: "70vh" }} /> : null}>
            {open.kind === "title" ? (
               <TitlePanel
                  key={open.key + (open.play ? ":play" : "")}
                  titleKey={open.key}
                  data={data}
                  cat={cat}
                  scope={scope}
                  streamer={streamer}
                  streamers={streamers}
                  hero={hero}
                  autoPlay={Boolean(open.play)}
                  onClose={close}
                  initialEpisode={open.episode}
                  onEpisode={(episode) => navigate(titleHref(scope, data.titleByKey.get(open.key), episode), { replace: true })}
               />
            ) : (
               <StreamPanel
                  key={open.key}
                  streamId={open.key}
                  start={open.time}
                  data={data}
                  cat={cat}
                  scope={scope}
                  streamer={streamer}
                  playlists={playlists}
                  hero={hero}
                  onClose={close}
                  onOpenTitle={(key) => select("title", key, hero ? "featured" : open.row)}
               />
            )}
         </Suspense>
      );

   const featured = useMemo(() => (data ? heroTitles(data.titles) : []), [data]);
   // Открыли по ссылке (или из слайдера на телефоне) — карточка раскрывается прямо на месте слайдера
   const heroCard = showHero && !mobile && open && (open.row === "featured" || open.row === "link");
   // Блок под рядом row (или null, если открыт не здесь). На телефоне — всегда лист снизу
   const panelFor = (row) => (!mobile && open && open.row === row && !(heroCard && (row === "featured" || row === "link")) ? panelContent() : null);
   const shelf = { poster, streamTile, panelFor, scope, playlists, select, isOpen };

   return (
      <Box ref={root} sx={{ pb: 4 }}>
         {/* ---------- главный слайдер под шапкой ---------- */}
         {showHero && (
            <>
               <HeroSwap swapKey={heroCard ? open.kind + ":" + open.key : "hero"}>
                  {heroCard ? (
                     panelContent(true)
                  ) : mobile ? (
                     <Hero
                        titles={featured}
                        streamer={streamer}
                        scope={scope}
                        mobile
                        onAbout={(key) => select("title", key, "featured")}
                        onWatch={(key) => select("title", key, "featured", { play: true })}
                     />
                  ) : (
                     // Компьютер: слайдер сразу из карточек — каждый слайд это открытая карточка фильма
                     <HeroCards
                        titles={featured}
                        renderCard={(title, nav) => (
                           <Suspense fallback={<Loader sx={{ minHeight: "70vh" }} />}>
                              <TitlePanel key={"slide:" + title.key} titleKey={title.key} data={data} cat={cat} scope={scope} streamer={streamer} streamers={streamers} hero slider={nav} />
                           </Suspense>
                        )}
                     />
                  )}
               </HeroSwap>
               <CatalogStats stats={cat.stats} sx={{ mt: { xs: 0.5, md: 1.5 }, mb: { xs: 2.5, md: 3.5 } }} />
               {panelFor("featured") && <Box sx={{ px: "var(--page-pad)", mb: { xs: 3, md: 4.5 } }}>{panelFor("featured")}</Box>}
            </>
         )}

         {/* ---------- заголовок, когда слайдера нет ---------- */}
         {!showHero && (
            <PageHead section={section} q={q} filtering={filtering} cat={cat} />
         )}

         {/* Другие: чей каталог открыт */}
         {section === "other" && scope && scope !== mainId && streamers && (
            <Stack component="nav" aria-label="Чей каталог" direction="row" sx={{ px: "var(--page-pad)", gap: 1, mb: 2.5, flexWrap: "wrap" }}>
               {streamers
                  .filter((s) => s.id !== mainId)
                  .map((s) => (
                     <Btn key={s.id} size="sm" tone={scope === s.id ? "accent" : "soft"} href={catHref(s.id, { kind: "catalog" })} aria-current={scope === s.id ? "page" : undefined} startIcon={<StreamerAvatar streamer={s} size={22} />} sx={{ borderRadius: "var(--r-sm)" }}>
                        {s.name}
                     </Btn>
                  ))}
            </Stack>
         )}

         {/* ---------- плейлист: квадратная обложка, название, вложенные ---------- */}
         {playlist && <PlaylistHead chain={chain} scope={scope} count={filtered ? filtered.streams.length : 0} data={data} order={playlistOrder} onOrder={setPlaylistOrder} decor={decorOf(decor, "playlists", chain.map((p) => p.slug).join("/"))} />}

         {/* ---------- страница жанра: большой заголовок (с оформлением из Telegram — шапка с лого и узором) ---------- */}
         {tag && !q && !playlist && !type && !status && decorOf(decor, "genres", tag) && (
            <DecorHead
               decor={decorOf(decor, "genres", tag)}
               kicker="Жанр"
               title={tag}
               sub={filtered && [filtered.titles.length && count(filtered.titles.length, "тайтл", "тайтла", "тайтлов"), filtered.streams.length && count(filtered.streams.length, "видео", "видео", "видео")].filter(Boolean).join(" · ")}
               actions={
                  <>
                     {DEV && <DecorEditLink group="genres" itemKey={tag} />}
                     <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })} sx={{ borderRadius: "var(--r-sm)" }}>
                        ← Каталог
                     </Btn>
                  </>
               }
            />
         )}
         {tag && !q && !playlist && !type && !status && !decorOf(decor, "genres", tag) && (
            <Stack direction="row" data-reveal sx={{ px: "var(--page-pad)", mb: 3, gap: 2, alignItems: "flex-end", flexWrap: "wrap" }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ color: color.muted, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Жанр</Typography>
                  <DisplayTitle component="h2" size={{ xs: 36, md: 48 }}>
                     {tag}
                  </DisplayTitle>
                  {filtered && (
                     <Typography sx={{ color: color.muted, mt: 0.75 }}>
                        {[filtered.titles.length && count(filtered.titles.length, "тайтл", "тайтла", "тайтлов"), filtered.streams.length && count(filtered.streams.length, "видео", "видео", "видео")].filter(Boolean).join(" · ")}
                     </Typography>
                  )}
               </Box>
               {DEV && <DecorEditLink group="genres" itemKey={tag} />}
               <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })} sx={{ borderRadius: "var(--r-sm)" }}>
                  ← Каталог
               </Btn>
            </Stack>
         )}

         {/* ---------- страница раздела (Кино, Аниме, Игры) с оформлением: шапка с лого и узором ---------- */}
         {sectionDecor && (
            <DecorHead
               decor={sectionDecor}
               kicker="Раздел"
               title={sectionByType(type).label}
               sub={filtered && [filtered.titles.length && count(filtered.titles.length, "тайтл", "тайтла", "тайтлов"), filtered.streams.length && count(filtered.streams.length, "видео", "видео", "видео")].filter(Boolean).join(" · ")}
               actions={
                  <>
                     {DEV && <DecorEditLink group="sections" itemKey={sectionByType(type).key} />}
                     <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })} sx={{ borderRadius: "var(--r-sm)" }}>
                        ← Каталог
                     </Btn>
                  </>
               }
            />
         )}

         {filtering && !(tag && !q && !playlist && !type && !status) && !sectionDecor && (
            <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, flexWrap: "wrap", mb: 2 }}>
               {(playlist || listCat.kind === "games") && (
                  <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })} sx={{ borderRadius: "var(--r-sm)" }}>
                     ← Каталог
                  </Btn>
               )}
               {[q && ["q", `«${q}»`], tag && ["tag", tag], type && listCat.kind !== "games" && ["type", typeLabel[type] || type], status && ["status", (MEDIA_STATUSES.find((s) => s.id === status) || {}).label]]
                  .filter(Boolean)
                  .map(([key, label]) => (
                     <Btn key={key} size="sm" tone="soft" endIcon={<RiCloseLine size={16} />} onClick={() => updateList({ [key]: "" })} sx={{ borderRadius: "var(--r-sm)" }}>
                        {label}
                     </Btn>
                  ))}
            </Stack>
         )}

         {/* ---------- открыто по ссылке ---------- */}
         {panelFor("link") && <Box sx={{ px: "var(--page-pad)", mb: { xs: 3, md: 4.5 } }}>{panelFor("link")}</Box>}

         {/* ---------- у стримера пока пусто ---------- */}
         {!filtering && section !== "mine" && mode !== "other" && !data.streams.length && !data.titles.length && (
            <EmptyState title="Записей пока нет">
               Каталог появится, когда записи соберутся: lite/tools/script.js на канале VK Видео → файл из lite/data/streamers.js → npm start (или npm run sync).
            </EmptyState>
         )}

         {/* ---------- витрина ---------- */}
         {!filtering && section !== "mine" && mode !== "other" && (data.streams.length > 0 || data.titles.length > 0) && <Shelves data={data} cat={cat} streamer={streamer} shelf={shelf} history={history} />}

         {!filtering && mode === "mine" && <Mine data={data} cat={cat} shelf={shelf} libraryKeys={libraryKeys} statuses={statuses} history={history} />}

         {!filtering && mode === "other" && <OtherStreamers streamers={(streamers || []).filter((s) => s.id !== mainId)} />}

         {/* ---------- результаты фильтра ---------- */}
         {filtered && (
            <Box sx={{ px: "var(--page-pad)" }}>
               {filtered.titles.length > 0 && (
                  <InlineGrid
                     data-grid
                     active={open && open.row === "results" ? filtered.titles.findIndex((t) => t.key === open.key) : -1}
                     panel={panelFor("results")}
                     sx={{ gridTemplateColumns: { xs: "repeat(auto-fill, minmax(104px, 1fr))", sm: "repeat(auto-fill, minmax(140px, 1fr))", md: "repeat(auto-fill, minmax(180px, 1fr))" }, gap: { xs: 1.25, md: 2 }, mb: 5 }}
                  >
                     {filtered.titles.map((title) => (
                        <Box key={title.key} sx={{ "& > a": { width: "100% !important" } }}>
                           {poster("results")(title)}
                        </Box>
                     ))}
                  </InlineGrid>
               )}
               {filtered.streams.length > 0 && (
                  <>
                     <Typography component="h2" sx={{ fontSize: 24, fontWeight: 700, mb: 1.5 }}>
                        Видео <Box component="span" sx={{ color: color.muted, fontSize: 15, fontWeight: 400 }}>{filtered.streams.length}</Box>
                     </Typography>
                     <InlineGrid
                        data-grid
                        active={open && open.row === "results-streams" ? filtered.streams.findIndex((s) => s.id === open.key) : -1}
                        panel={panelFor("results-streams")}
                        sx={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 2.5 }}
                     >
                        {filtered.streams.map(streamTile("results-streams", { width: "100%" }))}
                     </InlineGrid>
                  </>
               )}
               {!filtered.titles.length && !filtered.streams.length && <EmptyState title="Ничего не нашлось">Попробуй другое слово или сбрось фильтры.</EmptyState>}
            </Box>
         )}

         {/* ---------- телефон: карточка листом снизу ---------- */}
         {mobile && (
            <Sheet open={Boolean(open)} onClose={close} label={open ? "Карточка" : ""}>
               {panelContent()}
            </Sheet>
         )}
      </Box>
   );
}

/*
 * Слайдер ⇄ карточка на его месте. Высота у них одна (слайдер собран в геометрии карточки), поэтому ничего
 * не двигается: новое лежит под старым, а старое полсекунды тает сверху и исчезает. Кадр справа — тот же,
 * так что меняется только текст слева. Заезжает под шапку, как сам слайдер.
 */
function HeroSwap({ swapKey, children }) {
   return (
      <Crossfade swapKey={swapKey} toTop sx={{ mt: "calc(-1 * var(--header-h))" }}>
         {children}
      </Crossfade>
   );
}

// ---------------- заголовок без слайдера: Моё, Другие, поиск — коротко, в одну строку ----------------

function PageHead({ section, q, filtering, cat }) {
   const heading = q ? `«${q}»` : section === "mine" ? "Моё" : section === "other" ? "Другие" : filtering ? "" : "Каталог";
   const note =
      section === "mine"
         ? "плейлисты, хронологии, закладки и история — в этом браузере"
         : section === "other"
           ? "каталоги других стримеров"
           : q
             ? "поиск по каталогу"
             : `${count(cat.stats.videos, "видео", "видео", "видео")} · ${count(cat.stats.titles, "тайтл", "тайтла", "тайтлов")}`;
   if (!heading) return <Box sx={{ height: { xs: 12, md: 24 } }} />;
   return (
      <Stack direction="row" data-reveal sx={{ px: "var(--page-pad)", pt: { xs: 2, md: 3.5 }, pb: 2, gap: 1.5, alignItems: "baseline", flexWrap: "wrap" }}>
         <Typography component="h1" sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 800, letterSpacing: "-0.01em", lineHeight: 1.1 }}>
            {heading}
         </Typography>
         <Typography sx={{ color: color.muted, fontSize: 14 }}>{note}</Typography>
      </Stack>
   );
}

// ---------------- ряды витрины ----------------

function Shelves({ data, cat, streamer, shelf, history }) {
   const { poster, streamTile, panelFor, scope, playlists, select, isOpen } = shelf;
   const decor = useDecor();
   const look = (key) => decorOf(decor, "sections", key);
   const sorted = useMemo(() => data.titles.slice().sort(byLastDate), [data]);
   const fresh = sorted.filter((t) => t.type !== "game").slice(0, 20);
   const films = sorted.filter((t) => t.type === "film");
   const anime = sorted.filter((t) => t.type === "anime");
   const other = sorted.filter((t) => t.type === "series" || t.type === "cartoon" || t.type === "animated");
   const games = sorted.filter((t) => t.type === "game");
   // Плейлисты с записями: квадратные обложки (персоны — тоже плейлисты)
   const lists = useMemo(
      () =>
         playlists
            .map((p) => ({ playlist: p, count: data.streams.filter((s) => CatLinks.chainHas([p], { tags: s.tags, text: s.text })).length }))
            .filter((x) => x.count > 0),
      [playlists, data]
   );
   const genres = data.tags.filter((t) => t.group !== "people");
   // История по дням: «Сегодня», «Вчера», «2 декабря» — подпись перед записями каждого дня
   const days = useMemo(() => historyByDay(history, data), [history, data]);
   const top = cat.top;
   let shown = 0;

   return (
      <>
         {days.length > 0 && (
            <Row title="Продолжить просмотр" count={days.reduce((n, d) => n + d.items.length, 0)} href={href(scope || streamer.id, "history")} panel={panelFor("history")} decor={look("history")} kind="history">
               {days.flatMap((day) => {
                  if (shown >= 16) return [];
                  const items = day.items.slice(0, 16 - shown);
                  shown += items.length;
                  return [<DayLabel key={"day:" + day.label}>{day.label}</DayLabel>, ...items.map(({ stream }) => streamTile("history")(stream))];
               })}
            </Row>
         )}
         {top.titles.length > 2 && (
            <Row
               title={
                  <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                     <Box component="span" sx={{ color: "primary.main", display: "inline-flex" }}>
                        <RiFlashlightFill size={22} />
                     </Box>
                     Топ-10
                  </Box>
               }
               count={top.label}
               gap={2.5}
               panel={panelFor("top")}
               decor={look("top")} kind="top"
            >
               {top.titles.map((t, i) => (
                  <TopTile
                     key={t.key}
                     rank={i + 1}
                     title={t}
                     href={titleHref(scope, t)}
                     active={isOpen("title", t.key, "top")}
                     onClick={(e) => {
                        if (!plainClick(e)) return;
                        e.preventDefault();
                        select("title", t.key, "top");
                     }}
                  />
               ))}
            </Row>
         )}
         {fresh.length > 0 && (
            <Row title="Новинки на стримах" panel={panelFor("fresh")} decor={look("fresh")} kind="fresh">
               {fresh.map(poster("fresh"))}
            </Row>
         )}
         {cat.franchises.length > 0 && (
            <Row title="Франшизы" count={cat.franchises.length} gap={2} decor={look("franchises")} kind="franchises">
               {cat.franchises.map((f) => (
                  <FranchiseTile key={f.key} franchise={f} href={franchiseHref(f.key)} />
               ))}
            </Row>
         )}
         {films.length > 0 && (
            <Row title="Кино" count={films.length} href={catHref(scope, { kind: "catalog", extra: { type: "film" } })} panel={panelFor("films")} decor={look("films")} kind="films">
               {films.slice(0, 40).map(poster("films"))}
            </Row>
         )}
         {cat.chronologies.length > 0 && (
            <Row title="Хронологии" count={cat.chronologies.length} gap={2} decor={look("chronologies")} kind="chronologies">
               {cat.chronologies.map((c) => (
                  <ChronoTile key={c.id} chrono={c} span={chronologySpan(c)} href={chronoHref(c.id)} />
               ))}
            </Row>
         )}
         {anime.length > 0 && (
            <Row title="Аниме" count={anime.length} href={catHref(scope, { kind: "catalog", extra: { type: "anime" } })} panel={panelFor("anime")} decor={look("anime")} kind="anime">
               {anime.slice(0, 40).map(poster("anime"))}
            </Row>
         )}
         {genres.length > 0 && (
            <Row title="Жанры" decor={look("genres")} kind="genres">
               {genres.map((g, i) => (
                  <GenreTile
                     key={g.name}
                     name={g.name}
                     count={g.count}
                     index={i}
                     decor={decorOf(decor, "genres", g.name)}
                     onClick={() => {
                        // Жанр — отдельная страница: наверх и большой заголовок
                        window.scrollTo({ top: 0, behavior: "instant" });
                        navigate(catHref(scope, { kind: "catalog", tag: g.name.toLowerCase() }));
                     }}
                  />
               ))}
            </Row>
         )}
         {other.length > 0 && (
            <Row title="Сериалы и мульты" count={other.length} panel={panelFor("other")} decor={look("other")} kind="other">
               {other.map(poster("other"))}
            </Row>
         )}
         {games.length > 0 && (
            <Row title="Игры" count={games.length} href={catHref(scope, { kind: "games" })} panel={panelFor("games")} decor={look("games")} kind="games">
               {games.map(poster("games"))}
            </Row>
         )}
         {lists.length > 0 && (
            <Row title="Плейлисты" count={lists.length} decor={look("playlists")} kind="playlists">
               {lists.map(({ playlist, count: n }) => (
                  <PlaylistTile key={playlist.slug} name={playlist.name} cover={playlist.cover} count={n} href={playlistHref(scope, playlist.slug)} decor={decorOf(decor, "playlists", playlist.slug)} />
               ))}
            </Row>
         )}
         {/* «все ›» ведёт во «Все записи» — эта страница только в разработке */}
         <Row title="Записи стримов" count={data.streams.length} href={DEV ? catHref(scope, { kind: "records" }) : undefined} panel={panelFor("streams")} decor={look("streams")} kind="streams">
            {data.streams.slice(0, 24).map((s) => streamTile("streams", { meta: (s.date || "").slice(0, 4) })(s))}
         </Row>
      </>
   );
}

// ---------------- Моё ----------------

function Mine({ data, cat, shelf, libraryKeys, statuses, history }) {
   const { poster, streamTile, panelFor } = shelf;
   const allLists = useStore(KEYS.lists);
   const [editList, setEditList] = useState(null); // id подборки в окне правки
   // Свои подборки: «Смотреть позже», плейлисты и франшизы (созданные здесь или кнопкой «в плейлист» в карточке).
   // Сначала франшизы, потом плейлисты; пустые свои — тоже видно (с подсказкой)
   const lists = listsOf(allLists)
      .map((list) => ({
         ...list,
         entries: list.items
            .map((item) => (item.startsWith("s:") ? { kind: "s", value: data.streamById.get(item.slice(2)) } : { kind: "t", value: data.titleByKey.get(item.slice(2)) }))
            .filter((e) => e.value),
      }))
      .filter((list) => list.entries.length || list.id !== "later")
      .sort((a, b) => (b.kind === "franchise") - (a.kind === "franchise"));
   const editing = editList && listsOf(allLists).find((l) => l.id === editList);
   const newCollection = (kind) => {
      const id = createList(kind === "franchise" ? "Моя франшиза" : "Мой плейлист");
      if (kind === "franchise") updateList(id, (l) => ({ ...l, kind }));
      setEditList(id);
   };
   const opened = Object.entries(history)
      .map(([id, v]) => ({ stream: data.streamById.get(id), at: (v && v.openedAt) || 0 }))
      .filter((x) => x.stream)
      .sort((a, b) => b.at - a.at);
   const newChrono = () => navigate(chronoHref("my-" + createChrono("Моя хронология")) + "?edit=1");

   return (
      <>
         {/* Свои хронологии: всегда видно, даже пустое — с кнопкой «Новая хронология» */}
         <Row title="Мои хронологии" count={cat.mine.length || null} gap={2}>
            <NewChronoTile onClick={newChrono} />
            {cat.mine.map((c) => (
               <ChronoTile key={c.id} chrono={c} span={chronologySpan(c)} href={chronoHref(c.id)} />
            ))}
         </Row>
         {/* Свои франшизы и плейлисты: шапка с обложкой и фоном (✎ — поменять), ниже — ряд */}
         <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, mb: 2, flexWrap: "wrap" }}>
            <Button startIcon={<RiAddLine size={18} />} onClick={() => newCollection("playlist")} sx={{ color: "#fff", bgcolor: alpha("#fff", 0.08), "&:hover": { bgcolor: alpha("#fff", 0.14) } }}>
               Новый плейлист
            </Button>
            <Button startIcon={<RiAddLine size={18} />} onClick={() => newCollection("franchise")} sx={{ color: "#fff", bgcolor: alpha("#fff", 0.08), "&:hover": { bgcolor: alpha("#fff", 0.14) } }}>
               Новая франшиза
            </Button>
         </Stack>
         {lists.map((list) => (
            <Box key={list.id} sx={{ mb: { xs: 3, md: 4.5 } }}>
               <CollectionHead list={list} count={list.entries.length} onEdit={() => setEditList(list.id)} />
               {list.entries.length ? (
                  <Row panel={panelFor("list-" + list.id)}>{list.entries.map((e) => (e.kind === "s" ? streamTile("list-" + list.id)(e.value) : poster("list-" + list.id)(e.value)))}</Row>
               ) : (
                  <Typography sx={{ px: "var(--page-pad)", color: color.muted, fontSize: 14 }}>Пусто — добавляй фильмы и записи кнопкой ≡+ в карточке.</Typography>
               )}
            </Box>
         ))}
         {editing && <CollectionDialog key={editing.id} list={editing} onClose={() => setEditList(null)} />}
         {MEDIA_STATUSES.map((s) => {
            const list = libraryKeys.filter((k) => statuses[k] === s.id).map((k) => data.titleByKey.get(k.slice(6)));
            return list.length ? (
               <Row key={s.id} title={s.label} count={list.length} panel={panelFor("mine-" + s.id)}>
                  {list.map(poster("mine-" + s.id))}
               </Row>
            ) : null;
         })}
         {opened.length > 0 && (
            <Row title="Открывал" count={opened.length} href={href(data.streams[0] ? data.streams[0].streamer : "", "history")} panel={panelFor("opened")}>
               {opened.slice(0, 30).map(({ stream }) => streamTile("opened")(stream))}
            </Row>
         )}
         {!libraryKeys.length && !opened.length && !lists.length && (
            <EmptyState title="Здесь будет твоё">Открой видео, нажми «в плейлист» или добавь тайтл в библиотеку — кнопки в карточке. Хронологию можно собрать из любых видео.</EmptyState>
         )}
      </>
   );
}

// Плитка «+ Новая хронология» — как FAB в Android: крупная, с плюсом
function NewChronoTile({ onClick }) {
   return (
      <Box
         component="button"
         type="button"
         onClick={onClick}
         data-card
         sx={{
            width: { xs: 280, md: 340 },
            flex: "none",
            aspectRatio: "16 / 10",
            borderRadius: "var(--r-md)",
            border: `1.5px dashed ${alpha("#fff", 0.25)}`,
            bgcolor: "transparent",
            color: "#fff",
            font: "inherit",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 1.25,
            transition: "border-color .2s, background-color .2s",
            "&:hover": { borderColor: "primary.main", bgcolor: alpha("#fff", 0.03) },
         }}
      >
         <Box sx={{ width: 56, height: 56, borderRadius: "var(--r-md)", display: "grid", placeItems: "center", bgcolor: "primary.main", color: "primary.contrastText", boxShadow: (t) => `0 6px 20px ${alpha(t.palette.primary.main, 0.5)}` }}>
            <RiAddLine size={30} />
         </Box>
         <Typography sx={{ fontWeight: 700, fontSize: 17 }}>Новая хронология</Typography>
         <Typography sx={{ color: color.muted, fontSize: 13, display: "flex", alignItems: "center", gap: 0.5 }}>
            <RiRoadMapLine size={14} /> видео по порядку событий
         </Typography>
      </Box>
   );
}

// ---------------- шапка плейлиста ----------------

// Квадратная обложка 1:1, название (с родителем), сколько записей и вложенные плейлисты
function PlaylistHead({ chain, scope, count: total, data, order, onOrder, decor }) {
   const playlist = chain[chain.length - 1];
   const slugs = chain.map((p) => p.slug);
   const children = data
      ? playlist.children
           .map((child) => ({ child, n: data.streams.filter((s) => CatLinks.chainHas(chain.concat(child), { tags: s.tags, text: s.text })).length }))
           .filter((x) => x.n > 0)
      : [];
   return (
      <Stack direction="row" data-reveal sx={{ px: "var(--page-pad)", mb: 3, gap: { xs: 2, md: 3 }, alignItems: "center" }}>
         <Box
            sx={{
               position: "relative",
               flex: "none",
               width: { xs: 96, md: 140 },
               aspectRatio: "1 / 1",
               borderRadius: `${radius.lg}`,
               overflow: "hidden",
               bgcolor: color.surface,
               display: "grid",
               placeItems: "center",
               fontFamily: font.display,
               fontSize: { xs: 48, md: 72 },
               color: alpha("#fff", 0.6),
            }}
         >
            {decor ? (
               <DecorCover decor={decor} sx={{ position: "absolute", inset: 0 }} />
            ) : (
               <>
                  {playlist.name.charAt(0)}
                  {playlist.cover && (
                     <Box component="img" src={playlist.cover} alt="" onError={(e) => e.currentTarget.remove()} sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />
                  )}
               </>
            )}
         </Box>
         <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
               <Typography sx={{ color: color.muted, fontSize: 13, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>Плейлист</Typography>
               {DEV && <DecorEditLink group="playlists" itemKey={slugs.join("/")} />}
            </Stack>
            <Typography component="h2" sx={{ fontSize: { xs: 26, md: 38 }, fontWeight: 600, lineHeight: 1.1 }}>
               {chain.map((p) => p.name).join(" · ")}
            </Typography>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 1, flexWrap: "wrap" }}>
               <Typography sx={{ color: color.muted }}>{count(total, "запись", "записи", "записей")}</Typography>
               <Segmented
                  size="sm"
                  value={order}
                  onChange={onOrder}
                  options={[
                     { value: "old", label: "С начала" },
                     { value: "new", label: "Сначала новые" },
                  ]}
               />
            </Stack>
            {children.length > 0 && (
               <Stack direction="row" sx={{ gap: 1, mt: 1.5, flexWrap: "wrap" }}>
                  {children.map(({ child, n }) => (
                     <Btn key={child.slug} size="sm" tone="soft" href={playlistHref(scope, slugs.concat(child.slug))}>
                        {child.name} · {n}
                     </Btn>
                  ))}
               </Stack>
            )}
         </Box>
      </Stack>
   );
}

// Подпись дня в ряду истории — вертикально, чтобы не занимать место
function DayLabel({ children }) {
   return (
      <Box
         aria-hidden
         sx={{
            flex: "none",
            alignSelf: "stretch",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            px: 0.25,
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            color: color.muted,
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            borderRight: `1px solid ${color.border}`,
            mb: 6,
         }}
      >
         {children}
      </Box>
   );
}

// «Другие»: каталоги остальных стримеров — аватарка, имя, сколько записей и их последние тайтлы
function OtherStreamers({ streamers }) {
   if (!streamers.length) return <EmptyState title="Других стримеров пока нет">Добавь стримера в app/streamers.config.mjs и lite/data/streamers.js — его каталог появится здесь.</EmptyState>;
   // С записями — полка с постерами; без записей — компактная сетка карточек (порядок как в конфиге)
   const filled = streamers.filter((s) => !s.counts || s.counts.streams > 0);
   const empty = streamers.filter((s) => s.counts && !s.counts.streams);
   return (
      <>
         {filled.map((s) => (
            <OtherStreamer key={s.id} streamer={s} />
         ))}
         {empty.length > 0 && (
            <Box component="section" data-reveal sx={{ px: "var(--page-pad)", mb: { xs: 3, md: 4.5 } }}>
               <Typography sx={{ color: color.muted, fontSize: 14, mb: 1.5 }}>Скоро — записи ещё не собраны</Typography>
               <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 1.5 }}>
                  {empty.map((s) => (
                     <SoonStreamer key={s.id} streamer={s} />
                  ))}
               </Box>
            </Box>
         )}
      </>
   );
}

function SoonStreamer({ streamer }) {
   const channels = (streamer.links || []).flatMap((g) => g.items || []);
   return (
      <Stack direction="row" sx={{ gap: 1.5, alignItems: "center", p: 1.5, borderRadius: `${radius.md}`, bgcolor: "rgba(255,255,255,.04)", minWidth: 0 }}>
         <Box component="a" href={catHref(streamer.id, { kind: "catalog" })} sx={{ display: "flex", gap: 1.5, alignItems: "center", color: "inherit", textDecoration: "none", minWidth: 0, flex: 1 }}>
            <StreamerAvatar streamer={streamer} size={40} />
            <Typography noWrap sx={{ fontSize: 16, fontWeight: 600 }}>
               {streamer.name}
            </Typography>
         </Box>
         {channels.map((link) => (
            <Box key={link.url} component="a" href={link.url} target="_blank" rel="noopener" title={link.name} aria-label={link.name} sx={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: `${radius.sm}`, flex: "none", "&:hover": { bgcolor: "rgba(255,255,255,.08)" } }}>
               <LinkIcon icon={link.icon} size={18} />
            </Box>
         ))}
      </Stack>
   );
}

function OtherStreamer({ streamer }) {
   const { data } = useStreamerData(streamer.id);
   const titles = data ? data.titles.slice().sort(byLastDate).slice(0, 16) : [];
   const channels = (streamer.links || []).flatMap((g) => g.items || []);
   return (
      <Box component="section" data-reveal sx={{ mb: { xs: 3, md: 4.5 } }}>
         <Stack direction="row" sx={{ px: "var(--page-pad)", mb: 1.5, gap: 2, alignItems: "center", flexWrap: "wrap" }}>
         <Stack direction="row" component="a" href={catHref(streamer.id, { kind: "catalog" })} sx={{ gap: 1.5, alignItems: "center", color: "inherit", textDecoration: "none", width: "fit-content" }}>
            <StreamerAvatar streamer={streamer} size={44} />
            <Box>
               <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700, lineHeight: 1.1 }}>
                  {streamer.name} ›
               </Typography>
               <Typography sx={{ color: color.muted, fontSize: 14 }}>
                  {!data ? "загружаю…" : data.streams.length ? `${count(data.streams.length, "запись", "записи", "записей")} · ${count(data.titles.length, "тайтл", "тайтла", "тайтлов")}` : "записей пока нет"}
               </Typography>
            </Box>
         </Stack>
         {/* Каналы стримера */}
         {channels.map((link) => (
            <Btn key={link.url} size="sm" tone="soft" href={link.url} target="_blank" rel="noopener" startIcon={<LinkIcon icon={link.icon} size={18} />}>
               {link.name}
            </Btn>
         ))}
         </Stack>
         {titles.length > 0 && (
            <Row>
               {titles.map((t) => (
                  <PosterTile key={t.key} title={t} letter={streamer.ratingLetter} owner={streamer.id} href={titleHref(streamer.id, t)} />
               ))}
            </Row>
         )}
      </Box>
   );
}

// Только в разработке: «Оформление» — в менеджер /app/decor на этой штуке (жанр, раздел, плейлист)
function DecorEditLink({ group, itemKey }) {
   return (
      <Btn size="sm" tone="soft" href={decorHref(group, itemKey)} sx={{ borderRadius: "var(--r-sm)", ...devMark }}>
         Оформление
      </Btn>
   );
}
