/*
 * Хронология — видео по порядку событий: /app/chrono/<id>
 *   cycle-…   цикл из названий записей («Волков у Дудя 1/4 … 4/4»)
 *   pl-…      плейлист «по порядку» (lite/data/playlists.js, order: "old")
 *   fr-…      франшиза по порядку (все куски её тайтлов)
 *   <slug>    хронология сайта (src/data/chronologies.js)
 *   my-…      своя, из браузера — её можно править: ?edit=1 или кнопка «Править»
 *
 * Вид: шапка с кадром, «▶ Смотреть подряд» (страница видео с очередью ?list=chrono:<id>), ниже — линия времени:
 * годы крупно, у каждого видео — дата события, кадр со временем куска, подпись и заметка.
 * Конструктор (только своя): добавить видео поиском, дата события, подпись, заметка, начало и конец куска,
 * порядок «по датам» или «как расставил» (стрелки ↑↓), «Код для сайта» — блок для src/data/chronologies.js.
 */
import { CoverFields } from "../components/CoverEdit.jsx";
import { useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import InputBase from "@mui/material/InputBase";
import IconButton from "@mui/material/IconButton";
import Dialog from "@mui/material/Dialog";
import Snackbar from "@mui/material/Snackbar";
import { alpha } from "@mui/material/styles";
import { DisplayTitle, Loader, EmptyState, MediaCounts, color, font } from "../kit";
import { pill } from "../components/SaveToList.jsx";
import { useCatalog, chronologySpan } from "../lib/catalog.js";
import { useStore, KEYS, updateChrono, removeChrono } from "../lib/store.js";
import { navigate, watchHref, catHref, chronoHref, setQuery } from "../lib/router.js";
import { formatDate, formatTime, toSeconds, simplify } from "../lib/format.js";
import { streamSummary } from "../kit/media.jsx";
import { useGSAP, reveal, revealOnScroll } from "../lib/gsap.js";
import { useHeroMode } from "../lib/ui.js";
import {
   RiPlayFill,
   RiRoadMapLine,
   RiEditLine,
   RiCheckLine,
   RiDeleteBin6Line,
   RiArrowUpLine,
   RiArrowDownLine,
   RiAddLine,
   RiCodeSSlashLine,
   RiCloseLine,
   RiSearchLine,
   RiShareLine,
} from "../lib/icons.js";

const KIND = { cycle: "Цикл из записей", playlist: "Плейлист по порядку", site: "Хронология", mine: "Моя хронология", franchise: "Франшиза по порядку" };

export default function Chronology({ streamer, data, route, playlists = [] }) {
   const root = useRef(null);
   const cat = useCatalog(data, { playlists });
   const positions = useStore(KEYS.watch);
   const id = decodeURIComponent(route.param || "");
   const chrono = cat ? cat.allChronologies.find((c) => c.id === id) : null;
   const editing = Boolean(chrono && chrono.kind === "mine" && route.query.get("edit"));
   const [code, setCode] = useState("");
   const [toast, setToast] = useState("");
   const scope = streamer.id;
   useHeroMode(true); // шапка прозрачная над кадром

   useGSAP(() => chrono && reveal("[data-reveal]", { y: 16, stagger: 0.05 }), { scope: root, dependencies: [Boolean(chrono)] });
   useGSAP(() => chrono && !editing && revealOnScroll("[data-item]"), { scope: root, dependencies: [Boolean(chrono), editing] });

   if (!data || !cat) return <Loader />;
   if (!chrono) {
      return (
         <EmptyState title="Такой хронологии нет" sx={{ pt: 12 }}>
            <ButtonBase href={catHref(streamer.id, { kind: "catalog" })} sx={{ ...pill, mt: 2 }}>
               ← Каталог
            </ButtonBase>
         </EmptyState>
      );
   }

   const list = "chrono:" + chrono.id;
   const first = chrono.items[0];
   const image = (chrono.items.find((i) => i.stream.image) || {}).stream;
   // Своя хронология: обложка и фоновая шапка (ставятся в «Править»)
   const banner = chrono.raw && chrono.raw.banner;
   const cover = chrono.raw && chrono.raw.cover;
   const span = chronologySpan(chrono);
   const mine = chrono.kind === "mine";
   const raw = mine ? chrono.raw : null;

   const playAll = () => first && navigate(watchHref(scope, first.stream.id, { time: first.start || null, list }));
   const exportCode = () => setCode(toCode(chrono));
   const share = async () => {
      try {
         await navigator.clipboard.writeText(location.origin + chronoHref(chrono.id));
         setToast("Ссылка скопирована");
      } catch {
         setToast("Не получилось скопировать");
      }
   };

   // Годы — крупные отметки на линии
   let lastYear = "";

   return (
      <Box ref={root} sx={{ pb: 8 }}>
         {/* ---------- шапка: кадр, название, кнопки ---------- */}
         <Box sx={{ position: "relative", mt: "calc(-1 * var(--header-h))", pt: "calc(var(--header-h) + 32px)", pb: { xs: 3, md: 5 }, overflow: "hidden" }}>
            {banner ? (
               <Box aria-hidden component="img" src={banner} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: 0.8 }} />
            ) : image && image.image && (
               <Box aria-hidden component="img" src={image.image} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", filter: "blur(28px) saturate(1.3)", opacity: 0.45, transform: "scale(1.15)" }} />
            )}
            <Box aria-hidden sx={{ position: "absolute", inset: 0, background: (t) => `linear-gradient(180deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.6) 50%, #000 100%), radial-gradient(60% 80% at 15% 30%, ${alpha(t.palette.primary.main, 0.35)}, transparent 70%)` }} />
            <Stack direction="row" sx={{ position: "relative", px: "var(--page-pad)", gap: 3, alignItems: "flex-end" }}>
            {cover && <Box component="img" src={cover} alt="" referrerPolicy="no-referrer" sx={{ display: { xs: "none", sm: "block" }, width: { sm: 150, md: 200 }, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "var(--r-sm)", boxShadow: "0 12px 32px rgba(0,0,0,.55)", flex: "none" }} />}
            <Stack sx={{ position: "relative", gap: 1.5, maxWidth: 900, minWidth: 0, flex: 1 }}>
               <Stack data-reveal direction="row" sx={{ alignItems: "center", gap: 0.75, color: "primary.light", fontWeight: 700, fontSize: 14 }}>
                  <RiRoadMapLine size={18} /> {KIND[chrono.kind] || "Хронология"}
               </Stack>
               {editing ? (
                  <InputBase
                     data-reveal
                     defaultValue={raw.name}
                     onBlur={(e) => updateChrono(chrono.ownId, (c) => ({ ...c, name: e.target.value.trim() || "Моя хронология" }))}
                     inputProps={{ "aria-label": "Название хронологии" }}
                     sx={{ fontFamily: font.display, fontSize: { xs: 40, md: 64 }, textTransform: "uppercase", lineHeight: 1, color: "#fff", borderBottom: `2px dashed ${alpha("#fff", 0.3)}` }}
                  />
               ) : (
                  <DisplayTitle data-reveal size={{ xs: 44, md: 72 }} sx={{ overflowWrap: "anywhere" }}>
                     {chrono.name}
                  </DisplayTitle>
               )}
               <Stack data-reveal direction="row" sx={{ gap: 1.5, alignItems: "center", flexWrap: "wrap", color: alpha("#fff", 0.75) }}>
                  <MediaCounts videos={chrono.items.length} sources={null} />
                  {span && <span>{span}</span>}
                  {chrono.note && chrono.kind !== "mine" && <span>· {chrono.note}</span>}
               </Stack>
               {editing ? (
                  <InputBase
                     multiline
                     defaultValue={raw.note || ""}
                     placeholder="О чём хронология (необязательно)"
                     onBlur={(e) => updateChrono(chrono.ownId, (c) => ({ ...c, note: e.target.value }))}
                     sx={{ color: alpha("#fff", 0.85), fontSize: 16, maxWidth: 640, px: 1.5, py: 1, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.08) }}
                  />
               ) : (
                  mine && chrono.note && <Typography sx={{ color: alpha("#fff", 0.85), maxWidth: 640 }}>{chrono.note}</Typography>
               )}
               <Stack data-reveal direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap" }}>
                  <ButtonBase
                     onClick={playAll}
                     disabled={!first}
                     sx={{ height: 52, px: 3.5, gap: 1, borderRadius: "var(--r-btn)", font: "inherit", fontSize: 17, fontWeight: 700, color: "primary.contrastText", bgcolor: "primary.main", boxShadow: (t) => `0 8px 24px ${alpha(t.palette.primary.main, 0.45)}`, "&.Mui-disabled": { opacity: 0.5 } }}
                  >
                     <RiPlayFill size={22} /> Смотреть подряд
                  </ButtonBase>
                  {mine && (
                     <ButtonBase onClick={() => setQuery({ edit: editing ? "" : "1" }, { replace: true })} sx={{ ...pill, height: 52, borderRadius: "var(--r-sm)", px: 2.5, bgcolor: editing ? (t) => alpha(t.palette.primary.main, 0.35) : pill.bgcolor }}>
                        {editing ? <RiCheckLine size={20} /> : <RiEditLine size={20} />} {editing ? "Готово" : "Править"}
                     </ButtonBase>
                  )}
                  {mine && chrono.items.length > 0 && (
                     <ButtonBase onClick={exportCode} sx={{ ...pill, height: 52, borderRadius: "var(--r-sm)", px: 2.5 }}>
                        <RiCodeSSlashLine size={20} /> Код для сайта
                     </ButtonBase>
                  )}
                  {!mine && (
                     <ButtonBase onClick={share} sx={{ ...pill, height: 52, borderRadius: "var(--r-sm)", px: 2.5 }}>
                        <RiShareLine size={20} /> Поделиться
                     </ButtonBase>
                  )}
               </Stack>
            </Stack>
            </Stack>
         </Box>

         {/* ---------- конструктор: порядок и добавление ---------- */}
         {editing && (
            <Box sx={{ px: "var(--page-pad)", maxWidth: 980, mb: 3 }}>
               <Box sx={{ maxWidth: 520, mb: 3 }}>
                  <CoverFields cover={raw.cover} banner={raw.banner} onChange={(change) => updateChrono(chrono.ownId, (c) => ({ ...c, ...change }))} />
               </Box>
               <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center", mb: 2 }}>
                  <Typography sx={{ color: color.muted, fontSize: 14, mr: 1 }}>Порядок:</Typography>
                  {[
                     ["date", "по датам событий"],
                     ["manual", "как расставил"],
                  ].map(([value, label]) => (
                     <ButtonBase key={value} onClick={() => updateChrono(chrono.ownId, (c) => ({ ...c, order: value }))} sx={{ ...pill, height: 34, bgcolor: (raw.order || "date") === value ? "#fff" : pill.bgcolor, color: (raw.order || "date") === value ? "#000" : "#fff" }}>
                        {label}
                     </ButtonBase>
                  ))}
                  <Box sx={{ flex: 1 }} />
                  <ButtonBase
                     onClick={() => {
                        if (!window.confirm(`Удалить хронологию «${chrono.name}»?`)) return;
                        removeChrono(chrono.ownId);
                        navigate(catHref(streamer.id, { kind: "catalog", extra: { mode: "mine" } }));
                     }}
                     sx={{ ...pill, height: 34, color: "#ff8a8a" }}
                  >
                     <RiDeleteBin6Line size={16} /> Удалить хронологию
                  </ButtonBase>
               </Stack>
               <AddVideo data={data} onAdd={(stream) => updateChrono(chrono.ownId, (c) => ({ ...c, items: [...c.items, { s: stream.id, t: 0, date: stream.date || "" }] }))} />
            </Box>
         )}

         {/* ---------- линия времени ---------- */}
         {!chrono.items.length ? (
            <EmptyState title="Пока пусто">
               {mine ? "Добавь видео поиском выше — или на странице любого видео: «Сохранить» → хронология (с текущего момента)." : "Видео не нашлись."}
            </EmptyState>
         ) : (
            <Box component="ol" sx={{ position: "relative", listStyle: "none", m: 0, px: "var(--page-pad)", maxWidth: 980 }}>
               {/* Сама линия */}
               <Box aria-hidden sx={{ position: "absolute", top: 8, bottom: 8, left: { xs: "calc(var(--page-pad) + 11px)", md: "calc(var(--page-pad) + 15px)" }, width: 2, background: (t) => `linear-gradient(180deg, ${t.palette.primary.main}, ${alpha("#fff", 0.15)})` }} />
               {chrono.items.map((item, i) => {
                  const year = (item.date || "").slice(0, 4);
                  const showYear = year && year !== lastYear;
                  if (year) lastYear = year;
                  return (
                     <Box component="li" key={[item.index, item.stream.id, item.date, item.start, item.end].join(":")} data-item sx={{ position: "relative", pl: { xs: 5, md: 7 }, pb: { xs: 3, md: 4 } }}>
                        {showYear && (
                           <Typography aria-hidden sx={{ fontFamily: font.display, fontSize: { xs: 36, md: 52 }, lineHeight: 1, mb: 1.5, color: alpha("#fff", 0.9) }}>
                              {year}
                           </Typography>
                        )}
                        {/* Точка на линии */}
                        <Box sx={{ position: "absolute", left: { xs: 4, md: 6 }, top: showYear ? { xs: 54, md: 72 } : 18, width: { xs: 16, md: 20 }, height: { xs: 16, md: 20 }, borderRadius: "50%", bgcolor: i === 0 ? "primary.main" : "#fff", boxShadow: "0 0 0 4px #000" }} />
                        <ChronoItem
                           item={item}
                           n={i + 1}
                           href={watchHref(scope, item.stream.id, { time: item.start || null, list })}
                           position={positions[item.stream.id]}
                           editing={editing}
                           canMove={editing && raw.order === "manual"}
                           onChange={(patch) => updateChrono(chrono.ownId, (c) => ({ ...c, items: c.items.map((x, j) => (j === item.index ? { ...x, ...patch } : x)) }))}
                           onRemove={() => updateChrono(chrono.ownId, (c) => ({ ...c, items: c.items.filter((_, j) => j !== item.index) }))}
                           onMove={(d) =>
                              updateChrono(chrono.ownId, (c) => {
                                 const items = c.items.slice();
                                 const j = item.index + d;
                                 if (j < 0 || j >= items.length) return c;
                                 [items[item.index], items[j]] = [items[j], items[item.index]];
                                 return { ...c, items };
                              })
                           }
                        />
                     </Box>
                  );
               })}
            </Box>
         )}

         {/* Код для src/data/chronologies.js */}
         <Dialog open={Boolean(code)} onClose={() => setCode("")} maxWidth="md" fullWidth slotProps={{ paper: { sx: { bgcolor: color.elevated, borderRadius: "var(--r-md)", p: { xs: 2, md: 3 } } } }}>
            <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }}>
               <Typography sx={{ fontWeight: 700, fontSize: 20, flex: 1 }}>Код для сайта</Typography>
               <IconButton aria-label="Закрыть" onClick={() => setCode("")}>
                  <RiCloseLine />
               </IconButton>
            </Stack>
            <Typography sx={{ color: color.muted, fontSize: 14, mb: 1.5 }}>
               Вставь этот блок в <code>app/src/data/chronologies.js</code> внутрь <code>export default [ … ]</code> и запушь — хронология появится у всех во «Всё» → «Хронологии».
            </Typography>
            <Box component="pre" sx={{ m: 0, p: 2, borderRadius: "var(--r-sm)", bgcolor: "#000", overflow: "auto", maxHeight: "50vh", fontSize: 13, lineHeight: 1.5, fontFamily: "ui-monospace, Consolas, monospace" }}>
               {code}
            </Box>
            <ButtonBase
               onClick={async () => {
                  try {
                     await navigator.clipboard.writeText(code);
                     setToast("Скопировано");
                  } catch {
                     setToast("Выдели текст и скопируй вручную");
                  }
               }}
               sx={{ ...pill, mt: 2, alignSelf: "flex-start", bgcolor: "primary.main", color: "primary.contrastText" }}
            >
               <RiCodeSSlashLine size={18} /> Скопировать
            </ButtonBase>
         </Dialog>
         <Snackbar open={Boolean(toast)} autoHideDuration={2200} onClose={() => setToast("")} message={toast} sx={{ mb: "var(--bottom-nav-h)" }} />
      </Box>
   );
}

// Видео на линии: дата события, кадр со временем куска, подпись, заметка; в конструкторе — поля
function ChronoItem({ item, n, href, position, editing, canMove, onChange, onRemove, onMove }) {
   const s = item.stream;
   const summary = streamSummary(s);
   const progress = position && s.duration ? Math.min(100, Math.round((position / s.duration) * 100)) : 0;
   const range = item.start || item.end ? `${formatTime(item.start || 0)}${item.end ? "–" + formatTime(item.end) : ""}` : "";
   return (
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: { xs: 1.25, sm: 2 }, p: { xs: 1.25, md: 1.5 }, borderRadius: "var(--r-md)", bgcolor: alpha("#fff", 0.05), border: `1px solid ${color.border}`, transition: "background-color .2s", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}>
         <Box component="a" href={href} data-page aria-label={item.label || s.shortTitle} sx={{ position: "relative", width: { xs: 1, sm: 240, md: 280 }, flex: "none", aspectRatio: "16 / 9", borderRadius: "var(--r-sm)", overflow: "hidden", bgcolor: color.cover, display: "block", color: "#fff" }}>
            {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
            <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.15), opacity: 0.9, transition: "opacity .2s" }}>
               <Box sx={{ width: 52, height: 52, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.55), backdropFilter: "blur(6px)" }}>
                  <RiPlayFill size={28} />
               </Box>
            </Box>
            <Box sx={{ position: "absolute", left: 8, top: 8, px: 1, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.7), fontSize: 12, fontWeight: 700 }}>#{n}</Box>
            {range && <Box sx={{ position: "absolute", right: 8, bottom: progress ? 10 : 8, px: 0.75, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.8), fontSize: 12, fontWeight: 600, fontFamily: font.mono }}>{range}</Box>}
            {progress > 0 && (
               <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, bgcolor: alpha("#fff", 0.25) }}>
                  <Box sx={{ width: `${progress}%`, height: 1, bgcolor: "primary.main" }} />
               </Box>
            )}
         </Box>

         <Box sx={{ minWidth: 0, flex: 1 }}>
            {editing ? (
               <Stack sx={{ gap: 1 }}>
                  <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                     <EditField type="date" label="Дата события" value={item.ownDate ? item.date : ""} onChange={(v) => onChange({ date: v })} width={160} />
                     <EditField label="С" placeholder="0:00" value={item.start ? formatTime(item.start) : ""} onChange={(v) => onChange({ t: toSeconds(v) || 0 })} width={96} />
                     <EditField label="По" placeholder="конец" value={item.end ? formatTime(item.end) : ""} onChange={(v) => onChange({ e: toSeconds(v) || 0 })} width={96} />
                  </Stack>
                  <EditField label="Подпись" placeholder="Что тут происходит" value={item.label} onChange={(v) => onChange({ label: v })} />
                  <EditField label="Заметка" placeholder="Необязательно" value={item.note} onChange={(v) => onChange({ note: v })} />
                  <Typography sx={{ color: color.muted, fontSize: 12 }} className="clamp-2">
                     {formatDate(s.date) || "без даты"} · {s.shortTitle}
                  </Typography>
                  <Stack direction="row" sx={{ gap: 0.5 }}>
                     {canMove && (
                        <>
                           <IconButton size="small" aria-label="Выше" onClick={() => onMove(-1)}>
                              <RiArrowUpLine size={18} />
                           </IconButton>
                           <IconButton size="small" aria-label="Ниже" onClick={() => onMove(1)}>
                              <RiArrowDownLine size={18} />
                           </IconButton>
                        </>
                     )}
                     <ButtonBase onClick={onRemove} sx={{ ...pill, height: 32, color: "#ff8a8a", bgcolor: "transparent" }}>
                        <RiDeleteBin6Line size={16} /> Убрать
                     </ButtonBase>
                  </Stack>
               </Stack>
            ) : (
               <>
                  <Typography sx={{ color: "primary.light", fontSize: 13, fontWeight: 700 }}>{item.date ? formatDate(item.date) : "Дата не указана"}</Typography>
                  <Typography component="a" href={href} data-page sx={{ display: "block", mt: 0.25, fontSize: { xs: 17, md: 19 }, fontWeight: 700, lineHeight: 1.25, color: "#fff", textDecoration: "none", "&:hover": { textDecoration: "underline" } }} className="clamp-2">
                     {item.label || summary.text || s.shortTitle}
                  </Typography>
                  {item.note && <Typography sx={{ mt: 0.75, color: alpha("#fff", 0.8), fontSize: 15, lineHeight: 1.5 }}>{item.note}</Typography>}
                  <Typography sx={{ mt: 0.75, color: color.muted, fontSize: 13 }} className="clamp-2">
                     {item.label ? s.shortTitle : formatDate(s.date) !== formatDate(item.date) ? `запись от ${formatDate(s.date)}` : ""}
                  </Typography>
               </>
            )}
         </Box>
      </Stack>
   );
}

function EditField({ label, value, onChange, placeholder, type = "text", width }) {
   return (
      <Box component="label" sx={{ display: "flex", flexDirection: "column", gap: 0.25, width: width || 1, maxWidth: "100%" }}>
         <Box component="span" sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: color.muted }}>
            {label}
         </Box>
         <InputBase
            type={type}
            defaultValue={value || ""}
            placeholder={placeholder}
            onBlur={(e) => e.target.value !== (value || "") && onChange(e.target.value)}
            sx={{ height: 38, px: 1.25, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.08), color: "#fff", fontSize: 14, colorScheme: "dark" }}
         />
      </Box>
   );
}

// Поиск видео для конструктора: по названию и дате, «+» — в конец хронологии
function AddVideo({ data, onAdd }) {
   const [text, setText] = useState("");
   const found = useMemo(() => {
      const words = simplify(text).split(" ").filter(Boolean);
      if (!words.length) return [];
      return data.streams.filter((s) => words.every((w) => s.search.includes(w))).slice(0, 8);
   }, [data, text]);
   return (
      <Box sx={{ p: 1.5, borderRadius: "var(--r-md)", border: `1.5px dashed ${alpha("#fff", 0.2)}` }}>
         <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 1, height: 44, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.08) }}>
            <RiSearchLine size={18} style={{ opacity: 0.6 }} />
            <InputBase value={text} onChange={(e) => setText(e.target.value)} placeholder="Добавить видео: название, гость, дата…" sx={{ flex: 1, fontSize: 15, color: "#fff" }} inputProps={{ "aria-label": "Найти видео" }} />
         </Stack>
         {found.length > 0 && (
            <Stack sx={{ mt: 1, gap: 0.5 }}>
               {found.map((s) => (
                  <Stack key={s.id} direction="row" sx={{ alignItems: "center", gap: 1.25, p: 0.75, borderRadius: "var(--r-sm)", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}>
                     <Box sx={{ width: 96, flex: "none", aspectRatio: "16 / 9", borderRadius: "var(--r-md)", overflow: "hidden", bgcolor: color.cover }}>
                        {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                     </Box>
                     <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 600 }}>
                           {s.shortTitle}
                        </Typography>
                        <Typography sx={{ color: color.muted, fontSize: 12 }}>{formatDate(s.date) || "без даты"}</Typography>
                     </Box>
                     <ButtonBase
                        onClick={() => {
                           onAdd(s);
                           setText("");
                        }}
                        sx={{ ...pill, height: 36, bgcolor: "primary.main", color: "primary.contrastText" }}
                     >
                        <RiAddLine size={18} /> Добавить
                     </ButtonBase>
                  </Stack>
               ))}
            </Stack>
         )}
      </Box>
   );
}

// Хронология → блок для src/data/chronologies.js
function toCode(chrono) {
   const q = (v) => JSON.stringify(v);
   const items = chrono.items
      .map((i) => {
         const parts = [`video: ${q(i.stream.id)}`];
         if (i.date) parts.push(`date: ${q(i.date)}`);
         if (i.label) parts.push(`label: ${q(i.label)}`);
         if (i.start) parts.push(`t: ${q(formatTime(i.start))}`);
         if (i.end) parts.push(`e: ${q(formatTime(i.end))}`);
         if (i.note) parts.push(`note: ${q(i.note)}`);
         return `         { ${parts.join(", ")} },`;
      })
      .join("\n");
   return `   {\n      name: ${q(chrono.name)},\n${chrono.note ? `      note: ${q(chrono.note)},\n` : ""}      order: ${q((chrono.raw && chrono.raw.order) || "date")},\n      items: [\n${items}\n      ],\n   },`;
}

