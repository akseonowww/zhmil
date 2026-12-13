/*
 * «Сохранить» как на YouTube: «Смотреть позже» и свои плейлисты с галочками, внизу — «Новый плейлист».
 * Для видео ещё и свои хронологии: видео (с текущего момента) встаёт в хронологию, её собирают во «Моё».
 *   item   — "s:<id записи>" или "t:<ключ тайтла>"
 *   chrono — { s: id записи, t: секунда начала } или функция, которая его вернёт (берётся в момент открытия меню) —
 *            если есть, в меню появляются хронологии
 *   statusKey — "title:<ключ>": сверху меню ещё «Буду смотреть», «Понравилось»… — одна кнопка вместо закладки и плейлиста
 *   variant="pill" — кнопка с подписью «Сохранить» (страница видео)
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import ButtonBase from "@mui/material/ButtonBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { useStore, KEYS, listsOf, toggleInList, createList, toggleInChrono, createChrono, MEDIA_STATUSES, setStatus } from "../lib/store.js";
import { formatTime } from "../lib/format.js";
import { RiPlayListAddLine, RiCheckboxLine, RiCheckboxBlankLine, RiAddLine, RiTimeLine, RiRoadMapLine, RiBookmarkFill, RiCheckLine } from "../lib/icons.js";

const subheader = { bgcolor: "transparent", lineHeight: "30px", fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" };

export default function SaveToList({ item, chrono: chronoProp = null, statusKey = "", sx, size = 26, variant = "icon", label = "Сохранить" }) {
   const all = useStore(KEYS.lists);
   const statuses = useStore(KEYS.status);
   const status = statusKey ? statuses[statusKey] || "" : "";
   const chronos = useStore(KEYS.chrono);
   const lists = listsOf(all);
   const [anchor, setAnchor] = useState(null);
   const [name, setName] = useState("");
   const [chronoName, setChronoName] = useState("");
   const [point, setPoint] = useState(null);
   const chrono = point || (typeof chronoProp === "function" ? null : chronoProp);
   const myChronos = Object.entries(chronos).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
   const inChrono = (c) => chrono && (c.items || []).some((x) => x.s === chrono.s);
   const chronoId = chronoProp && (typeof chronoProp === "function" ? item.slice(2) : chronoProp.s);
   const saved = Boolean(status) || lists.some((l) => l.items.includes(item)) || (chronoId && myChronos.some(([, c]) => (c.items || []).some((x) => x.s === chronoId)));
   const Icon = status ? RiBookmarkFill : RiPlayListAddLine;

   const create = () => {
      if (!name.trim()) return;
      createList(name, item);
      setName("");
   };
   const createChronology = () => {
      if (!chronoName.trim() || !chrono) return;
      createChrono(chronoName, chrono);
      setChronoName("");
   };

   const open = (e) => {
      if (typeof chronoProp === "function") setPoint(chronoProp());
      setAnchor(e.currentTarget);
   };

   return (
      <>
         {variant === "pill" ? (
            <ButtonBase onClick={open} aria-haspopup="menu" sx={{ ...pill, ...sx, color: saved ? "primary.main" : "#fff" }}>
               <Icon size={20} /> {label}
            </ButtonBase>
         ) : (
            <Tooltip title={status ? (MEDIA_STATUSES.find((x) => x.id === status) || {}).label : "Буду смотреть / в плейлист"}>
               <IconButton aria-label="Сохранить: буду смотреть, плейлист" aria-haspopup="menu" onClick={open} sx={{ ...sx, color: saved ? "primary.main" : (sx && sx.color) || "inherit" }}>
                  <Icon size={size} />
               </IconButton>
            </Tooltip>
         )}
         <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 280, maxHeight: "70vh", borderRadius: "var(--r-md)" } } }}>
            {statusKey && <ListSubheader sx={subheader}>Библиотека</ListSubheader>}
            {statusKey &&
               MEDIA_STATUSES.map((st) => (
                  <MenuItem key={st.id} selected={status === st.id} onClick={() => setStatus(statusKey, status === st.id ? "" : st.id)}>
                     <ListItemIcon sx={{ color: status === st.id ? "primary.main" : "inherit" }}>{status === st.id ? <RiCheckLine size={20} /> : <Box component="span" sx={{ width: 20 }} />}</ListItemIcon>
                     <ListItemText primary={st.label} />
                  </MenuItem>
               ))}
            {statusKey && <Divider />}
            <ListSubheader sx={subheader}>Плейлисты</ListSubheader>
            {lists.map((list) => {
               const on = list.items.includes(item);
               return (
                  <MenuItem key={list.id} onClick={() => toggleInList(list.id, item)}>
                     <ListItemIcon sx={{ color: on ? "primary.main" : "inherit" }}>{on ? <RiCheckboxLine size={20} /> : <RiCheckboxBlankLine size={20} />}</ListItemIcon>
                     <ListItemText primary={list.name} secondary={list.items.length ? `${list.items.length}` : null} />
                     {list.id === "later" && <RiTimeLine size={16} style={{ opacity: 0.5 }} />}
                  </MenuItem>
               );
            })}
            <Box component="form" onSubmit={(e) => (e.preventDefault(), create())} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.5 }} onKeyDown={(e) => e.stopPropagation()}>
               <RiAddLine size={20} />
               <InputBase value={name} onChange={(e) => setName(e.target.value)} placeholder="Новый плейлист" inputProps={{ "aria-label": "Название нового плейлиста" }} sx={{ flex: 1, fontSize: 14, px: 1, borderRadius: "2px", bgcolor: alpha("#fff", 0.06) }} />
            </Box>

            {chrono && <Divider />}
            {chrono && (
               <ListSubheader sx={subheader}>
                  Хронологии{chrono.t ? ` · с ${formatTime(chrono.t)}` : ""}
               </ListSubheader>
            )}
            {chrono &&
               myChronos.map(([id, c]) => {
                  const on = inChrono(c);
                  return (
                     <MenuItem key={id} onClick={() => toggleInChrono(id, chrono)}>
                        <ListItemIcon sx={{ color: on ? "primary.main" : "inherit" }}>{on ? <RiCheckboxLine size={20} /> : <RiCheckboxBlankLine size={20} />}</ListItemIcon>
                        <ListItemText primary={c.name} secondary={(c.items || []).length ? `${c.items.length} видео` : null} />
                        <RiRoadMapLine size={16} style={{ opacity: 0.5 }} />
                     </MenuItem>
                  );
               })}
            {chrono && (
               <Box component="form" onSubmit={(e) => (e.preventDefault(), createChronology())} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.5 }} onKeyDown={(e) => e.stopPropagation()}>
                  <RiAddLine size={20} />
                  <InputBase value={chronoName} onChange={(e) => setChronoName(e.target.value)} placeholder="Новая хронология" inputProps={{ "aria-label": "Название новой хронологии" }} sx={{ flex: 1, fontSize: 14, px: 1, borderRadius: "2px", bgcolor: alpha("#fff", 0.06) }} />
               </Box>
            )}
         </Menu>
      </>
   );
}

export const pill = {
   height: 40,
   px: 2,
   gap: 1,
   borderRadius: "var(--r-sm)",
   font: "inherit",
   fontSize: 14,
   fontWeight: 600,
   color: "#fff",
   bgcolor: alpha("#fff", 0.1),
   whiteSpace: "nowrap",
   flex: "none",
   transition: "background-color .2s",
   "&:hover": { bgcolor: alpha("#fff", 0.18) },
};
