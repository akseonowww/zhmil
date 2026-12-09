/*
 * Все записи стримов: фильтр по темам, персонам и году, подгрузка порциями при прокрутке.
 * Нажал на превью — запись играет блоком под этой строкой сетки (страница записи — по кнопке в блоке).
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Avatar from "@mui/material/Avatar";
import { Loader as PageLoader, EmptyState, StreamTile, InlineGrid } from "../kit";
import { streamHref, setQuery } from "../lib/router.js";
import { publicUrl } from "../lib/shared.js";
import { simplify } from "../lib/format.js";
import { formatDate } from "../lib/format.js";
import { useStore, KEYS } from "../lib/store.js";
import { count } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";

const PAGE = 24;
const StreamPanel = lazy(() => import("../components/StreamPanel.jsx"));

export default function Records({ streamer, data, route, scope = "" }) {
   const root = useRef(null);
   const sentinel = useRef(null);
   const positions = useStore(KEYS.watch);
   const tagParam = route.query.get("tag") || "";
   // ?tag=аниме → «Аниме» (регистр в адресе не важен)
   const tag = (data && tagParam && (data.tags.find((t) => simplify(t.name) === simplify(tagParam)) || {}).name) || tagParam;
   const year = route.query.get("year") || "";
   const [shown, setShown] = useState(PAGE);
   const [openId, setOpenId] = useState("");

   const years = useMemo(() => {
      if (!data) return [];
      return Array.from(new Set(data.streams.map((s) => (s.date || "").slice(0, 4)).filter(Boolean))).sort().reverse();
   }, [data]);

   const list = useMemo(() => {
      if (!data) return [];
      return data.streams.filter((s) => (!tag || s.tags.includes(tag)) && (!year || (s.date || "").startsWith(year)));
   }, [data, tag, year]);

   useEffect(() => setShown(PAGE), [tag, year]);

   // Дошли до низа — показываем следующую порцию
   useEffect(() => {
      const el = sentinel.current;
      if (!el) return;
      const observer = new IntersectionObserver((entries) => {
         if (entries[0].isIntersecting) setShown((n) => n + PAGE);
      }, { rootMargin: "800px" });
      observer.observe(el);
      return () => observer.disconnect();
   }, [data, list.length, shown]);

   useGSAP(() => data && reveal("[data-reveal]"), { scope: root, dependencies: [Boolean(data)] });

   if (!data) return <PageLoader />;
   const people = data.tags.filter((t) => t.group === "people");
   const topics = data.tags.filter((t) => t.group === "content");

   return (
      <Box ref={root} sx={{ px: "var(--page-pad)", pt: { xs: 2, md: 4 }, pb: 6 }}>
         <Box data-reveal sx={{ mb: 2 }}>
            <Typography variant="h2" component="h1" sx={{ fontSize: { xs: 36, md: 52 } }}>
               Записи стримов
            </Typography>
            <Typography sx={{ color: "text.secondary" }}>{count(list.length, "запись", "записи", "записей")}</Typography>
         </Box>

         <Stack data-reveal direction="row" sx={{ gap: 1, flexWrap: "wrap", mb: 1.5 }}>
            <Chip label="Все годы" clickable color={!year ? "primary" : "default"} variant={!year ? "filled" : "outlined"} onClick={() => setQuery({ year: "" })} />
            {years.map((y) => (
               <Chip key={y} label={y} clickable color={year === y ? "primary" : "default"} variant={year === y ? "filled" : "outlined"} onClick={() => setQuery({ year: year === y ? "" : y })} />
            ))}
         </Stack>
         <Stack data-reveal direction="row" sx={{ gap: 1, flexWrap: "wrap", mb: 1.5 }}>
            {topics.map((t) => (
               <Chip key={t.name} label={t.name} size="small" clickable color={tag === t.name ? "primary" : "default"} variant={tag === t.name ? "filled" : "outlined"} onClick={() => setQuery({ tag: tag === t.name ? "" : t.name.toLowerCase() })} />
            ))}
         </Stack>
         <Stack data-reveal direction="row" sx={{ gap: 1, flexWrap: "wrap", mb: 3 }}>
            {people.map((p) => (
               <Chip
                  key={p.name}
                  size="small"
                  avatar={<Avatar src={publicUrl(p.avatar) || undefined}>{p.name[0]}</Avatar>}
                  label={p.name}
                  clickable
                  color={tag === p.name ? "primary" : "default"}
                  onClick={() => setQuery({ tag: tag === p.name ? "" : p.name.toLowerCase() })}
               />
            ))}
         </Stack>

         {list.length ? (
            <InlineGrid
               active={openId ? list.slice(0, shown).findIndex((s) => s.id === openId) : -1}
               panel={
                  openId && (
                     <Suspense fallback={<PageLoader sx={{ minHeight: 240 }} />}>
                        <StreamPanel key={openId} streamId={openId} data={data} scope={scope} streamer={streamer} onClose={() => setOpenId("")} />
                     </Suspense>
                  )
               }
               sx={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: { xs: 2, md: 3 } }}
            >
               {list.slice(0, shown).map((stream) => (
                  <StreamTile
                     key={stream.id}
                     stream={stream}
                     href={streamHref(scope, stream.id)}
                     position={positions[stream.id]}
                     meta={formatDate(stream.date)}
                     width="100%"
                     active={openId === stream.id}
                     onClick={(e) => {
                        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                        e.preventDefault();
                        setOpenId(openId === stream.id ? "" : stream.id);
                     }}
                  />
               ))}
            </InlineGrid>
         ) : (
            <EmptyState title="Записей не нашлось">Сними часть фильтров.</EmptyState>
         )}
         {shown < list.length && <Box ref={sentinel} sx={{ height: 1 }} />}
      </Box>
   );
}
