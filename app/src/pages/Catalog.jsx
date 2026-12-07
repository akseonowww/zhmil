/*
 * Каталог: в одном ряду КАТАЛОГ · Всё / Моё / Другие · поиск (подсказки под полем, как в Apple TV — Enter ищет всё).
 *   Всё — каталог Жмиля (основного стримера), Моё — закладки и история, Другие — каталоги других стримеров.
 * Ниже — большая карусель последних работ, ряды Кино / Жанры / Аниме / Игры / Плейлисты (квадраты) / Записи стримов.
 *
 * Адреса (схема — lib/router.js): /app/cat, /app/cat/@Жмиль, …/p/дудь (плейлист), …/g (все игры),
 * фильтры — ?tag=аниме&q=…&type=film&mode=mine. Нажал на обложку или превью — блок открывается прямо
 * под этим рядом (в сетке — под строкой), а адрес меняется на …/707636 (…/g/мафия-2, …/s/<запись>).
 * По такой ссылке блок открывается вверху каталога. Пока блок открыт, список под ним — прежний.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { DisplayTitle, Segmented, Row, PosterTile, StreamTile, GenreTile, PlaylistTile, Btn, Rating, Loader, EmptyState, InlineGrid, StreamerAvatar, LinkIcon, color, font, radius, typeLabel } from "../kit";
import CatalogSearch from "../components/CatalogSearch.jsx";
import { historyByDay } from "./History.jsx";
import { useStore, KEYS, MEDIA_STATUSES, listsOf } from "../lib/store.js";
import { navigate, parseRoute, catHref, titleHref, streamHref, playlistHref, href } from "../lib/router.js";
import CatLinks from "../lib/links.js";
import { simplify, count, formatDate } from "../lib/format.js";
import { heroImage, useStreamerData } from "../lib/data.js";
import { gsap, useGSAP, reveal, revealOnScroll, reducedMotion } from "../lib/gsap.js";
import { RiCloseLine, RiArrowLeftSLine, RiArrowRightSLine } from "../lib/icons.js";

const byLastDate = (a, b) => String(b.lastDate || "").localeCompare(String(a.lastDate || ""));

// Блоки грузятся отдельным файлом — только когда что-то открыли
const TitlePanel = lazy(() => import("../components/TitlePanel.jsx"));
const StreamPanel = lazy(() => import("../components/StreamPanel.jsx"));

// Обычный клик открывает блок; Ctrl/⌘/Shift-клик и средняя кнопка — ссылка в новой вкладке, как обычно
const plainClick = (e) => !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0);

export default function Catalog({ streamer, streamers, data, route, scope = "", playlists = [] }) {
   const root = useRef(null);
   const statuses = useStore(KEYS.status);
   const history = useStore(KEYS.history);
   const positions = useStore(KEYS.watch);

   // Адрес блока (фильм, игра, запись) или списка. Пока блок открыт, список берём из прошлого адреса списка
   const cat = route.cat || { kind: "catalog", slugs: [] };
   const panelKind = cat.kind === "title" || cat.kind === "game" || cat.kind === "stream";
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
   const routeKey = cat.kind + "|" + cat.id + "|" + CatLinks.formatEpisode(cat.episode) + "|" + (cat.time || "");
   useEffect(() => {
      if (!data) return;
      if (cat.kind === "title" || cat.kind === "game") {
         const title = CatLinks.matchTitle(data.titles, cat.id, cat.kind);
         if (!title) {
            navigate(listHref(), { replace: true }); // нет такого — просто каталог
            return;
         }
         setOpen((current) =>
            current && current.kind === "title" && current.key === title.key ? current : { kind: "title", key: title.key, row: "link", episode: cat.episode }
         );
         // Адрес по правилам: имя → id Кинопоиска, S02E24 → s2e24
         const canonical = titleHref(scope, title, cat.episode);
         if (decodeURI(window.location.pathname + window.location.search) !== decodeURI(canonical)) navigate(canonical, { replace: true });
      } else if (cat.kind === "stream") {
         setOpen((current) => (current && current.kind === "stream" && current.key === cat.id ? current : { kind: "stream", key: cat.id, row: "link", time: cat.time }));
      } else {
         setOpen(null);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [data, routeKey]);

   // Повторный клик по той же обложке закрывает блок
   const select = (kind, key, row) => {
      const same = open && open.kind === kind && open.key === key && open.row === row;
      if (same) return close();
      setOpen({ kind, key, row });
      if (kind === "title") navigate(titleHref(scope, data.titleByKey.get(key) || key), { replace: true });
      else navigate(streamHref(scope, key), { replace: true, state: { view: "catalog" } });
   };
   const close = () => {
      setOpen(null);
      navigate(listHref(), { replace: true });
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
      if (playlist && playlist.order === "old") streams = streams.slice().reverse();
      return { titles, streams: playlist ? streams : streams.slice(0, 60) };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [data, filtering, q, tag, type, status, statuses, playlist]);

   useGSAP(() => data && reveal("[data-reveal]", { y: 16, stagger: 0.04 }), { scope: root, dependencies: [Boolean(data), filtering, mode] });
   useGSAP(() => filtered && revealOnScroll("[data-grid] [data-card]"), { scope: root, dependencies: [filtered] });

   if (!data) return <Loader />;

   const libraryKeys = Object.keys(statuses).filter((k) => k.startsWith("title:") && data.titleByKey.has(k.slice(6)));
   const isOpen = (kind, key, row) => Boolean(open && open.kind === kind && open.key === key && open.row === row);

   // Обложка тайтла в ряду row
   const poster = (row) => (title) => (
      <PosterTile
         key={title.key}
         title={title}
         letter={streamer.ratingLetter}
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

   // Блок под рядом row (или null, если открыт не здесь)
   const panelFor = (row) => {
      if (!open || open.row !== row) return null;
      return (
         <Suspense fallback={<Loader sx={{ minHeight: 240 }} />}>
            {open.kind === "title" ? (
               <TitlePanel
                  titleKey={open.key}
                  data={data}
                  streamer={streamer}
                  streamers={streamers}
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
                  scope={scope}
                  playlists={playlists}
                  onClose={close}
                  onOpenTitle={(key) => select("title", key, row)}
               />
            )}
         </Suspense>
      );
   };
   const shelf = { poster, streamTile, panelFor, scope, playlists };

   return (
      <Box ref={root} sx={{ pb: 4 }}>
         {/* ---------- шапка каталога: всё в один ряд ---------- */}
         <Stack direction={{ xs: "column", md: "row" }} sx={{ px: "var(--page-pad)", pt: { xs: 3, md: 5 }, pb: 2.5, gap: { xs: 1.5, md: 3 }, alignItems: { md: "center" } }}>
            <Box data-reveal sx={{ flex: "none" }}>
               <DisplayTitle size={{ xs: 44, md: 48 }}>Каталог</DisplayTitle>
            </Box>
            <Segmented
               value={section}
               onChange={(value) => {
                  setOpen(null);
                  if (value === "all") navigate(catHref(mainId, { kind: "catalog" }));
                  else if (value === "mine") navigate(catHref(mainId, { kind: "catalog", extra: { mode: "mine" } }));
                  else navigate(catHref(mainId, { kind: "catalog", extra: { mode: "other" } }));
               }}
               options={[
                  { value: "all", label: "Всё" },
                  { value: "mine", label: "Моё" },
                  { value: "other", label: "Другие", disabled: !streamers || streamers.length < 2 },
               ]}
            />
            <CatalogSearch
               data={data}
               scope={scope}
               playlists={playlists}
               value={q}
               onSubmit={(word) => updateList({ q: word })}
               placeholder={`Поиск: ${count(data.streams.length, "запись", "записи", "записей")}, ${count(data.titles.length, "тайтл", "тайтла", "тайтлов")}`}
               sx={{ flex: 1, maxWidth: { md: 560 }, ml: { md: "auto" } }}
            />
         </Stack>

         {/* Другие: чей каталог открыт */}
         {section === "other" && scope && scope !== mainId && streamers && (
            <Stack component="nav" aria-label="Чей каталог" direction="row" sx={{ px: "var(--page-pad)", gap: 1, mb: 2.5, flexWrap: "wrap" }}>
               {streamers
                  .filter((s) => s.id !== mainId)
                  .map((s) => (
                     <Btn key={s.id} size="sm" tone={scope === s.id ? "accent" : "soft"} href={catHref(s.id, { kind: "catalog" })} aria-current={scope === s.id ? "page" : undefined} startIcon={<StreamerAvatar streamer={s} size={22} />}>
                        {s.name}
                     </Btn>
                  ))}
            </Stack>
         )}

         {/* ---------- плейлист: квадратная обложка, название, вложенные ---------- */}
         {playlist && <PlaylistHead chain={chain} scope={scope} count={filtered ? filtered.streams.length : 0} data={data} />}

         {/* ---------- страница жанра: большой заголовок ---------- */}
         {tag && !q && !playlist && !type && !status && (
            <Stack direction="row" data-reveal sx={{ px: "var(--page-pad)", mb: 3, gap: 2, alignItems: "flex-end", flexWrap: "wrap" }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ color: color.muted, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>Жанр</Typography>
                  <DisplayTitle component="h2" size={{ xs: 44, md: 72 }}>
                     {tag}
                  </DisplayTitle>
                  {filtered && (
                     <Typography sx={{ color: color.muted, mt: 0.75 }}>
                        {[filtered.titles.length && count(filtered.titles.length, "тайтл", "тайтла", "тайтлов"), filtered.streams.length && count(filtered.streams.length, "запись", "записи", "записей")].filter(Boolean).join(" · ")}
                     </Typography>
                  )}
               </Box>
               <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })}>
                  ← Каталог
               </Btn>
            </Stack>
         )}

         {filtering && !(tag && !q && !playlist && !type && !status) && (
            <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, flexWrap: "wrap", mb: 2 }}>
               {(playlist || listCat.kind === "games") && (
                  <Btn size="sm" tone="soft" href={catHref(scope, { kind: "catalog" })}>
                     ← Каталог
                  </Btn>
               )}
               {[q && ["q", `«${q}»`], tag && ["tag", tag], type && listCat.kind !== "games" && ["type", typeLabel[type] || type], status && ["status", (MEDIA_STATUSES.find((s) => s.id === status) || {}).label]]
                  .filter(Boolean)
                  .map(([key, label]) => (
                     <Btn key={key} size="sm" tone="soft" endIcon={<RiCloseLine size={16} />} onClick={() => updateList({ [key]: "" })}>
                        {label}
                     </Btn>
                  ))}
            </Stack>
         )}

         {/* ---------- открыто по ссылке ---------- */}
         {open && open.row === "link" && <Box sx={{ px: "var(--page-pad)", mb: { xs: 3, md: 4.5 } }}>{panelFor("link")}</Box>}

         {/* ---------- у стримера пока пусто ---------- */}
         {!filtering && mode !== "mine" && mode !== "other" && !data.streams.length && !data.titles.length && (
            <EmptyState title="Записей пока нет">
               Каталог появится, когда записи соберутся: lite/tools/script.js на канале VK Видео → файл из lite/data/streamers.js → npm start (или npm run sync).
            </EmptyState>
         )}

         {/* ---------- витрина ---------- */}
         {!filtering && mode !== "mine" && mode !== "other" && (data.streams.length > 0 || data.titles.length > 0) && (
            <>
               <Featured
                  titles={data.titles.filter((t) => t.type === "anime" || t.type === "film").sort(byLastDate).slice(0, 10)}
                  streamer={streamer}
                  scope={scope}
                  onOpen={(key) => select("title", key, "featured")}
               />
               {open && open.row === "featured" && <Box sx={{ px: "var(--page-pad)", mt: { xs: -1, md: -2 }, mb: { xs: 3, md: 4.5 } }}>{panelFor("featured")}</Box>}
               <Shelves data={data} streamer={streamer} shelf={shelf} history={history} />
            </>
         )}

         {!filtering && mode === "mine" && <Mine data={data} shelf={shelf} libraryKeys={libraryKeys} statuses={statuses} history={history} />}

         {!filtering && mode === "other" && <OtherStreamers streamers={(streamers || []).filter((s) => s.id !== mainId)} />}

         {/* ---------- результаты фильтра ---------- */}
         {filtered && (
            <Box sx={{ px: "var(--page-pad)" }}>
               {filtered.titles.length > 0 && (
                  <InlineGrid
                     data-grid
                     active={open && open.row === "results" ? filtered.titles.findIndex((t) => t.key === open.key) : -1}
                     panel={panelFor("results")}
                     sx={{ gridTemplateColumns: { xs: "repeat(auto-fill, minmax(112px, 1fr))", md: "repeat(auto-fill, minmax(196px, 1fr))" }, gap: { xs: 1.5, md: 2 }, mb: 5 }}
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
                        Записи стримов <Box component="span" sx={{ color: color.muted, fontSize: 15, fontWeight: 400 }}>{filtered.streams.length}</Box>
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
      </Box>
   );
}

// ---------------- шапка плейлиста ----------------

// Квадратная обложка 1:1, название (с родителем), сколько записей и вложенные плейлисты
function PlaylistHead({ chain, scope, count: total, data }) {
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
               borderRadius: `${radius.lg}px`,
               overflow: "hidden",
               bgcolor: color.surface,
               display: "grid",
               placeItems: "center",
               fontFamily: font.display,
               fontSize: { xs: 48, md: 72 },
               color: alpha("#fff", 0.6),
            }}
         >
            {playlist.name.charAt(0)}
            {playlist.cover && (
               <Box component="img" src={playlist.cover} alt="" onError={(e) => e.currentTarget.remove()} sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />
            )}
         </Box>
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ color: color.muted, fontSize: 13, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>Плейлист</Typography>
            <Typography component="h2" sx={{ fontSize: { xs: 26, md: 38 }, fontWeight: 600, lineHeight: 1.1 }}>
               {chain.map((p) => p.name).join(" · ")}
            </Typography>
            <Typography sx={{ color: color.muted, mt: 0.5 }}>{count(total, "запись", "записи", "записей")}{playlist.order === "old" ? " · по порядку" : ""}</Typography>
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

// ---------------- ряды витрины ----------------

function Shelves({ data, streamer, shelf, history }) {
   const { poster, streamTile, panelFor, scope, playlists } = shelf;
   const sorted = useMemo(() => data.titles.slice().sort(byLastDate), [data]);
   const films = sorted.filter((t) => t.type === "film");
   const half = Math.ceil(films.length / 2);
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
   let shown = 0;

   return (
      <>
         {days.length > 0 && (
            <Row title="История просмотров" count={days.reduce((n, d) => n + d.items.length, 0)} href={href(scope || streamer.id, "history")} panel={panelFor("history")}>
               {days.flatMap((day) => {
                  if (shown >= 16) return [];
                  const items = day.items.slice(0, 16 - shown);
                  shown += items.length;
                  return [<DayLabel key={"day:" + day.label}>{day.label}</DayLabel>, ...items.map(({ stream }) => streamTile("history")(stream))];
               })}
            </Row>
         )}
         {films.length > 0 && (
            <Row title="Кино" href={catHref(scope, { kind: "catalog", extra: { type: "film" } })} panel={panelFor("films")}>
               {films.slice(0, half).map(poster("films"))}
            </Row>
         )}
         {films.length > 1 && (
            <Row title="Кино · ещё" panel={panelFor("films-more")}>
               {films.slice(half).map(poster("films-more"))}
            </Row>
         )}
         {genres.length > 0 && (
            <Row title="Жанры">
               {genres.map((g, i) => (
                  <GenreTile key={g.name} name={g.name} count={g.count} index={i} onClick={() => {
                     // Жанр — отдельная страница: наверх и большой заголовок
                     window.scrollTo({ top: 0, behavior: "instant" });
                     navigate(catHref(scope, { kind: "catalog", tag: g.name.toLowerCase() }));
                  }} />
               ))}
            </Row>
         )}
         {anime.length > 0 && (
            <Row title="Аниме" href={catHref(scope, { kind: "catalog", extra: { type: "anime" } })} panel={panelFor("anime")}>
               {anime.map(poster("anime"))}
            </Row>
         )}
         {other.length > 0 && (
            <Row title="Другие обзоры" panel={panelFor("other")}>
               {other.map(poster("other"))}
            </Row>
         )}
         {games.length > 0 && (
            <Row title="Игры" count={games.length} href={catHref(scope, { kind: "games" })} panel={panelFor("games")}>
               {games.map(poster("games"))}
            </Row>
         )}
         {lists.length > 0 && (
            <Row title="Плейлисты" count={lists.length}>
               {lists.map(({ playlist, count: n }) => (
                  <PlaylistTile key={playlist.slug} name={playlist.name} cover={playlist.cover} count={n} href={playlistHref(scope, playlist.slug)} />
               ))}
            </Row>
         )}
         <Row title="Записи стримов" count={data.streams.length} href={catHref(scope, { kind: "records" })} panel={panelFor("streams")}>
            {data.streams.slice(0, 24).map((s) => streamTile("streams", { meta: (s.date || "").slice(0, 4) })(s))}
         </Row>
      </>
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
      <Stack direction="row" sx={{ gap: 1.5, alignItems: "center", p: 1.5, borderRadius: `${radius.md}px`, bgcolor: "rgba(255,255,255,.04)", minWidth: 0 }}>
         <Box component="a" href={catHref(streamer.id, { kind: "catalog" })} sx={{ display: "flex", gap: 1.5, alignItems: "center", color: "inherit", textDecoration: "none", minWidth: 0, flex: 1 }}>
            <StreamerAvatar streamer={streamer} size={40} />
            <Typography noWrap sx={{ fontSize: 16, fontWeight: 600 }}>
               {streamer.name}
            </Typography>
         </Box>
         {channels.map((link) => (
            <Box key={link.url} component="a" href={link.url} target="_blank" rel="noopener" title={link.name} aria-label={link.name} sx={{ display: "grid", placeItems: "center", width: 32, height: 32, borderRadius: `${radius.sm}px`, flex: "none", "&:hover": { bgcolor: "rgba(255,255,255,.08)" } }}>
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
                  <PosterTile key={t.key} title={t} letter={streamer.ratingLetter} href={titleHref(streamer.id, t)} />
               ))}
            </Row>
         )}
      </Box>
   );
}

function Mine({ data, shelf, libraryKeys, statuses, history }) {
   const { poster, streamTile, panelFor } = shelf;
   const allLists = useStore(KEYS.lists);
   // Свои плейлисты: «Смотреть позже» и созданные кнопкой «в плейлист» в карточке
   const lists = listsOf(allLists)
      .map((list) => ({
         ...list,
         entries: list.items
            .map((item) => (item.startsWith("s:") ? { kind: "s", value: data.streamById.get(item.slice(2)) } : { kind: "t", value: data.titleByKey.get(item.slice(2)) }))
            .filter((e) => e.value),
      }))
      .filter((list) => list.entries.length);
   const opened = Object.entries(history)
      .map(([id, v]) => ({ stream: data.streamById.get(id), at: (v && v.openedAt) || 0 }))
      .filter((x) => x.stream)
      .sort((a, b) => b.at - a.at);
   if (!libraryKeys.length && !opened.length && !lists.length) {
      return <EmptyState title="Здесь будет твоё">Открой запись, нажми «в плейлист» или добавь тайтл в библиотеку — кнопки в карточке.</EmptyState>;
   }
   return (
      <>
         {lists.map((list) => (
            <Row key={list.id} title={list.name} count={list.entries.length} panel={panelFor("list-" + list.id)}>
               {list.entries.map((e) => (e.kind === "s" ? streamTile("list-" + list.id)(e.value) : poster("list-" + list.id)(e.value)))}
            </Row>
         ))}
         {MEDIA_STATUSES.map((s) => {
            const list = libraryKeys.filter((k) => statuses[k] === s.id).map((k) => data.titleByKey.get(k.slice(6)));
            return list.length ? (
               <Row key={s.id} title={s.label} count={list.length} panel={panelFor("mine-" + s.id)}>
                  {list.map(poster("mine-" + s.id))}
               </Row>
            ) : null;
         })}
         {opened.length > 0 && (
            <Row title="Открывал" count={opened.length} panel={panelFor("opened")}>
               {opened.slice(0, 30).map(({ stream }) => streamTile("opened")(stream))}
            </Row>
         )}
      </>
   );
}

// ---------------- большая карусель ----------------

/*
 * Последние работы крупно: кадр со стрима (или фон с Кинопоиска), тип и год, название,
 * оценки и кнопка СМОТРЕТЬ. Листается сама раз в 7 секунд, пока не наведёшь мышь.
 */
function Featured({ titles, streamer, scope, onOpen }) {
   const track = useRef(null);
   const [index, setIndex] = useState(0);
   const paused = useRef(false);

   const go = (next) => {
      const el = track.current;
      if (!el || !titles.length) return;
      const target = (next + titles.length) % titles.length;
      const slide = el.children[target];
      if (slide) el.scrollTo({ left: slide.offsetLeft - el.offsetLeft, behavior: reducedMotion() ? "auto" : "smooth" });
   };

   useEffect(() => {
      if (reducedMotion() || titles.length < 2) return;
      const timer = setInterval(() => !paused.current && document.visibilityState === "visible" && go(index + 1), 7000);
      return () => clearInterval(timer);
   });

   const onScroll = () => {
      const el = track.current;
      if (!el) return;
      const slides = Array.from(el.children);
      const center = el.scrollLeft + el.clientWidth / 2;
      const nearest = slides.reduce((best, s, i) => (Math.abs(s.offsetLeft - el.offsetLeft + s.clientWidth / 2 - center) < Math.abs(slides[best].offsetLeft - el.offsetLeft + slides[best].clientWidth / 2 - center) ? i : best), 0);
      if (nearest !== index) setIndex(nearest);
   };

   // Текст активного слайда выезжает заново
   useGSAP(
      () => {
         if (reducedMotion() || !track.current) return;
         const slide = track.current.children[index];
         if (slide) gsap.from(slide.querySelectorAll("[data-copy]"), { autoAlpha: 0, y: 18, stagger: 0.06, duration: 0.6 });
      },
      { scope: track, dependencies: [index] }
   );

   if (!titles.length) return null;

   const arrow = (direction) => (
      <Box
         component="button"
         aria-label={direction < 0 ? "Назад" : "Вперёд"}
         onClick={() => go(index + direction)}
         sx={{
            display: { xs: "none", md: "grid" },
            placeItems: "center",
            position: "absolute",
            top: "calc(50% - 18px)",
            [direction < 0 ? "left" : "right"]: 12,
            zIndex: 3,
            width: 36,
            height: 36,
            border: 0,
            borderRadius: "50%",
            bgcolor: alpha("#1a1a1a", 0.9),
            color: "#fff",
            cursor: "pointer",
            "&:hover": { bgcolor: "#333" },
         }}
      >
         {direction < 0 ? <RiArrowLeftSLine size={22} /> : <RiArrowRightSLine size={22} />}
      </Box>
   );

   return (
      <Box
         data-reveal
         sx={{ position: "relative", mb: { xs: 3, md: 5 } }}
         onMouseEnter={() => (paused.current = true)}
         onMouseLeave={() => (paused.current = false)}
         onTouchStart={() => (paused.current = true)}
      >
         {arrow(-1)}
         <Box ref={track} onScroll={onScroll} className="row-scroller" sx={{ gap: { xs: "10px !important", md: "0 !important" }, px: { md: "0 !important" } }}>
            {titles.map((title) => {
               const image = heroImage(title);
               return (
                  <Box
                     key={title.key}
                     component="a"
                     href={titleHref(scope, title)}
                     onClick={(e) => {
                        if (!plainClick(e)) return;
                        e.preventDefault();
                        onOpen(title.key);
                     }}
                     sx={{
                        position: "relative",
                        width: { xs: "84vw", sm: "70vw", md: "100vw" },
                        height: { xs: "min(118vw, 520px)", md: "min(62vh, 560px)" },
                        borderRadius: { xs: `${radius.md}px`, md: 0 },
                        overflow: "hidden",
                        bgcolor: color.cover,
                        color: "#fff",
                        textDecoration: "none",
                        display: "block",
                     }}
                  >
                     {image ? (
                        <Box component="img" src={image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />
                     ) : (
                        <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontFamily: font.display, fontSize: 64, color: alpha("#fff", 0.3), textTransform: "uppercase", textAlign: "center", p: 4 }}>{title.title}</Box>
                     )}
                     <Box sx={{ position: "absolute", inset: 0, background: { xs: "linear-gradient(0deg, rgba(0,0,0,.92) 10%, rgba(0,0,0,.2) 60%, transparent)", md: "linear-gradient(90deg, rgba(0,0,0,.92) 18%, rgba(0,0,0,.35) 55%, transparent 80%), linear-gradient(0deg, #000 0%, transparent 25%)" } }} />
                     <Stack sx={{ position: "absolute", left: { xs: 16, md: "var(--page-pad)" }, right: 16, bottom: { xs: 18, md: 48 }, gap: 1.25, maxWidth: 560 }}>
                        <Typography data-copy sx={{ fontSize: 13, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase", opacity: 0.8 }}>
                           {[typeLabel[title.type], title.year].filter(Boolean).join(" · ")}
                        </Typography>
                        <DisplayTitle data-copy component="div" size={{ xs: 34, md: 56 }} sx={{ textShadow: "0 4px 30px rgba(0,0,0,.6)" }}>
                           {title.title}
                        </DisplayTitle>
                        <Stack data-copy direction="row" sx={{ gap: 0.75 }}>
                           <Rating kind={title.ratingFrom || "kp"} value={title.rating} sx={{ fontSize: 15 }} />
                           <Rating kind="streamer" value={title.zhmilRating} letter={streamer.ratingLetter} sx={{ fontSize: 15 }} />
                        </Stack>
                        {(title.slogan || title.genres.length > 0) && (
                           <Typography data-copy sx={{ color: alpha("#fff", 0.75), fontSize: 15 }} className="clamp-2">
                              {title.slogan || title.genres.slice(0, 3).join(" · ")}
                           </Typography>
                        )}
                        <Box data-copy>
                           <Btn tone="accent" size="lg" component="span" sx={{ mt: 0.5, borderRadius: "7px" }}>
                              Смотреть
                           </Btn>
                        </Box>
                     </Stack>
                  </Box>
               );
            })}
         </Box>
         {arrow(1)}
         <Stack direction="row" sx={{ display: { xs: "none", md: "flex" }, position: "absolute", bottom: 20, right: "var(--page-pad)", gap: 0.75 }}>
            {titles.map((t, i) => (
               <Box key={t.key} component="button" aria-label={`Слайд ${i + 1}`} onClick={() => go(i)} sx={{ width: i === index ? 24 : 8, height: 8, p: 0, border: 0, borderRadius: 4, bgcolor: i === index ? "#fff" : alpha("#fff", 0.35), cursor: "pointer", transition: "all .3s" }} />
            ))}
         </Stack>
      </Box>
   );
}
