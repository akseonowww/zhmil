/*
 * «Смотреть позже» в шапке, справа от поиска: появляется, когда что-то отложено (плейлист «Смотреть позже»
 * и фильмы со статусом «Буду смотреть»). Добавил — значок подпрыгивает. Нажал — список: обложка, название,
 * ссылка; внизу — весь раздел «Моё».
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Popover from "@mui/material/Popover";
import { alpha } from "@mui/material/styles";
import { IconBtn, color } from "../kit";
import { useStore, KEYS, listsOf } from "../lib/store.js";
import { catHref, streamHref, titleHref } from "../lib/router.js";
import { gsap, reducedMotion } from "../lib/gsap.js";
import { RiBookmarkFill, RiArrowRightSLine } from "../lib/icons.js";

export default function LaterTray({ data, streamerId, mainId }) {
   const lists = useStore(KEYS.lists);
   const statuses = useStore(KEYS.status);
   const [anchor, setAnchor] = useState(null);
   const badge = useRef(null);

   // Отложенное: сначала плейлист «Смотреть позже» (в его порядке), потом «Буду смотреть» из библиотеки
   const entries = useMemo(() => {
      const out = [];
      const seen = new Set();
      const add = (kind, id) => {
         const key = kind + ":" + id;
         if (seen.has(key)) return;
         seen.add(key);
         out.push({ kind, id });
      };
      const later = listsOf(lists)[0];
      for (const item of (later && later.items) || []) {
         const [kind, ...rest] = String(item).split(":");
         if (kind === "t" || kind === "s") add(kind, rest.join(":"));
      }
      for (const [key, value] of Object.entries(statuses || {})) if (value === "watchlist" && key.startsWith("title:")) add("t", key.slice(6));
      return out;
   }, [lists, statuses]);

   // Число выросло — значок подпрыгивает
   const before = useRef(entries.length);
   useEffect(() => {
      if (entries.length > before.current && badge.current && !reducedMotion()) {
         gsap.fromTo(badge.current, { scale: 1.6 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" });
      }
      before.current = entries.length;
   }, [entries.length]);

   if (!entries.length) return null;

   const items = entries
      .map((e) => {
         if (e.kind === "t") {
            const t = data && data.titleByKey && data.titleByKey.get(e.id);
            return t ? { key: "t" + e.id, name: t.title, sub: [t.year, t.type === "film" ? "фильм" : null].filter(Boolean).join(" · "), image: t.poster, tall: true, href: titleHref(streamerId, t) } : null;
         }
         const s = data && data.streamById && data.streamById.get(e.id);
         return s ? { key: "s" + e.id, name: s.shortTitle || s.title, sub: s.date ? String(s.date).slice(0, 10) : "запись", image: s.image, href: streamHref(s.streamer || streamerId, s.id) } : null;
      })
      .filter(Boolean);

   return (
      <>
         <IconBtn
            tone="ghost"
            aria-label={`Смотреть позже: ${entries.length}`}
            title="Смотреть позже"
            onClick={(e) => setAnchor(e.currentTarget)}
            sx={{ position: "relative", width: 40, height: 40, color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.1) } }}
         >
            <RiBookmarkFill size={20} />
            <Box ref={badge} component="span" sx={{ position: "absolute", top: 4, right: 2, minWidth: 16, height: 16, px: "4px", borderRadius: "2px", bgcolor: "primary.main", color: "primary.contrastText", fontSize: 11, fontWeight: 700, lineHeight: "16px", textAlign: "center" }}>
               {entries.length}
            </Box>
         </IconBtn>
         <Popover
            open={Boolean(anchor)}
            anchorEl={anchor}
            onClose={() => setAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{ paper: { sx: { width: 340, maxHeight: "70vh", mt: 1, bgcolor: color.elevated, border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "2px", display: "flex", flexDirection: "column" } } }}
         >
            <Typography sx={{ px: 2, pt: 1.5, pb: 1, fontWeight: 700, fontSize: 15, flex: "none" }}>Смотреть позже · {entries.length}</Typography>
            <Box sx={{ overflowY: "auto", px: 1, minHeight: 0 }}>
               {items.map((it) => (
                  <Stack
                     key={it.key}
                     component="a"
                     href={it.href}
                     direction="row"
                     onClick={() => setAnchor(null)}
                     sx={{ alignItems: "center", gap: 1.25, p: 1, borderRadius: "2px", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
                  >
                     <Box sx={{ width: it.tall ? 36 : 64, aspectRatio: it.tall ? "2 / 3" : "16 / 9", flex: "none", bgcolor: "#1b1b24", overflow: "hidden" }}>
                        {it.image && <Box component="img" src={it.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", display: "block" }} />}
                     </Box>
                     <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
                           {it.name}
                        </Typography>
                        {it.sub && <Typography sx={{ fontSize: 12, color: color.muted }}>{it.sub}</Typography>}
                     </Box>
                  </Stack>
               ))}
            </Box>
            <Stack
               component="a"
               href={catHref(mainId, { kind: "catalog", extra: { mode: "mine" } })}
               onClick={() => setAnchor(null)}
               direction="row"
               sx={{ flex: "none", alignItems: "center", justifyContent: "space-between", px: 2, py: 1.25, borderTop: `1px solid ${alpha("#fff", 0.08)}`, color: "#fff", textDecoration: "none", fontSize: 14, fontWeight: 600, "&:hover": { bgcolor: alpha("#fff", 0.05) } }}
            >
               Всё в «Моё» <RiArrowRightSLine size={18} />
            </Stack>
         </Popover>
      </>
   );
}
