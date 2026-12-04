/*
 * «Сохранить» как на YouTube: «Смотреть позже» и свои плейлисты с галочками, внизу — «Новый плейлист».
 * item — "s:<id записи>" или "t:<ключ тайтла>". Плейлисты видны в каталоге → «Моё».
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { useStore, KEYS, listsOf, toggleInList, createList } from "../lib/store.js";
import { RiPlayListAddLine, RiCheckboxLine, RiCheckboxBlankLine, RiAddLine, RiTimeLine } from "../lib/icons.js";

export default function SaveToList({ item, sx, size = 28 }) {
   const all = useStore(KEYS.lists);
   const lists = listsOf(all);
   const [anchor, setAnchor] = useState(null);
   const [name, setName] = useState("");
   const saved = lists.some((l) => l.items.includes(item));

   const create = () => {
      if (!name.trim()) return;
      createList(name, item);
      setName("");
   };

   return (
      <>
         <Tooltip title="Смотреть позже / в плейлист">
            <IconButton aria-label="Сохранить в плейлист" aria-haspopup="menu" onClick={(e) => setAnchor(e.currentTarget)} sx={{ color: saved ? "primary.main" : "inherit", ...sx }}>
               <RiPlayListAddLine size={size} />
            </IconButton>
         </Tooltip>
         <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ paper: { sx: { minWidth: 260 } } }}>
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
            <Divider />
            <Box component="form" onSubmit={(e) => (e.preventDefault(), create())} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.5 }} onKeyDown={(e) => e.stopPropagation()}>
               <RiAddLine size={20} />
               <InputBase value={name} onChange={(e) => setName(e.target.value)} placeholder="Новый плейлист" inputProps={{ "aria-label": "Название нового плейлиста" }} sx={{ flex: 1, fontSize: 14, px: 1, borderRadius: 1, bgcolor: alpha("#fff", 0.06) }} />
            </Box>
         </Menu>
      </>
   );
}
