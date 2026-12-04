/*
 * История просмотров — отдельная страница (/app/history): записи, которые открывал, по дням —
 * «Сегодня», «Вчера», «2 декабря». Хранится в браузере (общая с lite). Кнопка «Очистить» — в два нажатия.
 */
import { useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { DisplayTitle, StreamTile, Btn, Loader, EmptyState, color } from "../kit";
import { useStore, updateStore, KEYS } from "../lib/store.js";
import { streamHref, catHref } from "../lib/router.js";
import { count } from "../lib/format.js";
import { useGSAP, reveal } from "../lib/gsap.js";

// «Сегодня», «Вчера», «2 декабря», «2 декабря 2025»
export function dayLabel(time, now = new Date()) {
   const day = new Date(time);
   const start = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
   const diff = Math.round((start(now) - start(day)) / 86400000);
   if (diff === 0) return "Сегодня";
   if (diff === 1) return "Вчера";
   return day.toLocaleDateString("ru-RU", { day: "numeric", month: "long", ...(day.getFullYear() !== now.getFullYear() && { year: "numeric" }) });
}

// [{ label, items: [{ stream, at }] }] — по дням, свежие сверху
export function historyByDay(history, data) {
   const items = Object.entries(history || {})
      .map(([id, v]) => ({ stream: data.streamById.get(id), at: (v && v.openedAt) || 0 }))
      .filter((x) => x.stream)
      .sort((a, b) => b.at - a.at);
   const groups = [];
   for (const item of items) {
      const label = item.at ? dayLabel(item.at) : "Раньше";
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(item);
      else groups.push({ label, items: [item] });
   }
   return groups;
}

export default function History({ streamer, data }) {
   const root = useRef(null);
   const history = useStore(KEYS.history);
   const positions = useStore(KEYS.watch);
   const [confirm, setConfirm] = useState(false);
   const groups = useMemo(() => (data ? historyByDay(history, data) : []), [history, data]);
   const total = groups.reduce((n, g) => n + g.items.length, 0);

   useGSAP(() => data && reveal("[data-reveal]", { y: 16, stagger: 0.04 }), { scope: root, dependencies: [Boolean(data)] });

   if (!data) return <Loader />;

   return (
      <Box ref={root} sx={{ px: "var(--page-pad)", pt: { xs: 3, md: 5 }, pb: 6 }}>
         <Stack direction="row" data-reveal sx={{ alignItems: "flex-end", gap: 2, flexWrap: "wrap", mb: 3 }}>
            <Box sx={{ flex: 1 }}>
               <DisplayTitle size={{ xs: 44, md: 48 }}>История</DisplayTitle>
               <Typography sx={{ color: color.muted, mt: 0.5 }}>{total ? count(total, "запись", "записи", "записей") : "пока пусто"} · хранится только в этом браузере</Typography>
            </Box>
            <Btn size="sm" tone="soft" href={catHref(streamer.id, { kind: "catalog" })}>
               ← Каталог
            </Btn>
            {total > 0 && (
               <Btn
                  size="sm"
                  tone="danger"
                  onClick={() => {
                     if (!confirm) return setConfirm(true);
                     updateStore(KEYS.history, () => ({}));
                     setConfirm(false);
                  }}
                  onBlur={() => setConfirm(false)}
               >
                  {confirm ? "Точно очистить?" : "Очистить историю"}
               </Btn>
            )}
         </Stack>

         {!total && <EmptyState title="Ты ещё ничего не открывал">Открой запись в каталоге — она появится здесь.</EmptyState>}

         {groups.map((group) => (
            <Box key={group.label} component="section" data-reveal sx={{ mb: 4 }}>
               <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700, mb: 1.5 }}>
                  {group.label}{" "}
                  <Box component="span" sx={{ color: color.muted, fontSize: 15, fontWeight: 400 }}>
                     {group.items.length}
                  </Box>
               </Typography>
               <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))", gap: 2.5 }}>
                  {group.items.map(({ stream, at }) => (
                     <StreamTile
                        key={stream.id}
                        stream={stream}
                        href={streamHref(stream.streamer || streamer.id, stream.id)}
                        position={positions[stream.id]}
                        meta={at ? "открыл в " + new Date(at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) : ""}
                        width="100%"
                     />
                  ))}
               </Box>
            </Box>
         ))}
      </Box>
   );
}
