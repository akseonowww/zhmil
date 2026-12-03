/*
 * Все записи стримов: фильтр по темам, персонам и году, подгрузка порциями при прокрутке.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Avatar from "@mui/material/Avatar";
import { Loader as PageLoader, EmptyState, StreamTile, DisplayTitle, color } from "../kit";
import { href } from "../lib/router.js";
import { formatDate } from "../lib/format.js";
import { useStore, KEYS } from "../lib/store.js";
import { setQuery } from "../lib/router.js";
import { count } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";

const PAGE = 24;

export default function Records({ streamer, data, route }) {
   const root = useRef(null);
   const sentinel = useRef(null);
   const positions = useStore(KEYS.watch);
   const tag = route.query.get("tag") || "";
   const year = route.query.get("year") || "";
   const [shown, setShown] = useState(PAGE);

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
               <Chip key={t.name} label={t.name} size="small" clickable color={tag === t.name ? "primary" : "default"} variant={tag === t.name ? "filled" : "outlined"} onClick={() => setQuery({ tag: tag === t.name ? "" : t.name })} />
            ))}
         </Stack>
         <Stack data-reveal direction="row" sx={{ gap: 1, flexWrap: "wrap", mb: 3 }}>
            {people.map((p) => (
               <Chip
                  key={p.name}
                  size="small"
                  avatar={<Avatar src={p.avatar || undefined}>{p.name[0]}</Avatar>}
                  label={p.name}
                  clickable
                  color={tag === p.name ? "primary" : "default"}
                  onClick={() => setQuery({ tag: tag === p.name ? "" : p.name })}
               />
            ))}
         </Stack>

         {list.length ? (
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: { xs: 2, md: 3 } }}>
               {list.slice(0, shown).map((stream) => (
                  <StreamTile key={stream.id} stream={stream} href={href(streamer.id, "watch", stream.id)} position={positions[stream.id]} meta={formatDate(stream.date)} width="100%" />
               ))}
            </Box>
         ) : (
            <EmptyState title="Записей не нашлось">Сними часть фильтров.</EmptyState>
         )}
         {shown < list.length && <Box ref={sentinel} sx={{ height: 1 }} />}
      </Box>
   );
}
