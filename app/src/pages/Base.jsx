/*
 * База — каталог как в Google Таблице, прямо на сайте: /app/base.
 *
 *   Строки и колонки — копия таблицы (lite/data/sheet-table.json, её кладёт npm run sheet / npm start).
 *   Нажал на ячейку — правишь (Enter — готово, Esc — отмена, Tab — следующая). Изменённые ячейки — жёлтые.
 *   Правки сразу видны на сайте (время куска, серии, источники, оценка) — lib/edits.js.
 *   «Синхронизировать» — правки уходят в Google Таблицу; на своём компьютере (npm start) сайт сразу забирает
 *   таблицу обратно и пересобирает данные. «Забрать из таблицы» — то же без отправки (правил в самой таблице).
 *   «Подключить таблицу» — адрес и пароль Apps Script (lite/tools/sheet-sync.gs), если сайт не на своём компьютере.
 */
import { useEffect, useMemo, useRef, useState } from "react";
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
import { SearchField, Loader, EmptyState, font } from "../kit";
import { Field } from "../components/EditPiece.jsx";
import {
   useEdits,
   loadTable,
   pruneSent,
   saveEdit,
   dropEdit,
   dropSent,
   pendingCount,
   syncEdits,
   keyOfColumn,
   useSyncSettings,
   saveSyncSettings,
} from "../lib/edits.js";
import { reloadData } from "../lib/data.js";
import { simplify } from "../lib/format.js";
import { RiRefreshLine, RiUploadCloud2Line, RiSettings3Line, RiArrowGoBackLine, RiCloseLine, RiCheckLine, RiErrorWarningLine } from "../lib/icons.js";

const PAGE = 150;
const WIDE = { name: 300, src: 280, rec: 170, kp: 170, info: 200, warn: 200 };

export default function Base() {
   const [table, setTable] = useState(undefined);
   const edits = useEdits();
   const [q, setQ] = useState("");
   const [filter, setFilter] = useState("all"); // all | edited
   const [who, setWho] = useState("");
   const [limit, setLimit] = useState(PAGE);
   const [editing, setEditing] = useState(null); // { row, col }
   const [status, setStatus] = useState(null); // { busy, ok, message }
   const [connect, setConnect] = useState(false);
   const more = useRef(null);

   const reload = (force) =>
      loadTable(force).then((t) => {
         setTable(t);
         pruneSent(t);
      });
   useEffect(() => {
      reload(false);
   }, []);

   // Правки по номеру строки
   const byRow = useMemo(() => {
      const map = new Map();
      for (const e of Object.values(edits.items)) if (e.row) map.set(e.row, e);
      return map;
   }, [edits]);

   const whoIndex = table ? table.keys.indexOf("who") : -1;
   const people = useMemo(() => (table && whoIndex >= 0 ? Array.from(new Set(table.rows.map((r) => r.cells[whoIndex]).filter(Boolean))) : []), [table, whoIndex]);

   const rows = useMemo(() => {
      if (!table) return [];
      const words = simplify(q).split(" ").filter(Boolean);
      return table.rows.filter((r) => {
         if (filter === "edited" && !byRow.has(r.row)) return false;
         if (who && r.cells[whoIndex] !== who) return false;
         if (!words.length) return true;
         const text = simplify(r.row + " " + r.cells.join(" "));
         return words.every((w) => text.includes(w));
      });
   }, [table, q, filter, who, whoIndex, byRow]);

   // Подгрузка следующих строк, когда долистал
   useEffect(() => {
      const el = more.current;
      if (!el) return;
      const io = new IntersectionObserver((entries) => entries[0].isIntersecting && setLimit((n) => n + PAGE), { rootMargin: "600px" });
      io.observe(el);
      return () => io.disconnect();
   }, [rows.length, limit]);
   useEffect(() => setLimit(PAGE), [q, filter, who]);

   const pending = pendingCount(edits);
   const newRows = Object.values(edits.items).filter((e) => !e.row && !e.sentAt).length;

   const sync = async () => {
      setStatus({ busy: true, message: "Отправляю правки в Google Таблицу…" });
      const result = await syncEdits();
      if (result.pulled) {
         reloadData();
         await reload(true);
      }
      setStatus({ ok: result.ok, message: result.message });
      if (result.needSetup) setConnect(true);
   };
   const pull = async () => {
      setStatus({ busy: true, message: "Забираю таблицу и пересобираю данные сайта…" });
      try {
         const response = await fetch("/api/sheet");
         const text = await response.text();
         if (response.status === 404) throw new Error("это работает, когда сайт запущен через npm start");
         if (!response.ok) throw new Error(text);
         reloadData();
         await reload(true);
         setStatus({ ok: true, message: "Готово: таблица забрана, сайт обновлён." });
      } catch (error) {
         setStatus({ ok: false, message: "Не забралась: " + error.message });
      }
   };

   if (table === undefined) return <Loader />;
   if (!table)
      return (
         <Box sx={{ px: "var(--page-pad)", pt: 4 }}>
            <EmptyState title="Базы пока нет">
               Копия Google Таблицы появляется после <b>npm run sheet</b> (или <b>npm start</b> с SHEET_URL в .env) — файл lite/data/sheet-table.json. Потом обнови страницу.
            </EmptyState>
         </Box>
      );

   const commit = (r, col, value) => {
      const key = keyOfColumn(table, col);
      const original = r.cells[col] || "";
      const rec = r.cells[table.keys.indexOf("rec")] || "";
      const name = r.cells[table.keys.indexOf("name")] || "";
      saveEdit({ row: r.row, rec, name }, { [key]: value }, { [key]: original });
   };

   const updated = table.updated ? new Date(table.updated).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

   return (
      <Box sx={{ pt: { xs: 2, md: 3 }, pb: 6 }}>
         {/* ---------- заголовок и действия ---------- */}
         <Stack direction={{ xs: "column", md: "row" }} sx={{ px: "var(--page-pad)", gap: 2, alignItems: { md: "flex-end" }, mb: 2.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
               <Typography component="h1" sx={{ fontFamily: font.display, textTransform: "uppercase", fontSize: { xs: 34, md: 44 }, lineHeight: 1, letterSpacing: "0.03em" }}>
                  База
               </Typography>
               <Typography sx={{ color: "text.secondary", fontSize: 14, mt: 1 }}>
                  Google Таблица · {table.rows.length.toLocaleString("ru-RU")} строк{updated && ` · забрана ${updated}`} · нажми на ячейку, чтобы поправить
               </Typography>
            </Box>
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
               <Tooltip title="Скачать таблицу заново и пересобрать данные сайта (если правил в самой Google Таблице)">
                  <Button onClick={pull} startIcon={<RiRefreshLine size={18} />} sx={tool}>
                     Забрать из таблицы
                  </Button>
               </Tooltip>
               <Button variant="contained" disabled={!pending || (status && status.busy)} onClick={sync} startIcon={<RiUploadCloud2Line size={18} />} sx={{ height: 44, px: 2, borderRadius: "6px", fontWeight: 700 }}>
                  Синхронизировать{pending ? ` · ${pending}` : ""}
               </Button>
               <Tooltip title="Подключить таблицу (Apps Script)">
                  <IconButton aria-label="Подключить таблицу" onClick={() => setConnect(true)} sx={{ ...tool, width: 44, px: 0 }}>
                     <RiSettings3Line size={20} />
                  </IconButton>
               </Tooltip>
            </Stack>
         </Stack>

         <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, alignItems: "center", flexWrap: "wrap", mb: 1.5 }}>
            <SearchField value={q} onChange={setQ} placeholder="Название, запись, ник, номер строки…" sx={{ flex: "1 1 280px", maxWidth: 460 }} />
            <Chip on={filter === "all"} onClick={() => setFilter("all")}>
               Все
            </Chip>
            <Chip on={filter === "edited"} onClick={() => setFilter("edited")}>
               Изменённые{byRow.size ? ` · ${byRow.size}` : ""}
            </Chip>
            {people.length > 1 &&
               people.map((p) => (
                  <Chip key={p} on={who === p} onClick={() => setWho(who === p ? "" : p)}>
                     {p}
                  </Chip>
               ))}
            <Box sx={{ flex: 1 }} />
            {Object.values(edits.items).some((e) => e.sentAt) && (
               <Button onClick={dropSent} size="small" sx={{ color: "text.secondary" }}>
                  Убрать отправленные
               </Button>
            )}
         </Stack>

         {(status || newRows > 0) && (
            <Stack direction="row" sx={{ px: "var(--page-pad)", mb: 1.5, gap: 1, alignItems: "center", fontSize: 14, color: status ? (status.busy ? "text.secondary" : status.ok ? "#6fdc6f" : "#ff8080") : "text.secondary" }}>
               {status && status.busy && <CircularProgress size={16} />}
               {status && !status.busy && (status.ok ? <RiCheckLine size={18} /> : <RiErrorWarningLine size={18} />)}
               <span>
                  {status ? status.message : ""}
                  {newRows > 0 && `${status ? " · " : ""}новых строк из карточек: ${newRows} — допишутся в конец таблицы`}
               </span>
            </Stack>
         )}

         {/* ---------- таблица ---------- */}
         <Box sx={{ mx: "var(--page-pad)", overflow: "auto", maxHeight: "calc(100dvh - var(--header-h) - 24px)", border: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: "6px", bgcolor: "#0b0b0d" }}>
            <Box component="table" sx={{ borderCollapse: "separate", borderSpacing: 0, fontSize: 13, minWidth: 1 }}>
               <thead>
                  <tr>
                     <Box component="th" sx={{ ...th, left: 0, zIndex: 3, width: 56, textAlign: "right" }}>
                        №
                     </Box>
                     {table.columns.map((c, i) => (
                        <Box component="th" key={c + i} sx={{ ...th, minWidth: WIDE[table.keys[i]] || 96 }}>
                           {c}
                        </Box>
                     ))}
                     <Box component="th" sx={{ ...th, width: 44 }} />
                  </tr>
               </thead>
               <tbody>
                  {rows.slice(0, limit).map((r) => {
                     const e = byRow.get(r.row);
                     return (
                        <Box component="tr" key={r.row} sx={{ "&:hover td:not([data-changed])": { bgcolor: "#141418" } }}>
                           <Box component="td" sx={{ ...td, position: "sticky", left: 0, zIndex: 1, color: alpha("#fff", 0.45), textAlign: "right", fontVariantNumeric: "tabular-nums", bgcolor: "#0b0b0d" }}>
                              {r.row}
                           </Box>
                           {table.columns.map((c, col) => {
                              const key = keyOfColumn(table, col);
                              const changed = e && e.values && key in e.values;
                              const value = changed ? e.values[key] : r.cells[col] || "";
                              const isEditing = editing && editing.row === r.row && editing.col === col;
                              // Колонки, которые таблица считает сама (значок, постер, «На КП», жанры), — только смотреть
                              const locked = !table.keys[col];
                              return (
                                 <Box
                                    component="td"
                                    key={col}
                                    data-changed={changed ? "" : undefined}
                                    onClick={() => !isEditing && !locked && setEditing({ row: r.row, col })}
                                    title={changed ? `Было: ${r.cells[col] || "—"}` : locked ? "Считается в таблице само" : value}
                                    sx={{
                                       ...td,
                                       maxWidth: WIDE[table.keys[col]] || 180,
                                       cursor: locked ? "default" : "text",
                                       color: locked ? alpha("#fff", 0.4) : "inherit",
                                       bgcolor: changed ? (e.sentAt ? alpha("#3BB33B", 0.14) : alpha("#ffb020", 0.16)) : "transparent",
                                       outline: isEditing ? "2px solid" : "none",
                                       outlineColor: "primary.main",
                                       outlineOffset: -2,
                                       p: isEditing ? 0 : td.p,
                                    }}
                                 >
                                    {isEditing ? (
                                       <CellInput
                                          value={value}
                                          onDone={(next, move) => {
                                             if (next !== null && next !== value) commit(r, col, next);
                                             let next2 = col + move;
                                             while (move && next2 > 0 && next2 < table.columns.length - 1 && !table.keys[next2]) next2 += move;
                                             setEditing(move && table.keys[next2] ? { row: r.row, col: next2 } : null);
                                          }}
                                       />
                                    ) : (
                                       <Box sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</Box>
                                    )}
                                 </Box>
                              );
                           })}
                           <Box component="td" sx={{ ...td, p: 0.25 }}>
                              {e && (
                                 <Tooltip title={e.sentAt ? "Отправлено — убрать из списка" : "Отменить правки строки"}>
                                    <IconButton aria-label="Отменить правки строки" size="small" onClick={() => dropEdit("r" + r.row)} sx={{ borderRadius: "4px" }}>
                                       <RiArrowGoBackLine size={16} />
                                    </IconButton>
                                 </Tooltip>
                              )}
                           </Box>
                        </Box>
                     );
                  })}
               </tbody>
            </Box>
            {rows.length > limit && (
               <Box ref={more} sx={{ p: 2, textAlign: "center", color: "text.secondary", fontSize: 13 }}>
                  Ещё {rows.length - limit}…
               </Box>
            )}
            {!rows.length && <Box sx={{ p: 4, textAlign: "center", color: "text.secondary" }}>Ничего не нашлось</Box>}
         </Box>

         <ConnectDialog open={connect} onClose={() => setConnect(false)} />
      </Box>
   );
}

const tool = { height: 44, px: 1.75, borderRadius: "6px", bgcolor: alpha("#fff", 0.08), color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.14) } };
const th = {
   position: "sticky",
   top: 0,
   zIndex: 2,
   bgcolor: "#16161a",
   px: 1.25,
   py: 1,
   textAlign: "left",
   fontSize: 12,
   fontWeight: 700,
   color: alpha("#fff", 0.7),
   whiteSpace: "nowrap",
   borderBottom: `1px solid ${alpha("#fff", 0.14)}`,
   borderRight: `1px solid ${alpha("#fff", 0.06)}`,
};
const td = { p: "6px 10px", height: 34, borderBottom: `1px solid ${alpha("#fff", 0.06)}`, borderRight: `1px solid ${alpha("#fff", 0.04)}`, verticalAlign: "middle" };

function Chip({ on, onClick, children }) {
   return (
      <ButtonBase onClick={onClick} aria-pressed={on} sx={{ height: 34, px: 1.5, borderRadius: "4px", fontSize: 14, fontWeight: 600, bgcolor: on ? "#fff" : alpha("#fff", 0.08), color: on ? "#000" : "#fff", "&:hover": { bgcolor: on ? "#fff" : alpha("#fff", 0.14) } }}>
         {children}
      </ButtonBase>
   );
}

// Ячейка в режиме правки: Enter — сохранить, Tab — сохранить и дальше, Esc — отмена; многострочное — Shift+Enter
function CellInput({ value, onDone }) {
   const [text, setText] = useState(value);
   const done = useRef(false);
   const finish = (next, move = 0) => {
      if (done.current) return;
      done.current = true;
      onDone(next, move);
   };
   return (
      <InputBase
         autoFocus
         multiline
         value={text}
         onChange={(e) => setText(e.target.value)}
         onBlur={() => finish(text)}
         onKeyDown={(e) => {
            if (e.key === "Escape") finish(null);
            else if (e.key === "Enter" && !e.shiftKey) {
               e.preventDefault();
               finish(text);
            } else if (e.key === "Tab") {
               e.preventDefault();
               finish(text, e.shiftKey ? -1 : 1);
            }
         }}
         sx={{ width: 1, minWidth: 160, px: 1.25, py: 0.5, fontSize: 13, bgcolor: "#1b1b22", "& textarea": { lineHeight: 1.45 } }}
      />
   );
}

// Адрес Apps Script и пароль — для сайта в интернете; на своём компьютере хватает .env
function ConnectDialog({ open, onClose }) {
   const settings = useSyncSettings();
   const [url, setUrl] = useState(settings.url || "");
   const [secret, setSecret] = useState(settings.secret || "");
   const [check, setCheck] = useState(null);
   useEffect(() => {
      if (open) {
         setUrl(settings.url || "");
         setSecret(settings.secret || "");
         setCheck(null);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open]);
   const test = async () => {
      setCheck({ busy: true, message: "Проверяю…" });
      try {
         const r = await fetch(url.trim());
         const data = await r.json();
         setCheck({ ok: Boolean(data.ok), message: data.ok ? `Таблица «${data.sheet || "?"}» отвечает` : data.error || "Не отвечает" });
      } catch (error) {
         setCheck({ ok: false, message: "Не отвечает: " + error.message });
      }
   };
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: "#111114", backgroundImage: "none", border: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: "8px", p: { xs: 2, sm: 3 } } } }}>
         <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }}>
            <Typography sx={{ flex: 1, fontSize: 20, fontWeight: 700 }}>Подключить Google Таблицу</Typography>
            <IconButton aria-label="Закрыть" onClick={onClose} sx={{ borderRadius: "6px" }}>
               <RiCloseLine size={22} />
            </IconButton>
         </Stack>
         <Box component="ol" sx={{ m: 0, pl: 2.5, color: "text.secondary", fontSize: 14, lineHeight: 1.6, "& li": { mb: 0.75 }, "& code": { color: "#fff", bgcolor: alpha("#fff", 0.08), px: 0.5, borderRadius: "3px" } }}>
            <li>
               Таблица → Расширения → Apps Script → вставь файл <code>lite/tools/sheet-sync.gs</code>.
            </li>
            <li>
               Настройки проекта → Свойства скрипта: <code>SECRET</code> = любой пароль.
            </li>
            <li>Развернуть → Веб-приложение, доступ «Все» → скопируй адрес …/exec сюда.</li>
            <li>
               На своём компьютере можно не вводить: впиши <code>SHEET_SYNC_URL</code> и <code>SHEET_SYNC_SECRET</code> в <code>.env</code> — npm start сам отправит и сразу заберёт таблицу обратно.
            </li>
         </Box>
         <Stack sx={{ gap: 1.5, mt: 2 }}>
            <Field label="Адрес веб-приложения" value={url} onChange={setUrl} hint="https://script.google.com/macros/s/…/exec" />
            <Field label="Пароль (SECRET)" value={secret} onChange={setSecret} hint="тот же, что в свойствах скрипта" />
         </Stack>
         {check && <Typography sx={{ mt: 1.5, fontSize: 14, color: check.busy ? "text.secondary" : check.ok ? "#6fdc6f" : "#ff8080" }}>{check.message}</Typography>}
         <Stack direction="row" sx={{ mt: 3, gap: 1 }}>
            {settings.url && (
               <Button
                  onClick={() => {
                     saveSyncSettings({});
                     onClose();
                  }}
                  sx={{ color: "text.secondary" }}
               >
                  Отключить
               </Button>
            )}
            <Box sx={{ flex: 1 }} />
            <Button disabled={!url.trim()} onClick={test} sx={{ ...tool, height: 40 }}>
               Проверить
            </Button>
            <Button
               variant="contained"
               disabled={!url.trim()}
               onClick={() => {
                  saveSyncSettings({ url: url.trim(), secret: secret.trim() });
                  onClose();
               }}
               sx={{ height: 40, borderRadius: "6px" }}
            >
               Сохранить
            </Button>
         </Stack>
      </Dialog>
   );
}
