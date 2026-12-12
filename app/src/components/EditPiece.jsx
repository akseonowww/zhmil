/*
 * «Править» из карточки: кусок записи (что смотрели, с какого по какое время) — как строка Google Таблицы.
 *   С / По (кнопка ⏱ берёт время из плеера), Серии, оценка Ж, КП / ссылка, Ещё источники (с метками «чистая»…),
 *   Предупреждения для заставки, Скрыть.
 * «Сохранить» — правка видна на сайте сразу (lib/edits.js); «Сохранить и отправить» — ещё и в таблицу.
 * pieces: [{ w, title }] — куски этой карточки (у фильма — все просмотры, у записи — всё, что на ней смотрели).
 */
import { useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import CircularProgress from "@mui/material/CircularProgress";
import { alpha } from "@mui/material/styles";
import Sheet from "../lib/sheet.js";
import { useEdits, useTable, findRow, valuesOf, saveEdit, dropEdit, editId, editFor, syncEdits, CARD_FIELDS, COLUMNS } from "../lib/edits.js";
import { reloadData } from "../lib/data.js";
import { WARNINGS } from "../data/warnings.js";
import { formatDate, formatTime, TYPE_LABELS } from "../lib/format.js";
import { APP } from "../lib/router.js";
import { color, StarRating } from "../kit";
import { RiCloseLine, RiTimerLine, RiUploadCloud2Line, RiArrowGoBackLine, RiDatabase2Line } from "../lib/icons.js";

const HINTS = {
   start: "1:23:45",
   end: "3:10:00",
   eps: "1: 3-5  (сезон: серии)",
   rating: "8",
   kp: "номер КП или ссылка",
   src: "чистая Маркин https://youtu.be/…\nhttps://vkvideo.ru/video-…",
   warn: "мат, курение, эротика",
};

export default function EditPiece({ open, onClose, pieces, index = 0, streamer, now }) {
   const [current, setCurrent] = useState(index);
   useEffect(() => setCurrent(index), [index, open]);
   const piece = pieces[current] || pieces[0];
   return (
      <Dialog
         open={open && Boolean(piece)}
         onClose={onClose}
         fullWidth
         maxWidth="sm"
         slotProps={{ paper: { sx: { bgcolor: color.elevated, backgroundImage: "none", border: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: "var(--r-md)" } } }}
      >
         {piece && <Form key={current + ":" + piece.w.stream.id} piece={piece} pieces={pieces} current={current} onPick={setCurrent} streamer={streamer} now={now} onClose={onClose} />}
      </Dialog>
   );
}

function Form({ piece, pieces, current, onPick, streamer, now, onClose }) {
   const { w, title } = piece;
   const { table } = useTable();
   const edits = useEdits();
   const target = useMemo(() => {
      const row = w.row || (table ? (findRow(table, { s: w.stream.id, key: title.key }) || {}).row : null) || null;
      return { row, s: w.stream.id, key: title.key, t0: (w.t0 ?? w.start) || 0 };
   }, [w, title, table]);
   const edit = editFor(edits.items, { row: target.row, s: w.stream.id, t: (w.t0 ?? w.start) || 0 }, title.key) || edits.items[editId(target)] || null;
   const tableRow = table && target.row ? table.rows.find((r) => r.row === target.row) : null;
   const { base, values: initial } = useMemo(() => valuesOf({ table, row: tableRow, piece: w, title, edit }), [table, tableRow, w, title, edit]);
   const [values, setValues] = useState(initial);
   const [status, setStatus] = useState(null); // { busy, ok, message }
   useEffect(() => setValues(initial), [initial]);

   const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));
   const changed = CARD_FIELDS.filter((k) => String(values[k] ?? "") !== String(base[k] ?? ""));
   const series = w.episodes.length > 0 || /series|anime|animated/.test(title.type);

   // Новая строка (куска в таблице нет): чтобы таблица её поняла — кто, запись, дата, название, тип
   const identity = {
      who: streamer ? streamer.name : "",
      rec: w.stream.id,
      date: w.stream.date ? w.stream.date.split("-").reverse().join(".") : "",
      name: title.title,
      type: Sheet.TYPE_NAMES ? Sheet.TYPE_NAMES[title.type] || "" : "",
   };

   const save = () => {
      const diff = Object.fromEntries(changed.map((k) => [k, values[k] ?? ""]));
      saveEdit({ ...target, ...(target.row ? {} : { identity }) }, diff, Object.fromEntries(changed.map((k) => [k, base[k] ?? ""])));
   };
   const saveAndSend = async () => {
      save();
      setStatus({ busy: true, message: "Отправляю в Google Таблицу…" });
      const result = await syncEdits();
      if (result.pulled) reloadData();
      setStatus({ ok: result.ok, message: result.message });
      if (result.ok) setTimeout(onClose, 1400);
   };

   const fromPlayer = now ? () => formatTime(Math.floor(now())) : null;
   const warnWords = String(values.warn || "").toLowerCase();
   const toggleWarn = (word) => {
      const list = String(values.warn || "")
         .split(/[,;]+/)
         .map((x) => x.trim())
         .filter(Boolean);
      const has = list.some((x) => x.toLowerCase().startsWith(word));
      set("warn", (has ? list.filter((x) => !x.toLowerCase().startsWith(word)) : [...list, word]).join(", "));
   };
   const hidden = /^(true|ист xина|1|да|x|х|\+|yes)$/i.test(String(values.hide || "").trim());

   return (
      <Box sx={{ p: { xs: 2, sm: 3 } }}>
         <Stack direction="row" sx={{ alignItems: "flex-start", gap: 2 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
               <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.55) }}>
                  Править · {target.row ? `строка ${target.row} в таблице` : "новая строка в таблице"}
               </Typography>
               <Typography sx={{ mt: 0.5, fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>{title.title}</Typography>
               <Typography sx={{ mt: 0.5, fontSize: 14, color: "text.secondary" }} className="clamp-1">
                  {[TYPE_LABELS[title.type], formatDate(w.stream.date), w.stream.shortTitle].filter(Boolean).join(" · ")}
               </Typography>
            </Box>
            <IconButton aria-label="Закрыть" onClick={onClose} sx={{ borderRadius: "var(--r-sm)", mt: -0.5 }}>
               <RiCloseLine size={24} />
            </IconButton>
         </Stack>

         {/* Куски карточки: какой правим */}
         {pieces.length > 1 && (
            <Stack direction="row" sx={{ gap: 0.75, mt: 2, overflowX: "auto", scrollbarWidth: "none", pb: 0.5 }}>
               {pieces.map((p, i) => (
                  <ButtonBase
                     key={i}
                     ref={i === current ? (el) => el && el.scrollIntoView({ block: "nearest", inline: "center" }) : undefined}
                     onClick={() => onPick(i)}
                     sx={{ flex: "none", height: 32, px: 1.25, borderRadius: "var(--r-xs)", fontSize: 13, fontWeight: 600, color: i === current ? "primary.contrastText" : "#fff", bgcolor: i === current ? "primary.main" : alpha("#fff", 0.08), "&:hover": { bgcolor: i === current ? "primary.main" : alpha("#fff", 0.14) } }}
                  >
                     {pieceLabel(p, new Set(pieces.map((x) => x.title.key)).size > 1)}
                  </ButtonBase>
               ))}
            </Stack>
         )}

         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5, mt: 2.5 }}>
            <Field label={COLUMNS.start} value={values.start} onChange={(v) => set("start", v)} hint={HINTS.start} changed={changed.includes("start")} action={fromPlayer && { label: "Время из плеера", onClick: () => set("start", fromPlayer()) }} />
            <Field label={COLUMNS.end} value={values.end} onChange={(v) => set("end", v)} hint={HINTS.end} changed={changed.includes("end")} action={fromPlayer && { label: "Время из плеера", onClick: () => set("end", fromPlayer()) }} />
            {series && <Field label={COLUMNS.eps} value={values.eps} onChange={(v) => set("eps", v)} hint={HINTS.eps} changed={changed.includes("eps")} />}
            {/* Оценка — на всю ширину окна: десять звёзд делят её поровну и не обрезаются */}
            <Box sx={{ gridColumn: "1 / -1" }}>
               <Label changed={changed.includes("rating")}>{`${COLUMNS.rating} — оценка ${streamer ? streamer.name : ""}`}</Label>
               {/* Только целые: звёзды 1–10 (нажал ту же — снять оценку) */}
               <StarRating value={values.rating} onChange={(v) => set("rating", v)} size={34} fill sx={{ mt: 0.5 }} />
            </Box>
            <Field label={COLUMNS.kp} value={values.kp} onChange={(v) => set("kp", v)} hint={HINTS.kp} changed={changed.includes("kp")} />
            <Box sx={{ gridColumn: "1 / -1" }}>
               <Field label={`${COLUMNS.src} — ник, ссылка; метка: чистая, полная, нарезка`} value={values.src} onChange={(v) => set("src", v)} hint={HINTS.src} multiline changed={changed.includes("src")} />
            </Box>
            <Box sx={{ gridColumn: "1 / -1" }}>
               <Label changed={changed.includes("warn")}>{COLUMNS.warn} — для заставки перед просмотром</Label>
               <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", mt: 0.75 }}>
                  {WARNINGS.map((x) => {
                     const on = x.words.some((word) => warnWords.includes(word));
                     return (
                        <ButtonBase key={x.id} aria-pressed={on} onClick={() => toggleWarn(x.id)} sx={{ height: 30, px: 1.25, borderRadius: "var(--r-xs)", fontSize: 13, fontWeight: 600, border: "1px solid", borderColor: on ? "primary.main" : alpha("#fff", 0.14), bgcolor: on ? (t) => alpha(t.palette.primary.main, 0.25) : "transparent" }}>
                           {x.id}
                        </ButtonBase>
                     );
                  })}
               </Stack>
               <Box sx={{ mt: 1 }}>
                  <Field value={values.warn} onChange={(v) => set("warn", v)} hint="иноагент: Иванов Иван Иванович" />
               </Box>
            </Box>
            <ButtonBase
               aria-pressed={hidden}
               onClick={() => set("hide", hidden ? "" : "да")}
               sx={{ gridColumn: "1 / -1", justifyContent: "flex-start", gap: 1, height: 40, px: 1.5, borderRadius: "var(--r-xs)", fontSize: 14, border: "1px solid", borderColor: hidden ? "#ff5a5a" : alpha("#fff", 0.12), color: hidden ? "#ff8080" : "text.secondary" }}
            >
               {hidden ? "Кусок скрыт — на сайте его не будет" : "Скрыть кусок (ошибка, дубль)"}
            </ButtonBase>
         </Box>

         {status && (
            <Stack direction="row" sx={{ mt: 2, gap: 1, alignItems: "center", color: status.busy ? "text.secondary" : status.ok ? "#6fdc6f" : "#ff8080", fontSize: 14 }}>
               {status.busy && <CircularProgress size={16} />}
               <span>{status.message}</span>
            </Stack>
         )}

         <Stack direction="row" sx={{ mt: 3, gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <Button href={APP + "/base"} onClick={onClose} startIcon={<RiDatabase2Line size={18} />} sx={{ color: "text.secondary", borderRadius: "var(--r-sm)" }}>
               Вся база
            </Button>
            {edit && (
               <Tooltip title="Вернуть как в таблице">
                  <Button
                     onClick={() => {
                        dropEdit(editId(edit));
                        onClose();
                     }}
                     startIcon={<RiArrowGoBackLine size={18} />}
                     sx={{ color: "text.secondary", borderRadius: "var(--r-sm)" }}
                  >
                     Отменить правку
                  </Button>
               </Tooltip>
            )}
            <Box sx={{ flex: 1 }} />
            <Button
               disabled={!changed.length}
               onClick={() => {
                  save();
                  onClose();
               }}
               sx={{ height: 44, px: 2, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.1), color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.18) } }}
            >
               Сохранить
            </Button>
            <Button variant="contained" disabled={!changed.length && !(edit && !edit.sentAt)} onClick={saveAndSend} startIcon={<RiUploadCloud2Line size={20} />} sx={{ height: 44, px: 2, borderRadius: "var(--r-sm)" }}>
               Сохранить и отправить
            </Button>
         </Stack>
      </Box>
   );
}

export function pieceLabel({ w, title }, withTitle = true) {
   const eps = w.episodes.length ? Sheet.formatEpisodes(w.season, w.episodes) : "";
   return [withTitle && title && pieceTitleShort(title), formatDate(w.stream.date, { short: true }), eps, w.start ? formatTime(w.start) : ""].filter(Boolean).join(" · ");
}
const pieceTitleShort = (title) => (title.title.length > 22 ? title.title.slice(0, 20) + "…" : title.title);

function Label({ children, changed }) {
   return (
      <Typography component="div" sx={{ fontSize: 12, fontWeight: 600, color: changed ? "#ffc24d" : alpha("#fff", 0.55), letterSpacing: "0.02em" }}>
         {children}
         {changed && " · изменено"}
      </Typography>
   );
}

export function Field({ label, value, onChange, hint, multiline = false, changed = false, action }) {
   return (
      <Box>
         {label && <Label changed={changed}>{label}</Label>}
         <Stack direction="row" sx={{ mt: label ? 0.5 : 0, gap: 0.5 }}>
            <InputBase
               value={value ?? ""}
               onChange={(e) => onChange(e.target.value)}
               placeholder={hint}
               multiline={multiline}
               minRows={multiline ? 3 : undefined}
               sx={{
                  flex: 1,
                  px: 1.25,
                  py: multiline ? 1 : 0,
                  minHeight: 40,
                  fontSize: 15,
                  borderRadius: "var(--r-xs)",
                  bgcolor: alpha("#fff", 0.05),
                  border: "1px solid",
                  borderColor: changed ? alpha("#ffc24d", 0.6) : alpha("#fff", 0.12),
                  fontVariantNumeric: "tabular-nums",
                  "&.Mui-focused": { borderColor: "primary.main" },
                  "& textarea": { lineHeight: 1.5 },
               }}
            />
            {action && (
               <Tooltip title={action.label}>
                  <IconButton aria-label={action.label} onClick={action.onClick} sx={{ width: 40, height: 40, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.06) }}>
                     <RiTimerLine size={18} />
                  </IconButton>
               </Tooltip>
            )}
         </Stack>
      </Box>
   );
}
