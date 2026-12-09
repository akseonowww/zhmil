/*
 * Поиск каталога как в Apple TV: печатаешь — страница не фильтруется, а под полем появляются подсказки:
 * тайтлы (постеры), плейлисты (квадраты), жанры и записи. Нажал — откроется блок тайтла или записи.
 * Enter — все результаты по слову (адрес ?q=…), Esc или клик мимо — закрыть подсказки.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { SearchField } from "../kit/base.jsx";
import { color, font, radius, typeLabel } from "../kit/tokens.js";
import { simplify, formatDate } from "../lib/format.js";
import { catHref, titleHref, streamHref, playlistHref } from "../lib/router.js";

export default function CatalogSearch({ data, scope, playlists = [], value = "", onSubmit, onCancel, autoFocus = false, placeholder, sx }) {
   const box = useRef(null);
   const [text, setText] = useState(value);
   const [open, setOpen] = useState(false);
   const deferred = useDeferredValue(text);

   useEffect(() => setText(value), [value]);

   // Клик мимо — закрыть
   useEffect(() => {
      if (!open) return;
      const onDown = (event) => box.current && !box.current.contains(event.target) && setOpen(false);
      document.addEventListener("pointerdown", onDown);
      return () => document.removeEventListener("pointerdown", onDown);
   }, [open]);

   const found = useMemo(() => suggest(data, playlists, deferred), [data, playlists, deferred]);

   const submit = () => {
      setOpen(false);
      onSubmit(text.trim());
   };

   return (
      <Box ref={box} sx={{ position: "relative", ...sx }}>
         <SearchField
            value={text}
            placeholder={placeholder}
            onChange={(next) => {
               setText(next);
               setOpen(true);
               if (!next && value) onSubmit(""); // стёр слово — показываем весь каталог
            }}
            onFocus={() => setOpen(true)}
            autoFocus={autoFocus}
            onKeyDown={(event) => {
               if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
               } else if (event.key === "Escape") {
                  setOpen(false);
                  event.target.blur();
                  if (onCancel) onCancel();
               }
            }}
            inputProps={{ "aria-expanded": open && Boolean(found), "aria-controls": "catalog-suggest", autoComplete: "off" }}
         />
         {open && found && <Suggestions id="catalog-suggest" found={found} text={text.trim()} scope={scope} onPick={() => setOpen(false)} onAll={submit} />}
      </Box>
   );
}

// Что подсказать по словам: тайтлы, плейлисты, жанры, записи. Совпадение с начала названия — выше
function suggest(data, playlists, text) {
   const words = simplify(text).split(" ").filter(Boolean);
   if (!data || !words.length) return null;
   const has = (haystack) => words.every((w) => haystack.includes(w));
   const first = simplify(text);
   const rank = (name) => (simplify(name).startsWith(first) ? 0 : 1);

   // У тайтла ищем по названию, типу («аниме», «игра») и жанрам
   const titles = data.titles
      .filter((t) => has(t.search + " " + simplify((typeLabel[t.type] || "") + " " + (t.genres || []).join(" "))))
      .sort((a, b) => rank(a.title) - rank(b.title) || String(b.lastDate || "").localeCompare(String(a.lastDate || "")));
   const lists = playlists.filter((p) => has(simplify(p.name)));
   const tags = data.tags.filter((t) => t.group !== "people" && has(simplify(t.name)));
   const streams = data.streams.filter((s) => has(s.search));
   return { titles, lists, tags, streams, empty: !titles.length && !lists.length && !tags.length && !streams.length };
}

function Suggestions({ id, found, text, scope, onPick, onAll }) {
   const total = found.titles.length + found.streams.length;
   return (
      <Box
         id={id}
         role="listbox"
         sx={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            zIndex: 30,
            width: { xs: "calc(100vw - 2 * var(--page-pad))", md: "min(780px, 70vw)" },
            maxHeight: "min(72vh, 720px)",
            overflowY: "auto",
            p: { xs: 1.5, md: 2.5 },
            borderRadius: `${radius.md}px`,
            bgcolor: alpha("#161618", 0.97),
            backdropFilter: "blur(18px)",
            border: `1px solid ${color.border}`,
            boxShadow: "0 24px 60px rgba(0,0,0,.6)",
            animation: "suggest-in .22s ease both",
            "@keyframes suggest-in": { from: { opacity: 0, transform: "translateY(-6px)" } },
         }}
      >
         {found.empty && <Typography sx={{ color: color.muted, py: 2, textAlign: "center" }}>По «{text}» ничего нет</Typography>}

         {found.titles.length > 0 && (
            <Section label="Лучшие совпадения">
               <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, 1fr)", sm: "repeat(6, 1fr)" }, gap: 1.5 }}>
                  {found.titles.slice(0, 6).map((t) => (
                     <Box key={t.key} component="a" href={titleHref(scope, t)} onClick={onPick} sx={{ color: "inherit", textDecoration: "none", "&:hover .cover": { transform: "scale(1.04)" } }}>
                        <Box
                           className="cover"
                           sx={{
                              aspectRatio: "2 / 3",
                              borderRadius: `${radius.md}px`,
                              overflow: "hidden",
                              bgcolor: color.cover,
                              display: "grid",
                              placeItems: "center",
                              transition: "transform .25s",
                              fontFamily: font.display,
                              fontSize: 15,
                              textTransform: "uppercase",
                              textAlign: "center",
                              color: alpha("#fff", 0.5),
                              p: t.poster ? 0 : 1,
                           }}
                        >
                           {t.poster ? <Box component="img" src={t.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} /> : t.title}
                        </Box>
                        <Typography className="clamp-2" sx={{ mt: 0.75, fontSize: 13, fontWeight: 600, lineHeight: 1.25 }}>
                           {t.title}
                        </Typography>
                        {t.year && <Typography sx={{ fontSize: 12, color: color.muted }}>{t.year}</Typography>}
                     </Box>
                  ))}
               </Box>
            </Section>
         )}

         {(found.lists.length > 0 || found.tags.length > 0) && (
            <Section label="Плейлисты и жанры">
               <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                  {found.lists.slice(0, 8).map((p) => (
                     <Chip key={"p:" + p.slug} href={playlistHref(scope, p.slug)} onClick={onPick} cover={p.cover} letter={p.name.charAt(0)}>
                        {p.name}
                     </Chip>
                  ))}
                  {found.tags.slice(0, 6).map((t) => (
                     <Chip key={"t:" + t.name} href={catHref(scope, { kind: "catalog", tag: t.name.toLowerCase() })} onClick={onPick}>
                        {t.name}
                     </Chip>
                  ))}
               </Stack>
            </Section>
         )}

         {found.streams.length > 0 && (
            <Section label="Записи стримов">
               <Stack sx={{ gap: 0.5 }}>
                  {found.streams.slice(0, 5).map((s) => (
                     <Stack
                        key={s.id}
                        direction="row"
                        component="a"
                        href={streamHref(scope, s.id)}
                        onClick={onPick}
                        sx={{ gap: 1.5, alignItems: "center", p: 0.75, borderRadius: `${radius.md}px`, color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.07) } }}
                     >
                        <Box sx={{ width: 112, flex: "none", aspectRatio: "16 / 9", borderRadius: `${radius.sm}px`, overflow: "hidden", bgcolor: color.cover }}>
                           {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                           <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3 }}>
                              {s.shortTitle || s.title}
                           </Typography>
                           {s.date && <Typography sx={{ fontSize: 12, color: color.muted }}>{formatDate(s.date)}</Typography>}
                        </Box>
                     </Stack>
                  ))}
               </Stack>
            </Section>
         )}

         {!found.empty && (
            <Box
               component="button"
               type="button"
               onClick={onAll}
               sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: 1, mt: 1, px: 1.5, height: 44, border: 0, borderRadius: `${radius.md}px`, bgcolor: alpha("#fff", 0.06), color: color.text, font: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer", "&:hover": { bgcolor: alpha("#fff", 0.12) } }}
            >
               <span>
                  Все результаты по «{text}» · {total}
               </span>
               <Box component="span" sx={{ color: color.muted, fontWeight: 500 }}>
                  Enter ↵
               </Box>
            </Box>
         )}
      </Box>
   );
}

function Section({ label, children }) {
   return (
      <Box sx={{ mb: 2 }}>
         <Typography sx={{ mb: 1, fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted }}>{label}</Typography>
         {children}
      </Box>
   );
}

// Плейлист — с квадратной обложкой, жанр — просто плашка
function Chip({ href, onClick, cover, letter, children }) {
   return (
      <Stack
         direction="row"
         component="a"
         href={href}
         onClick={onClick}
         sx={{ alignItems: "center", gap: 1, pl: letter !== undefined ? 0.5 : 1.5, pr: 1.5, height: 40, borderRadius: `${radius.md}px`, bgcolor: alpha("#fff", 0.07), color: "inherit", textDecoration: "none", fontSize: 14, fontWeight: 600, "&:hover": { bgcolor: alpha("#fff", 0.14) } }}
      >
         {letter !== undefined && (
            <Box sx={{ position: "relative", width: 32, height: 32, borderRadius: `${radius.sm}px`, overflow: "hidden", bgcolor: color.surface, display: "grid", placeItems: "center", fontFamily: font.display, color: alpha("#fff", 0.6) }}>
               {letter}
               {cover && <Box component="img" src={cover} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} />}
            </Box>
         )}
         {children}
      </Stack>
   );
}
