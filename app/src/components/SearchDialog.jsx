/*
 * Быстрый поиск по тайтлам и записям. Открывается кнопкой в хедере, клавишей / или Ctrl+K.
 * Стрелки ↑↓ — выбор, Enter — открыть.
 */
import { useEffect, useMemo, useState, useDeferredValue } from "react";
import Dialog from "@mui/material/Dialog";
import Box from "@mui/material/Box";
import InputBase from "@mui/material/InputBase";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { simplify, TYPE_LABELS, formatDate } from "../lib/format.js";
import { catHref, streamHref, titleHref, navigate } from "../lib/router.js";
import { ColoredTitle, color } from "../kit";
import { RiSearchLine, RiMovie2Line, RiPlayCircleLine } from "../lib/icons.js";

export default function SearchDialog({ open, onClose, data, streamer, scope = "" }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("sm"));
   const [text, setText] = useState("");
   const [cursor, setCursor] = useState(0);
   const query = useDeferredValue(simplify(text));

   const results = useMemo(() => {
      if (!data || query.length < 2) return [];
      const words = query.split(" ");
      const hit = (item) => words.every((w) => item.search.includes(w));
      const titles = data.titles.filter(hit).slice(0, 8).map((t) => ({ kind: "title", item: t }));
      const streams = data.streams.filter(hit).slice(0, 10).map((s) => ({ kind: "stream", item: s }));
      return titles.concat(streams);
   }, [data, query]);

   useEffect(() => setCursor(0), [query]);
   useEffect(() => {
      if (!open) setText("");
   }, [open]);

   const choose = (result) => {
      onClose();
      if (!result) {
         navigate(catHref(scope, { kind: "catalog", q: text }));
         return;
      }
      if (result.kind === "title") navigate(titleHref(scope, result.item));
      else navigate(streamHref(scope, result.item.id));
   };

   const onKeyDown = (event) => {
      if (event.key === "ArrowDown") {
         event.preventDefault();
         setCursor((c) => Math.min(results.length - 1, c + 1));
      } else if (event.key === "ArrowUp") {
         event.preventDefault();
         setCursor((c) => Math.max(0, c - 1));
      } else if (event.key === "Enter") {
         event.preventDefault();
         choose(results[cursor]);
      }
   };

   return (
      <Dialog
         open={open}
         onClose={onClose}
         fullScreen={mobile}
         maxWidth="sm"
         fullWidth
         slotProps={{ paper: { sx: { bgcolor: color.elevated, borderRadius: mobile ? 0 : "18px", alignSelf: mobile ? "stretch" : "flex-start", mt: mobile ? 0 : "10vh" } } }}
      >
         <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, px: 2, py: 1.5, borderBottom: `1px solid ${alpha("#fff", 0.08)}` }}>
            <RiSearchLine size={22} />
            <InputBase
               autoFocus
               fullWidth
               placeholder="Фильм, аниме, гость, дата…"
               value={text}
               onChange={(e) => setText(e.target.value)}
               onKeyDown={onKeyDown}
               slotProps={{ input: { "aria-label": "Поиск", enterKeyHint: "search" } }}
               sx={{ fontSize: 18 }}
            />
            <Box component="button" onClick={onClose} sx={{ border: 0, bgcolor: alpha("#fff", 0.08), color: "text.secondary", borderRadius: "var(--r-md)", px: 1, py: 0.5, font: "inherit", fontSize: 12, cursor: "pointer" }}>
               Esc
            </Box>
         </Stack>
         <Box role="listbox" sx={{ maxHeight: mobile ? "none" : "60vh", overflowY: "auto", p: 1 }}>
            {query.length >= 2 && !results.length && (
               <Typography sx={{ color: "text.secondary", p: 2 }}>Ничего не нашлось. Попробуй по-другому или дату: «19.11».</Typography>
            )}
            {query.length < 2 && <Typography sx={{ color: "text.secondary", p: 2, fontSize: 14 }}>Начни печатать — ищу по тайтлам и названиям записей.</Typography>}
            {results.map((result, index) => (
               <Stack
                  key={result.kind + (result.item.key || result.item.id)}
                  role="option"
                  aria-selected={index === cursor}
                  direction="row"
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => choose(result)}
                  sx={{
                     alignItems: "center",
                     gap: 1.5,
                     p: 1,
                     borderRadius: "var(--r-lg)",
                     cursor: "pointer",
                     bgcolor: index === cursor ? alpha("#fff", 0.08) : "transparent",
                  }}
               >
                  <Box
                     sx={{
                        width: result.kind === "title" ? 40 : 80,
                        aspectRatio: result.kind === "title" ? "2 / 3" : "16 / 9",
                        borderRadius: "var(--r-sm)",
                        overflow: "hidden",
                        bgcolor: color.surface,
                        flex: "none",
                        display: "grid",
                        placeItems: "center",
                        color: "text.secondary",
                     }}
                  >
                     {thumb(result) ? (
                        <Box component="img" src={thumb(result)} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />
                     ) : result.kind === "title" ? (
                        <RiMovie2Line size={18} />
                     ) : (
                        <RiPlayCircleLine size={18} />
                     )}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                     <Typography sx={{ fontWeight: 600, fontSize: 15 }} className="clamp-2">
                        {result.kind === "title" ? result.item.title : <ColoredTitle text={result.item.shortTitle} />}
                     </Typography>
                     <Typography sx={{ color: "text.secondary", fontSize: 13 }}>
                        {result.kind === "title"
                           ? [TYPE_LABELS[result.item.type], result.item.year].filter(Boolean).join(" · ")
                           : formatDate(result.item.date) || "Запись стрима"}
                     </Typography>
                  </Box>
               </Stack>
            ))}
            {query.length >= 2 && results.length > 0 && (
               <Box component="button" onClick={() => choose(null)} sx={{ width: 1, mt: 0.5, p: 1.25, border: 0, borderRadius: "var(--r-lg)", bgcolor: "transparent", color: "primary.main", font: "inherit", fontWeight: 700, cursor: "pointer", textAlign: "left", "&:hover": { bgcolor: alpha("#fff", 0.05) } }}>
                  Все результаты в каталоге →
               </Box>
            )}
         </Box>
      </Dialog>
   );
}

function thumb(result) {
   if (result.kind === "stream") return result.item.image;
   const title = result.item;
   return title.poster || ((title.watch.find((w) => w.stream.image) || {}).stream || {}).image || "";
}
