/*
 * Каталог как в lite: КАТАЛОГ · счётчики · Всё/Моё/Другие · поиск,
 * большая карусель последних работ, ряды Кино / Жанры / Аниме / Другие обзоры / Записи стримов.
 * Фильтры живут в адресе (?q=…&tag=…&type=…&mode=…) — ссылкой можно поделиться.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { DisplayTitle, Segmented, SearchField, Row, PosterTile, StreamTile, GenreTile, PersonChip, Btn, Rating, Loader, EmptyState, color, font, radius, typeLabel } from "../kit";
import { useStore, KEYS, MEDIA_STATUSES } from "../lib/store.js";
import { setQuery, href, openTitle } from "../lib/router.js";
import { simplify, count, formatDate } from "../lib/format.js";
import { heroImage } from "../lib/data.js";
import { gsap, useGSAP, reveal, revealOnScroll, reducedMotion } from "../lib/gsap.js";
import { RiCloseLine, RiArrowLeftSLine, RiArrowRightSLine } from "../lib/icons.js";

const byLastDate = (a, b) => String(b.lastDate || "").localeCompare(String(a.lastDate || ""));

export default function Catalog({ streamer, streamers, data, route }) {
   const root = useRef(null);
   const statuses = useStore(KEYS.status);
   const history = useStore(KEYS.history);
   const positions = useStore(KEYS.watch);
   const q = route.query.get("q") || "";
   const tag = route.query.get("tag") || "";
   const type = route.query.get("type") || "";
   const status = route.query.get("status") || "";
   const mode = route.query.get("mode") || "all";
   const [text, setText] = useState(q);
   const deferred = useDeferredValue(text);

   useEffect(() => {
      const timer = setTimeout(() => deferred !== q && setQuery({ q: deferred }, { replace: true }), 300);
      return () => clearTimeout(timer);
   }, [deferred, q]);
   useEffect(() => setText(q), [q]);

   const filtering = Boolean(q || tag || type || status);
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
      const titles = data.titles
         .filter((t) => !type || t.type === type || (type === "cartoon" && t.type === "animated"))
         .filter((t) => !tag || t.tags.includes(tag))
         .filter((t) => !status || statuses["title:" + t.key] === status)
         .filter((t) => words.every((w) => t.search.includes(w)))
         .sort(byLastDate);
      const streams = type || status ? [] : data.streams.filter((s) => (!tag || s.tags.includes(tag)) && words.every((w) => s.search.includes(w))).slice(0, 60);
      return { titles, streams };
   }, [data, filtering, q, tag, type, status, statuses]);

   useGSAP(() => data && reveal("[data-reveal]", { y: 16, stagger: 0.04 }), { scope: root, dependencies: [Boolean(data), filtering, mode] });
   useGSAP(() => filtered && revealOnScroll("[data-grid] [data-card]"), { scope: root, dependencies: [filtered] });

   if (!data) return <Loader />;

   const sources = sourceShares(data.streams);
   const libraryKeys = Object.keys(statuses).filter((k) => k.startsWith("title:") && data.titleByKey.has(k.slice(6)));
   const poster = (title) => (
      <PosterTile
         key={title.key}
         title={title}
         letter={streamer.ratingLetter}
         progress={progressOf(title)}
         status={statuses["title:" + title.key]}
         href={href(streamer.id, "catalog", "", { ...Object.fromEntries(route.query), t: title.key })}
         onClick={(e) => {
            e.preventDefault();
            openTitle(title.key);
         }}
      />
   );

   return (
      <Box ref={root} sx={{ pb: 4 }}>
         {/* ---------- шапка каталога ---------- */}
         <Stack direction={{ xs: "column", md: "row" }} sx={{ px: "var(--page-pad)", pt: { xs: 3, md: 5 }, pb: 2.5, gap: 2, alignItems: { md: "flex-end" } }}>
            <Box data-reveal sx={{ flex: "none" }}>
               <DisplayTitle size={{ xs: 44, md: 48 }}>Каталог</DisplayTitle>
               <Stack direction="row" sx={{ mt: 1, gap: 1, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
                  <span>
                     {data.streams.length.toLocaleString("ru-RU")} видео ({data.titles.length} ист.)
                  </span>
                  {sources.map((s) => (
                     <Box key={s.name} component="span" sx={{ px: 0.75, py: "2px", borderRadius: `${radius.xs}px`, bgcolor: color.surface, fontSize: 12 }}>
                        {s.name} {s.share}%
                     </Box>
                  ))}
               </Stack>
            </Box>
            <Segmented
               value={mode}
               onChange={(value) => setQuery({ mode: value === "all" ? "" : value })}
               options={[
                  { value: "all", label: "Всё" },
                  { value: "mine", label: "Моё" },
                  { value: "other", label: "Другие" },
               ]}
               sx={{ mx: { md: "auto" } }}
            />
            <SearchField value={text} onChange={setText} sx={{ width: { xs: 1, md: 360 }, flex: "none" }} />
         </Stack>

         {filtering && (
            <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, flexWrap: "wrap", mb: 2 }}>
               {[q && ["q", `«${q}»`], tag && ["tag", tag], type && ["type", typeLabel[type] || type], status && ["status", (MEDIA_STATUSES.find((s) => s.id === status) || {}).label]]
                  .filter(Boolean)
                  .map(([key, label]) => (
                     <Btn key={key} size="sm" tone="soft" endIcon={<RiCloseLine size={16} />} onClick={() => setQuery({ [key]: "" })}>
                        {label}
                     </Btn>
                  ))}
            </Stack>
         )}

         {/* ---------- витрина ---------- */}
         {!filtering && mode === "all" && (
            <>
               <Featured titles={data.titles.filter((t) => t.type === "anime" || t.type === "film").sort(byLastDate).slice(0, 10)} streamer={streamer} />
               <Shelves data={data} streamer={streamer} poster={poster} positions={positions} history={history} />
            </>
         )}

         {!filtering && mode === "mine" && (
            <Mine data={data} streamer={streamer} poster={poster} libraryKeys={libraryKeys} statuses={statuses} history={history} positions={positions} />
         )}

         {!filtering && mode === "other" && (
            <EmptyState title={streamers && streamers.length > 1 ? "Реакции других стримеров" : "Других стримеров пока нет"}>
               {streamers && streamers.length > 1 ? (
                  <Stack direction="row" sx={{ gap: 1, justifyContent: "center", flexWrap: "wrap", mt: 2 }}>
                     {streamers
                        .filter((s) => s.id !== streamer.id)
                        .map((s) => (
                           <Btn key={s.id} tone="soft" href={href(s.id, "catalog")}>
                              {s.name}
                           </Btn>
                        ))}
                  </Stack>
               ) : (
                  "Добавь стримера в app/streamers.config.mjs и запусти npm run sync — его каталог появится здесь."
               )}
            </EmptyState>
         )}

         {/* ---------- результаты фильтра ---------- */}
         {filtered && (
            <Box sx={{ px: "var(--page-pad)" }}>
               {filtered.titles.length > 0 && (
                  <Box data-grid sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(auto-fill, minmax(112px, 1fr))", md: "repeat(auto-fill, minmax(160px, 1fr))" }, gap: { xs: 1.5, md: 2 }, mb: 5 }}>
                     {filtered.titles.map((title) => (
                        <Box key={title.key} sx={{ "& > a": { width: "100% !important" } }}>
                           {poster(title)}
                        </Box>
                     ))}
                  </Box>
               )}
               {filtered.streams.length > 0 && (
                  <>
                     <Typography component="h2" sx={{ fontSize: 24, fontWeight: 700, mb: 1.5 }}>
                        Записи стримов <Box component="span" sx={{ color: color.muted, fontSize: 15, fontWeight: 400 }}>{filtered.streams.length}</Box>
                     </Typography>
                     <Box data-grid sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 2.5 }}>
                        {filtered.streams.map((s) => (
                           <StreamTile key={s.id} stream={s} href={href(streamer.id, "watch", s.id)} position={positions[s.id]} meta={formatDate(s.date)} width="100%" />
                        ))}
                     </Box>
                  </>
               )}
               {!filtered.titles.length && !filtered.streams.length && <EmptyState title="Ничего не нашлось">Попробуй другое слово или сбрось фильтры.</EmptyState>}
            </Box>
         )}
      </Box>
   );
}

// ---------------- ряды витрины ----------------

function Shelves({ data, streamer, poster, positions, history }) {
   const sorted = useMemo(() => data.titles.slice().sort(byLastDate), [data]);
   const films = sorted.filter((t) => t.type === "film");
   const half = Math.ceil(films.length / 2);
   const anime = sorted.filter((t) => t.type === "anime");
   const other = sorted.filter((t) => t.type === "series" || t.type === "cartoon" || t.type === "animated");
   const genres = data.tags.filter((t) => t.group !== "people");
   const people = data.tags.filter((t) => t.group === "people");
   const recent = Object.entries(history)
      .map(([id, v]) => ({ stream: data.streamById.get(id), at: (v && v.openedAt) || 0 }))
      .filter((x) => x.stream)
      .sort((a, b) => b.at - a.at)
      .slice(0, 12);

   return (
      <>
         {recent.length > 0 && (
            <Row title="История просмотров">
               {recent.map(({ stream }) => (
                  <StreamTile key={stream.id} stream={stream} href={href(streamer.id, "watch", stream.id)} position={positions[stream.id]} meta={formatDate(stream.date)} />
               ))}
            </Row>
         )}
         {films.length > 0 && <Row title="Кино" href={href(streamer.id, "catalog", "", { type: "film" })}>{films.slice(0, half).map(poster)}</Row>}
         {films.length > 1 && <Row title="Кино · ещё">{films.slice(half).map(poster)}</Row>}
         {genres.length > 0 && (
            <Row title="Жанры">
               {genres.map((g, i) => (
                  <GenreTile key={g.name} name={g.name} count={g.count} index={i} onClick={() => setQuery({ tag: g.name })} />
               ))}
            </Row>
         )}
         {anime.length > 0 && <Row title="Аниме" href={href(streamer.id, "catalog", "", { type: "anime" })}>{anime.map(poster)}</Row>}
         {other.length > 0 && <Row title="Другие обзоры">{other.map(poster)}</Row>}
         {people.length > 0 && (
            <Row title="Персоны" gap={1}>
               {people.map((p) => (
                  <PersonChip key={p.name} name={p.name} avatar={p.avatar} count={p.count} onClick={() => setQuery({ tag: p.name })} />
               ))}
            </Row>
         )}
         <Row title="Записи стримов" count={data.streams.length} href={href(streamer.id, "records")}>
            {data.streams.slice(0, 24).map((s) => (
               <StreamTile key={s.id} stream={s} href={href(streamer.id, "watch", s.id)} position={positions[s.id]} meta={(s.date || "").slice(0, 4)} />
            ))}
         </Row>
      </>
   );
}

function Mine({ data, streamer, poster, libraryKeys, statuses, history, positions }) {
   const opened = Object.entries(history)
      .map(([id, v]) => ({ stream: data.streamById.get(id), at: (v && v.openedAt) || 0 }))
      .filter((x) => x.stream)
      .sort((a, b) => b.at - a.at);
   if (!libraryKeys.length && !opened.length) {
      return <EmptyState title="Здесь будет твоё">Открой запись или добавь тайтл в библиотеку — кнопка с закладкой в карточке.</EmptyState>;
   }
   return (
      <>
         {MEDIA_STATUSES.map((s) => {
            const list = libraryKeys.filter((k) => statuses[k] === s.id).map((k) => data.titleByKey.get(k.slice(6)));
            return list.length ? (
               <Row key={s.id} title={s.label} count={list.length}>
                  {list.map(poster)}
               </Row>
            ) : null;
         })}
         {opened.length > 0 && (
            <Row title="Открывал" count={opened.length}>
               {opened.slice(0, 30).map(({ stream }) => (
                  <StreamTile key={stream.id} stream={stream} href={href(streamer.id, "watch", stream.id)} position={positions[stream.id]} meta={formatDate(stream.date)} />
               ))}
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
function Featured({ titles, streamer }) {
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
                     href={href(streamer.id, "catalog", "", { t: title.key })}
                     onClick={(e) => {
                        e.preventDefault();
                        openTitle(title.key);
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
                           <Rating kind="kp" value={title.rating} sx={{ fontSize: 15 }} />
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

function sourceShares(streams) {
   const counts = {};
   for (const s of streams) counts[s.platform] = (counts[s.platform] || 0) + 1;
   const names = { vk: "VK Видео", youtube: "YouTube" };
   return Object.entries(counts).map(([k, n]) => ({ name: names[k] || k, share: Math.round((n / streams.length) * 100) }));
}
