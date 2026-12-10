/*
 * Франшиза: /app/franchise/<slug> — «Шрек 1–4», «Астрал», «Такси»…
 * Шапка: веер постеров, название, сколько тайтлов и видео, «▶ Смотреть по порядку» (очередь fr-<slug>:
 * все куски тайтлов от первого фильма к последнему). Ниже — тайтлы по году (карточка открывается под строкой,
 * на телефоне — листом снизу) и все видео франшизы по порядку.
 * Склейка — lib/catalog.js (findFranchises), свои правила — src/data/franchises.js.
 */
import { lazy, Suspense, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { DisplayTitle, Loader, EmptyState, InlineGrid, PosterTile, MediaCounts, color, typeLabel } from "../kit";
import { pill } from "../components/SaveToList.jsx";
import Sheet from "../components/Sheet.jsx";
import { FeedItem } from "./Watch.jsx";
import { useCatalog } from "../lib/catalog.js";
import { useStore, KEYS } from "../lib/store.js";
import { navigate, watchHref, titleHref, catHref } from "../lib/router.js";
import { useHeroMode } from "../lib/ui.js";
import { count } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";
import { RiPlayFill, RiStackFill } from "../lib/icons.js";

const TitlePanel = lazy(() => import("../components/TitlePanel.jsx"));

export default function Franchise({ streamer, streamers, data, route, playlists = [] }) {
   const root = useRef(null);
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const cat = useCatalog(data, { playlists });
   const statuses = useStore(KEYS.status);
   const positions = useStore(KEYS.watch);
   const [open, setOpen] = useState("");
   useHeroMode(true);
   const key = decodeURIComponent(route.param || "");
   const franchise = cat ? cat.franchises.find((f) => f.key === key) : null;
   const queue = cat ? cat.franchiseChronologies.find((c) => c.id === "fr-" + key) : null;
   const scope = streamer.id;

   useGSAP(() => franchise && reveal("[data-reveal]", { y: 16, stagger: 0.05 }), { scope: root, dependencies: [Boolean(franchise)] });

   if (!data || !cat) return <Loader />;
   if (!franchise) {
      return (
         <EmptyState title="Такой франшизы нет" sx={{ pt: 12 }}>
            <ButtonBase href={catHref(streamer.id, { kind: "catalog" })} sx={{ ...pill, mt: 2 }}>
               ← Каталог
            </ButtonBase>
         </EmptyState>
      );
   }

   const first = queue && queue.items[0];
   const list = "chrono:fr-" + franchise.key;
   const playAll = () => first && navigate(watchHref(scope, first.stream.id, { time: first.start || null, list }));
   const types = Array.from(new Set(franchise.titles.map((t) => typeLabel[t.type]).filter(Boolean))).join(", ");
   const panel = open ? (
      <Suspense fallback={<Loader sx={{ minHeight: 240 }} />}>
         <TitlePanel titleKey={open} data={data} cat={cat} streamer={streamer} streamers={streamers} onClose={() => setOpen("")} />
      </Suspense>
   ) : null;

   return (
      <Box ref={root} sx={{ pb: 8 }}>
         {/* ---------- шапка: веер постеров и название ---------- */}
         <Box sx={{ position: "relative", mt: "calc(-1 * var(--header-h))", pt: "calc(var(--header-h) + 24px)", pb: { xs: 3, md: 5 }, overflow: "hidden" }}>
            {franchise.posters[0] && (
               <Box aria-hidden component="img" src={franchise.posters[0]} alt="" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", filter: "blur(40px) saturate(1.4)", opacity: 0.4, transform: "scale(1.2)" }} />
            )}
            <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,.5), rgba(0,0,0,.55) 55%, #000)" }} />
            <Stack direction={{ xs: "column", md: "row" }} sx={{ position: "relative", px: "var(--page-pad)", gap: { xs: 3, md: 5 }, alignItems: { xs: "center", md: "flex-end" }, textAlign: { xs: "center", md: "left" } }}>
               {/* Веер */}
               <Box data-reveal sx={{ position: "relative", width: { xs: 260, md: 320 }, height: { xs: 200, md: 240 }, flex: "none" }}>
                  {franchise.posters.slice(0, 4).map((src, i, all) => {
                     const mid = (all.length - 1) / 2;
                     const d = i - mid;
                     return (
                        <Box
                           key={src + i}
                           component="img"
                           src={src}
                           alt=""
                           sx={{
                              position: "absolute",
                              left: "50%",
                              bottom: 0,
                              width: { xs: 118, md: 140 },
                              aspectRatio: "2 / 3",
                              objectFit: "cover",
                              borderRadius: "var(--r-sm)",
                              boxShadow: "0 14px 36px rgba(0,0,0,.6)",
                              transformOrigin: "50% 110%",
                              transform: `translateX(-50%) rotate(${d * 10}deg) translateY(${Math.abs(d) * 6}px)`,
                              zIndex: 10 - Math.round(Math.abs(d) * 2),
                           }}
                        />
                     );
                  })}
               </Box>
               <Stack sx={{ gap: 1.25, minWidth: 0, alignItems: { xs: "center", md: "flex-start" } }}>
                  <Stack data-reveal direction="row" sx={{ alignItems: "center", gap: 0.75, color: "primary.light", fontWeight: 700, fontSize: 14 }}>
                     <RiStackFill size={16} /> Франшиза{types ? ` · ${types}` : ""}
                  </Stack>
                  <DisplayTitle data-reveal size={{ xs: 44, md: 72 }} sx={{ overflowWrap: "anywhere" }}>
                     {franchise.name}
                  </DisplayTitle>
                  <Stack data-reveal direction="row" sx={{ gap: 1.5, alignItems: "center", flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, color: alpha("#fff", 0.75) }}>
                     <span>{count(franchise.titles.length, "тайтл", "тайтла", "тайтлов")}</span>
                     <MediaCounts videos={franchise.videos} sources={null} />
                     {franchise.years.length > 0 && <span>{Array.from(new Set(franchise.years)).join("–")}</span>}
                  </Stack>
                  <Stack data-reveal direction="row" sx={{ gap: 1, mt: 1 }}>
                     <ButtonBase
                        onClick={playAll}
                        disabled={!first}
                        sx={{ height: 52, px: 3.5, gap: 1, borderRadius: "var(--r-btn)", font: "inherit", fontSize: 17, fontWeight: 700, color: "primary.contrastText", bgcolor: "primary.main", boxShadow: (t) => `0 8px 24px ${alpha(t.palette.primary.main, 0.45)}`, "&.Mui-disabled": { opacity: 0.5 } }}
                     >
                        <RiPlayFill size={22} /> Смотреть по порядку
                     </ButtonBase>
                  </Stack>
               </Stack>
            </Stack>
         </Box>

         {/* ---------- тайтлы по году ---------- */}
         <Box sx={{ px: "var(--page-pad)" }}>
            <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700, mb: 1.5 }}>
               По порядку выхода
            </Typography>
            <InlineGrid
               active={!mobile && open ? franchise.titles.findIndex((t) => t.key === open) : -1}
               panel={!mobile ? panel : null}
               sx={{ gridTemplateColumns: { xs: "repeat(auto-fill, minmax(104px, 1fr))", sm: "repeat(auto-fill, minmax(140px, 1fr))", md: "repeat(auto-fill, minmax(180px, 1fr))" }, gap: { xs: 1.25, md: 2 }, mb: 5 }}
            >
               {franchise.titles.map((t) => (
                  <Box key={t.key} sx={{ "& > a": { width: "100% !important" } }}>
                     <PosterTile
                        title={t}
                        letter={streamer.ratingLetter}
                        owner={streamer.id}
                        status={statuses["title:" + t.key]}
                        active={open === t.key}
                        href={titleHref(scope, t)}
                        onClick={(e) => {
                           if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                           e.preventDefault();
                           setOpen(open === t.key ? "" : t.key);
                        }}
                     />
                     <Typography sx={{ mt: 0.75, fontSize: 13, color: color.muted }}>
                        {[t.year, count(cat.titleInfo(t).videos, "видео", "видео", "видео")].filter(Boolean).join(" · ")}
                     </Typography>
                  </Box>
               ))}
            </InlineGrid>

            {queue && queue.items.length > 0 && (
               <>
                  <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700, mb: 1.5 }}>
                     Все видео по порядку <Box component="span" sx={{ color: color.muted, fontSize: 15, fontWeight: 400 }}>{queue.items.length}</Box>
                  </Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))", xl: "repeat(3, minmax(0, 1fr))" }, gap: 0.5 }}>
                     {queue.items.map((item, i) => (
                        <FeedItem
                           key={item.stream.id + ":" + i}
                           index={i + 1}
                           stream={item.stream}
                           href={watchHref(scope, item.stream.id, { time: item.start || null, list })}
                           position={positions[item.stream.id]}
                           why={item.label}
                        />
                     ))}
                  </Box>
               </>
            )}
         </Box>

         {mobile && (
            <Sheet open={Boolean(open)} onClose={() => setOpen("")} label="Карточка">
               {panel}
            </Sheet>
         )}
      </Box>
   );
}
