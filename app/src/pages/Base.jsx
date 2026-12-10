/*
 * База — каталог как в Google Таблице, прямо на сайте: /app/base.
 *
 *   Строки и колонки — копия таблицы (lite/data/sheet-table.json, её кладёт npm run sheet / npm start).
 *   Таблица во всю ширину страницы, без своей прокрутки: листается сама страница, шапка таблицы прилипает.
 *   Фильтры — цветные метки типов и жанров; «Группы» — делит строки цветными полосами по типу, жанру или месяцу;
 *   «Колонки» — какие показывать. Оценка Ж — звёздами (только целые). Строки дорисовываются по мере прокрутки.
 *   Нажал на ячейку — правишь (Enter — готово, Esc — отмена, Tab — следующая). Изменённые ячейки — жёлтые.
 *   Правки сразу видны на сайте (время куска, серии, источники, оценка) — lib/edits.js.
 *   «Синхронизировать» — правки уходят в Google Таблицу; на своём компьютере (npm start) сайт сразу забирает
 *   таблицу обратно и пересобирает данные. «Забрать из таблицы» — то же без отправки (правил в самой таблице).
 *   «Подключить таблицу» — адрес и пароль Apps Script (lite/tools/sheet-sync.gs), если сайт не на своём компьютере.
 */
import { memo, useEffect, useMemo, useRef, useState } from "react";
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
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import { alpha } from "@mui/material/styles";
import { SearchField, Loader, EmptyState, Segmented, StarRating, color } from "../kit";
import { useStore, setPref, KEYS } from "../lib/store.js";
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
import { simplify, formatDate, formatMonth, isoDay } from "../lib/format.js";
import { RiRefreshLine, RiUploadCloud2Line, RiSettings3Line, RiArrowGoBackLine, RiCloseLine, RiCheckLine, RiErrorWarningLine, RiLayoutColumnLine, RiTableLine, RiText, RiFileTextLine, RiUserLine, RiHashtag, RiCalendarLine, RiArrowDownCircleLine, RiLinkM, RiEditLine, RiListOrdered, RiTimeLine, RiLinksLine, RiStarLine, RiEyeOffLine, RiPriceTag3Line, RiFilmLine, RiGlobalLine, RiImageLine, RiArrowDownSLine, RiCheckboxLine, RiCheckboxBlankLine } from "../lib/icons.js";

const PAGE = 150;

export default function Base() {
   const [table, setTable] = useState(undefined);
   const edits = useEdits();
   const [q, setQ] = useState("");
   const [filter, setFilter] = useState("all"); // all | edited
   const [who, setWho] = useState("");
   const [type, setType] = useState(null);
   const [genre, setGenre] = useState(null);
   const [showAllGenres, setShowAllGenres] = useState(false);
   const [stars, setStars] = useState(null); // { anchor, r, col, value } — выбор оценки звёздами
   const [closed, setClosed] = useState(() => new Set()); // свёрнутые группы (▸ как в Notion)
   const toggleGroup = (name) =>
      setClosed((old) => {
         const next = new Set(old);
         if (next.has(name)) next.delete(name);
         else next.add(name);
         return next;
      });
   const prefs = useStore(KEYS.prefs);
   const groupBy = prefs.baseGroup || "type";
   const hidden = prefs.baseHidden || DEFAULT_HIDDEN;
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

   const typeIndex = table ? table.keys.indexOf("type") : -1;
   const genreIndex = table ? table.columns.indexOf("Жанры") : -1;
   const dateIndex = table ? table.keys.indexOf("date") : -1;

   // Метки-фильтры: сколько строк каждого типа и жанра
   const facets = useMemo(() => {
      const types = new Map();
      const genres = new Map();
      for (const r of (table && table.rows) || []) {
         const t = typeIndex >= 0 ? r.cells[typeIndex] || "" : "";
         types.set(t, (types.get(t) || 0) + 1);
         if (genreIndex >= 0) for (const g of genresOf(r.cells[genreIndex])) genres.set(g, (genres.get(g) || 0) + 1);
      }
      const byCount = (a, b) => b[1] - a[1];
      return { types: [...types].sort(byCount), genres: [...genres].sort(byCount) };
   }, [table, typeIndex, genreIndex]);

   const rows = useMemo(() => {
      if (!table) return [];
      const words = simplify(q).split(" ").filter(Boolean);
      return table.rows.filter((r) => {
         if (filter === "edited" && !byRow.has(r.row)) return false;
         if (who && r.cells[whoIndex] !== who) return false;
         if (type !== null && (r.cells[typeIndex] || "") !== type) return false;
         if (genre && !genresOf(r.cells[genreIndex]).includes(genre)) return false;
         if (!words.length) return true;
         const text = simplify(r.row + " " + r.cells.join(" "));
         return words.every((w) => text.includes(w));
      });
   }, [table, q, filter, who, whoIndex, byRow, type, typeIndex, genre, genreIndex]);

   // Группы по типу, жанру или месяцу: цвет у каждой свой
   const groups = useMemo(() => {
      if (groupBy === "none") return [{ name: "all", label: "", color: null, rows, total: rows.length }];
      const map = new Map();
      for (const r of rows) {
         const name = groupBy === "type" ? r.cells[typeIndex] || "" : groupBy === "genre" ? genresOf(r.cells[genreIndex])[0] || "" : monthOf(r.cells[dateIndex]);
         if (!map.has(name)) map.set(name, []);
         map.get(name).push(r);
      }
      const list = [...map].map(([name, items]) => ({
         name,
         label: groupBy === "month" ? monthLabel(name) : name || (groupBy === "type" ? "без типа" : "без жанра"),
         color: groupColor(groupBy === "month" ? "month" : groupBy, groupBy === "month" ? name.slice(5) : name),
         rows: items,
         total: items.length,
      }));
      return groupBy === "month" ? list.sort((a, b) => b.name.localeCompare(a.name)) : list.sort((a, b) => (!a.name) - !b.name || b.total - a.total);
   }, [rows, groupBy, typeIndex, genreIndex, dateIndex]);

   // Сколько строк рисовать сейчас (остальные — по мере прокрутки)
   const shownGroups = useMemo(() => {
      let left = limit;
      const out = [];
      for (const g of groups) {
         if (left <= 0) break;
         out.push(left >= g.rows.length ? g : { ...g, rows: g.rows.slice(0, left) });
         left -= g.rows.length;
      }
      return out;
   }, [groups, limit]);
   const visible = table ? table.columns.map((c, i) => i).filter((i) => !hidden.includes(table.keys[i] || table.columns[i])) : [];

   // Подгрузка следующих строк, когда долистал
   useEffect(() => {
      const el = more.current;
      if (!el) return;
      const io = new IntersectionObserver((entries) => entries[0].isIntersecting && setLimit((n) => n + PAGE), { rootMargin: "600px" });
      io.observe(el);
      return () => io.disconnect();
   }, [rows.length, limit]);
   useEffect(() => setLimit(PAGE), [q, filter, who, type, genre, groupBy]);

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

   const updated = table.updated ? `${formatDate(isoDay(table.updated))}, ${new Date(table.updated).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}` : "";

   return (
      <Box sx={{ pt: { xs: 3, md: 6 }, pb: 6, color: N.text }}>
         {/* ---------- как страница Notion: значок, крупное название, описание ---------- */}
         <Box sx={{ px: "var(--page-pad)", mb: 3 }}>
            <Box sx={{ width: 64, height: 64, display: "grid", placeItems: "center", borderRadius: "var(--r-md)", bgcolor: alpha("#fff", 0.06), fontSize: 38, mb: 1.5 }} aria-hidden>
               🎬
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 2, alignItems: { md: "flex-end" } }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography component="h1" sx={{ fontSize: { xs: 32, md: 40 }, fontWeight: 700, lineHeight: 1.15, color: "#fff" }}>
                     База
                  </Typography>
                  <Typography sx={{ color: N.muted, fontSize: 14, mt: 0.75 }}>
                     Google Таблица · {table.rows.length.toLocaleString("ru-RU")} строк{updated && ` · забрана ${updated}`} · нажми на ячейку, чтобы поправить
                  </Typography>
               </Box>
               <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
                  <Tooltip title="Скачать таблицу заново и пересобрать данные сайта (если правил в самой Google Таблице)">
                     <Button onClick={pull} startIcon={<RiRefreshLine size={16} />} sx={ghost}>
                        Забрать из таблицы
                     </Button>
                  </Tooltip>
                  <Tooltip title="Подключить таблицу (Apps Script)">
                     <IconButton aria-label="Подключить таблицу" onClick={() => setConnect(true)} sx={{ ...ghost, width: 32, px: 0 }}>
                        <RiSettings3Line size={17} />
                     </IconButton>
                  </Tooltip>
                  {/* Синяя кнопка как «New» в Notion */}
                  <Button disabled={!pending || (status && status.busy)} onClick={sync} startIcon={<RiUploadCloud2Line size={16} />} sx={{ height: 32, px: 1.5, borderRadius: "var(--r-xs)", fontSize: 14, fontWeight: 600, color: "#fff", bgcolor: N.blue, "&:hover": { bgcolor: "#0077d4" }, "&.Mui-disabled": { color: alpha("#fff", 0.4), bgcolor: alpha(N.blue, 0.35) } }}>
                     Синхронизировать{pending ? ` · ${pending}` : ""}
                  </Button>
               </Stack>
            </Stack>
         </Box>

         {/* ---------- строка вида как в Notion: «Таблица» слева, справа поиск, группы, колонки ---------- */}
         <Stack direction="row" sx={{ mx: "var(--page-pad)", gap: 0.75, alignItems: "center", flexWrap: "wrap", minHeight: 42, borderBottom: `1px solid ${N.line}`, mb: 1 }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, height: 42, px: 0.5, fontSize: 14, fontWeight: 600, color: "#fff", boxShadow: "inset 0 -2px 0 #fff" }}>
               <RiTableLine size={16} /> Таблица
            </Stack>
            <Box sx={{ flex: 1 }} />
            <SearchField value={q} onChange={setQ} placeholder="Поиск…" sx={{ flex: "0 1 260px", "& .MuiInputBase-root, & input": { height: 32, fontSize: 14 } }} />
            <Chip on={filter === "edited"} onClick={() => setFilter(filter === "edited" ? "all" : "edited")}>
               Изменённые{byRow.size ? ` · ${byRow.size}` : ""}
            </Chip>
            {people.length > 1 &&
               people.map((p) => (
                  <Chip key={p} on={who === p} onClick={() => setWho(who === p ? "" : p)}>
                     {p}
                  </Chip>
               ))}
            <Typography component="span" sx={{ fontSize: 13, color: N.muted, ml: 0.5 }}>
               Группы
            </Typography>
            <Segmented size="sm" value={groupBy} onChange={(v) => setPref("baseGroup", v)} options={GROUPS} />
            <ColumnsMenu table={table} hidden={hidden} onChange={(next) => setPref("baseHidden", next)} />
            {Object.values(edits.items).some((e) => e.sentAt) && (
               <Button onClick={dropSent} size="small" sx={{ color: "text.secondary" }}>
                  Убрать отправленные
               </Button>
            )}
         </Stack>
         {/* Тип и жанр — цветными метками, как «Select» в Notion; нажал — только они */}
         <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 0.5, flexWrap: "wrap", alignItems: "center", mb: 1.5 }}>
            {facets.types.map(([name, n]) => (
               <Tag key={"t" + name} color={groupColor("type", name)} on={type === name} onClick={() => setType(type === name ? null : name)}>
                  {name || "без типа"} <b>{n}</b>
               </Tag>
            ))}
            <Box sx={{ width: 8 }} />
            {facets.genres.slice(0, showAllGenres ? 60 : 14).map(([name, n]) => (
               <Tag key={"g" + name} color={groupColor("genre", name)} on={genre === name} onClick={() => setGenre(genre === name ? null : name)}>
                  {name} <b>{n}</b>
               </Tag>
            ))}
            {facets.genres.length > 14 && (
               <ButtonBase onClick={() => setShowAllGenres(!showAllGenres)} sx={{ height: 28, px: 1, fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
                  {showAllGenres ? "меньше" : `ещё ${facets.genres.length - 14}`}
               </ButtonBase>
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

         {/* ---------- таблица: во всю ширину страницы, без своей прокрутки; шапка прилипает под шапкой сайта ---------- */}
         <Box sx={{ px: "var(--page-pad)" }}>
            <Box component="table" sx={{ width: 1, tableLayout: "fixed", borderCollapse: "separate", borderSpacing: 0, fontSize: 14, borderTop: `1px solid ${N.line}` }}>
               <colgroup>
                  <col style={{ width: 52 }} />
                  {visible.map((i) => (
                     <col key={i} style={{ width: colWidth(table.keys[i] || table.columns[i]) }} />
                  ))}
                  <col style={{ width: 36 }} />
               </colgroup>
               <thead>
                  <tr>
                     <Box component="th" sx={{ ...th, textAlign: "right", pr: 1.25 }}>
                        #
                     </Box>
                     {visible.map((i) => {
                        const Icon = COLUMN_ICONS[table.keys[i] || table.columns[i]] || RiText;
                        return (
                           <Box component="th" key={i} title={table.columns[i]} sx={th}>
                              <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, maxWidth: 1 }}>
                                 <Icon size={15} style={{ flex: "none", opacity: 0.8 }} />
                                 <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{table.columns[i]}</Box>
                              </Box>
                           </Box>
                        );
                     })}
                     <Box component="th" sx={th} />
                  </tr>
               </thead>
               <tbody>
                  {shownGroups.map((g) => (
                     <Group key={g.name} group={g} groupBy={groupBy} span={visible.length + 2} closed={closed.has(g.name)} onToggle={() => toggleGroup(g.name)}>
                        {!closed.has(g.name) && g.rows.map((r) => (
                           <BaseRow key={r.row} r={r} edit={byRow.get(r.row)} table={table} visible={visible} editingCol={editing && editing.row === r.row ? editing.col : null} setEditing={setEditing} onCommit={commit} onStars={setStars} />
                        ))}
                     </Group>
                  ))}
               </tbody>
            </Box>
            {rows.length > limit && (
               <Box ref={more} sx={{ p: 2, textAlign: "center", color: "text.secondary", fontSize: 13 }}>
                  Ещё {rows.length - limit}…
               </Box>
            )}
            {!rows.length && <Box sx={{ p: 4, textAlign: "center", color: "text.secondary" }}>Ничего не нашлось</Box>}
         </Box>

         {/* Оценка Ж — звёздами, только целые */}
         <Menu open={Boolean(stars)} anchorEl={stars && stars.anchor} onClose={() => setStars(null)} autoFocus={false} disableAutoFocusItem anchorOrigin={{ vertical: "bottom", horizontal: "center" }} transformOrigin={{ vertical: "top", horizontal: "center" }} slotProps={{ list: { sx: { p: 1 } } }}>
            {stars && (
               <StarRating
                  value={stars.value}
                  size={20}
                  onChange={(v) => {
                     commit(stars.r, stars.col, v);
                     setStars(null);
                  }}
               />
            )}
         </Menu>

         <ConnectDialog open={connect} onClose={() => setConnect(false)} />
      </Box>
   );
}

// Тёмная тема Notion: тонкие линии, серые подписи, синяя кнопка
const N = { line: alpha("#fff", 0.09), text: alpha("#fff", 0.86), muted: alpha("#fff", 0.46), hover: alpha("#fff", 0.04), blue: "#2383e2" };
const ghost = { height: 32, px: 1.25, borderRadius: "var(--r-xs)", fontSize: 14, fontWeight: 500, color: N.muted, "&:hover": { bgcolor: alpha("#fff", 0.06), color: "#fff" } };
const tool = { height: 32, px: 1.25, borderRadius: "var(--r-xs)", fontSize: 14, fontWeight: 500, color: N.muted, bgcolor: "transparent", "&:hover": { bgcolor: alpha("#fff", 0.06), color: "#fff" } };
const th = {
   position: "sticky",
   top: "var(--header-h)",
   zIndex: 2,
   bgcolor: "var(--md-sys-color-background)",
   px: 1,
   height: 34,
   textAlign: "left",
   fontSize: 14,
   fontWeight: 500,
   color: N.muted,
   whiteSpace: "nowrap",
   overflow: "hidden",
   textOverflow: "ellipsis",
   borderBottom: `1px solid ${N.line}`,
   borderRight: `1px solid ${N.line}`,
   "&:last-of-type": { borderRight: 0 },
};
const td = { p: "5px 8px", height: 34, borderBottom: `1px solid ${N.line}`, borderRight: `1px solid ${N.line}`, verticalAlign: "middle", "&:last-of-type": { borderRight: 0 } };

// Значки свойств, как у колонок Notion: Aa — текст, # — число, календарь — дата, стрелка — выбор…
const COLUMN_ICONS = {
   name: RiFileTextLine,
   who: RiUserLine,
   rec: RiHashtag,
   date: RiCalendarLine,
   type: RiArrowDownCircleLine,
   kp: RiLinkM,
   info: RiEditLine,
   eps: RiListOrdered,
   start: RiTimeLine,
   end: RiTimeLine,
   src: RiLinksLine,
   rating: RiStarLine,
   warn: RiErrorWarningLine,
   hide: RiEyeOffLine,
   Жанры: RiPriceTag3Line,
   "На КП": RiFilmLine,
   Источник: RiGlobalLine,
   Постер: RiImageLine,
};

function Chip({ on, onClick, children }) {
   return (
      <ButtonBase onClick={onClick} aria-pressed={on} sx={{ height: 32, px: 1.25, borderRadius: "var(--r-xs)", fontSize: 14, fontWeight: 500, bgcolor: on ? alpha(N.blue, 0.2) : "transparent", color: on ? "#8ec5ff" : N.muted, "&:hover": { bgcolor: on ? alpha(N.blue, 0.28) : alpha("#fff", 0.06), color: on ? "#8ec5ff" : "#fff" } }}>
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
         sx={{ width: 1, minWidth: 160, px: 1.25, py: 0.5, fontSize: 13, bgcolor: color.surface, "& textarea": { lineHeight: 1.45 } }}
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
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: color.elevated, backgroundImage: "none", border: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: "var(--r-md)", p: { xs: 2, sm: 3 } } } }}>
         <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }}>
            <Typography sx={{ flex: 1, fontSize: 20, fontWeight: 700 }}>Подключить Google Таблицу</Typography>
            <IconButton aria-label="Закрыть" onClick={onClose} sx={{ borderRadius: "var(--r-sm)" }}>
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
               sx={{ height: 40, borderRadius: "var(--r-sm)" }}
            >
               Сохранить
            </Button>
         </Stack>
      </Dialog>
   );
}

// Группы: нет · тип · жанр (первый) · месяц
const GROUPS = [
   { value: "none", label: "Нет" },
   { value: "type", label: "Тип" },
   { value: "genre", label: "Жанр" },
   { value: "month", label: "Месяц" },
];
// Цвета меток как в Notion (тёмная тема): фон метки и её текст
const NOTION = {
   gray: ["#5a5a5a", "#e3e3e3"],
   brown: ["#603b2c", "#f0d9cf"],
   orange: ["#854c1d", "#ffd9b8"],
   yellow: ["#89632a", "#ffe9b5"],
   green: ["#2b593f", "#c4f0d6"],
   blue: ["#28456c", "#c7defc"],
   purple: ["#492f64", "#e3cffa"],
   pink: ["#69314c", "#fbcfe4"],
   red: ["#6e3630", "#ffd2cc"],
};
const ORDER = ["blue", "purple", "pink", "red", "orange", "yellow", "green", "brown"];
const TYPE_COLORS = { кино: "red", сериал: "orange", аниме: "blue", мульт: "green", мультсериал: "yellow", игра: "purple" };
// Цвет группы/метки: у типов — свой, у жанров и месяцев — по названию из палитры Notion
export function groupColor(kind, name) {
   if (kind === "type" && TYPE_COLORS[name]) return TYPE_COLORS[name];
   if (!name) return "gray";
   let h = 0;
   for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 997;
   return ORDER[h % ORDER.length];
}
const pillSx = (tone) => ({ display: "inline-flex", alignItems: "center", height: 22, px: 0.75, borderRadius: "3px", fontSize: 13, lineHeight: "22px", whiteSpace: "nowrap", bgcolor: NOTION[tone][0], color: NOTION[tone][1] });
function Pill({ tone, children }) {
   return <Box component="span" sx={pillSx(tone)}>{children}</Box>;
}
const genresOf = (text) => String(text || "").split(/\s*·\s*|\s*,\s*/).filter(Boolean);
const monthOf = (date) => {
   const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(String(date || "").trim());
   if (!m) return "";
   const year = m[3].length === 2 ? "20" + m[3] : m[3];
   return `${year}-${m[2].padStart(2, "0")}`;
};
const monthLabel = (key) => (key ? formatMonth(key) : "без даты");
// "17.11.26" из таблицы → "2026 (17 ноя)" (в ячейке при правке остаётся как в таблице)
const dateLabel = (text) => {
   const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(String(text || "").trim());
   if (!m) return text;
   return formatDate(`${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`) || text;
};

// Ширина колонок: таблица во всю страницу, без прокрутки вбок
const WIDTHS = { name: "16%", src: "13%", kp: "8%", info: "8%", warn: "10%", Жанры: "12%", "На КП": "10%", rec: "5%", date: "10%", type: "6%", eps: "6%", start: "5%", end: "5%", rating: "4%", who: "5%", hide: "4%", Источник: "6%", Постер: "5%" };
const colWidth = (key) => WIDTHS[key] || "6%";
const DEFAULT_HIDDEN = ["who", "Источник", "Постер", "info", "hide"];

// Заголовок группы как в Notion: ▾ цветная метка и сколько строк; нажал — свернуть
function Group({ group, groupBy, span, closed, onToggle, children }) {
   if (groupBy === "none") return children;
   return (
      <>
         <tr>
            <Box component="td" colSpan={span} sx={{ pt: 2.25, pb: 0.75, px: 0.25, borderBottom: closed ? 0 : `1px solid ${N.line}` }}>
               <ButtonBase onClick={onToggle} aria-expanded={!closed} sx={{ gap: 0.75, height: 28, px: 0.5, borderRadius: "var(--r-xs)", fontSize: 14, "&:hover": { bgcolor: alpha("#fff", 0.06) } }}>
                  <Box component="span" sx={{ display: "grid", color: N.muted, transition: "transform .2s", transform: closed ? "rotate(-90deg)" : "none" }}>
                     <RiArrowDownSLine size={18} />
                  </Box>
                  <Pill tone={group.color}>{group.label}</Pill>
                  <Box component="span" sx={{ color: N.muted, fontSize: 14 }}>
                     {group.total}
                  </Box>
               </ButtonBase>
            </Box>
         </tr>
         {children}
      </>
   );
}

// Строка таблицы (memo: правка одной ячейки не перерисовывает остальные строки)
const BaseRow = memo(function BaseRow({ r, edit: e, table, visible, editingCol, setEditing, onCommit, onStars }) {
   return (
      <Box component="tr" sx={{ "&:hover td:not([data-changed])": { bgcolor: N.hover } }}>
         <Box component="td" sx={{ ...td, color: N.muted, fontSize: 12, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
            {r.row}
         </Box>
         {visible.map((col) => {
            const key = keyOfColumn(table, col);
            const changed = e && e.values && key in e.values;
            const value = changed ? e.values[key] : r.cells[col] || "";
            const isEditing = editingCol === col;
            // Колонки, которые таблица считает сама (значок, постер, «На КП», жанры), — только смотреть
            const locked = !table.keys[col];
            const rating = key === "rating";
            return (
               <Box
                  component="td"
                  key={col}
                  data-changed={changed ? "" : undefined}
                  onClick={(event) => {
                     if (isEditing || locked) return;
                     if (rating) onStars({ anchor: event.currentTarget, r, col, value });
                     else setEditing({ row: r.row, col });
                  }}
                  title={changed ? `Было: ${r.cells[col] || "—"}` : locked ? "Считается в таблице само" : value}
                  sx={{
                     ...td,
                     cursor: locked ? "default" : rating ? "pointer" : "text",
                     color: locked ? N.muted : N.text,
                     bgcolor: changed ? (e.sentAt ? alpha("#3BB33B", 0.14) : alpha("#ffb020", 0.14)) : "transparent",
                     outline: isEditing ? "2px solid" : "none",
                     outlineColor: N.blue,
                     outlineOffset: -2,
                     p: isEditing ? 0 : td.p,
                  }}
               >
                  {isEditing ? (
                     <CellInput
                        value={value}
                        onDone={(next, move) => {
                           if (next !== null && next !== value) onCommit(r, col, next);
                           const at = visible.indexOf(col);
                           let next2 = at + move;
                           while (move && next2 > 0 && next2 < visible.length - 1 && !table.keys[visible[next2]]) next2 += move;
                           setEditing(move && visible[next2] != null && table.keys[visible[next2]] ? { row: r.row, col: visible[next2] } : null);
                        }}
                     />
                  ) : (
                     <Cell kind={key} value={value} />
                  )}
               </Box>
            );
         })}
         <Box component="td" sx={{ ...td, p: 0.25 }}>
            {e && (
               <Tooltip title={e.sentAt ? "Отправлено — убрать из списка" : "Отменить правки строки"}>
                  <IconButton aria-label="Отменить правки строки" size="small" onClick={() => dropEdit("r" + r.row)} sx={{ borderRadius: "var(--r-xs)" }}>
                     <RiArrowGoBackLine size={16} />
                  </IconButton>
               </Tooltip>
            )}
         </Box>
      </Box>
   );
});

// Содержимое ячейки по виду колонки: название — с значком страницы, тип — метка, жанры — метки, Ж — звёзды
function Cell({ kind, value }) {
   const line = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
   if (!value) return kind === "rating" ? <Box sx={{ color: alpha("#fff", 0.2) }}>☆</Box> : null;
   if (kind === "name") {
      return (
         <Stack direction="row" sx={{ alignItems: "center", gap: 0.75, minWidth: 0 }}>
            <RiFileTextLine size={16} style={{ flex: "none", opacity: 0.55 }} />
            <Box sx={{ ...line, fontWeight: 600, color: "#fff" }}>{value}</Box>
         </Stack>
      );
   }
   if (kind === "type") return <Pill tone={groupColor("type", value)}>{value}</Pill>;
   if (kind === "Жанры") {
      return (
         <Stack direction="row" sx={{ gap: 0.5, overflow: "hidden" }}>
            {genresOf(value).map((g) => (
               <Pill key={g} tone={groupColor("genre", g)}>
                  {g}
               </Pill>
            ))}
         </Stack>
      );
   }
   if (kind === "rating") return <Box sx={{ color: "#ffc24d", fontWeight: 700, whiteSpace: "nowrap" }}>★ {value}</Box>;
   if (kind === "date") return <Box sx={{ ...line, whiteSpace: "nowrap" }}>{dateLabel(value)}</Box>;
   if (kind === "hide") return value === "TRUE" ? <RiCheckboxLine size={17} /> : <RiCheckboxBlankLine size={17} style={{ opacity: 0.35 }} />;
   if (kind === "kp" || kind === "src") return <Box sx={{ ...line, color: N.muted, textDecoration: /https?:/.test(value) ? "underline" : "none", textDecorationColor: alpha("#fff", 0.25) }}>{value}</Box>;
   return <Box sx={line}>{value}</Box>;
}

// Метка-фильтр (тип или жанр) — как опция Select в Notion
function Tag({ color: tone, on, onClick, children }) {
   return (
      <ButtonBase
         onClick={onClick}
         aria-pressed={on}
         sx={{ ...pillSx(tone), height: 26, px: 1, gap: 0.5, fontWeight: 500, outline: on ? `2px solid ${NOTION[tone][1]}` : "none", outlineOffset: 1, opacity: on ? 1 : 0.9, "& b": { fontWeight: 400, opacity: 0.7 }, "&:hover": { opacity: 1, filter: "brightness(1.15)" } }}
      >
         {children}
      </ButtonBase>
   );
}

// Какие колонки показывать (запоминается)
function ColumnsMenu({ table, hidden, onChange }) {
   const [anchor, setAnchor] = useState(null);
   return (
      <>
         <Button onClick={(e) => setAnchor(e.currentTarget)} startIcon={<RiLayoutColumnLine size={18} />} sx={{ ...tool, height: 34, fontSize: 13 }}>
            Колонки
         </Button>
         <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
            {table.columns.map((c, i) => {
               const id = table.keys[i] || c;
               const on = !hidden.includes(id);
               return (
                  <MenuItem key={id} onClick={() => onChange(on ? [...hidden, id] : hidden.filter((h) => h !== id))} sx={{ minHeight: 36 }}>
                     <Box component="span" sx={{ width: 18, display: "grid", placeItems: "center" }}>
                        {on && <RiCheckLine size={16} />}
                     </Box>
                     {c}
                  </MenuItem>
               );
            })}
         </Menu>
      </>
   );
}
