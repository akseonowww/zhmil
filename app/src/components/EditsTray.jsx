/*
 * Правки, которые ещё не дошли до Google Таблицы, — рядом с поиском: значок с красным числом.
 * Нажал — список: что за тайтл, какая строка таблицы и что поменять («С: — → 6:40:40», «Ж: 7 → 8»).
 * Всё одним сообщением: скопировать, сохранить файлом (.txt) или отправить в Telegram (выбираешь чат сам).
 * Правки ставятся звёздами на весь экран, в «✎ Править» и в Базе (lib/edits.js). Нет правок — значка нет.
 */
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { useEdits, dropEdit, COLUMNS } from "../lib/edits.js";
import { color } from "../kit";
import { RiEditLine, RiCloseLine, RiFileCopyLine, RiDownload2Line, RiTelegramFill, RiDeleteBin6Line, RiCheckLine } from "../lib/icons.js";

const TG_LIMIT = 3800; // Telegram режет длинные сообщения (~4096 символов)

// Одна правка → { title, where, changes: ["С: — → 6:40:40"] }
export function describeEdit(e, data) {
   const titleName = (e.identity && e.identity.name) || e.name || (data && e.key && data.titleByKey.get(e.key) && data.titleByKey.get(e.key).title) || e.key || "без названия";
   const date = (e.identity && e.identity.date) || "";
   const rec = e.s || (e.identity && e.identity.rec) || e.rec || "";
   const where = [e.row ? `строка ${e.row}` : "новая строка", rec && `запись ${rec}`, date].filter(Boolean).join(" · ");
   const changes = Object.entries(e.values || {}).map(([k, v]) => {
      const before = e.base && e.base[k] != null && String(e.base[k]) !== "" ? String(e.base[k]) : "—";
      const after = String(v ?? "") !== "" ? String(v) : "пусто";
      return `${COLUMNS[k] || k}: ${before} → ${after}`;
   });
   return { title: titleName, where, changes };
}

export function editsMessage(list, data, site = "Жмилевский.РФ") {
   const lines = [`✏️ Правки для ${site} — ${list.length}`, ""];
   list.forEach(([, e], i) => {
      const d = describeEdit(e, data);
      lines.push(`${i + 1}. «${d.title}» — ${d.where}`);
      d.changes.forEach((c) => lines.push(`   ${c}`));
   });
   return lines.join("\n");
}

export default function EditsTray({ data, streamer, sx }) {
   const edits = useEdits();
   const [open, setOpen] = useState(false);
   const [copied, setCopied] = useState(false);
   const [clearing, setClearing] = useState(false);
   const list = useMemo(() => Object.entries(edits.items).filter(([, e]) => !e.sentAt && Object.keys(e.values || {}).length), [edits]);
   const site = (streamer && (streamer.site || streamer.name)) || "Жмилевский.РФ";
   const text = useMemo(() => editsMessage(list, data, site), [list, data, site]);
   if (!list.length && !open) return null;

   const copy = async () => {
      try {
         await navigator.clipboard.writeText(text);
      } catch {
         const area = document.createElement("textarea");
         area.value = text;
         document.body.appendChild(area);
         area.select();
         document.execCommand("copy");
         area.remove();
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
   };
   const save = () => {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `pravki-${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
   };
   const tooLong = text.length > TG_LIMIT;
   const tgHref = `https://t.me/share/url?url=${encodeURIComponent(window.location.origin + window.location.pathname)}&text=${encodeURIComponent(tooLong ? text.slice(0, TG_LIMIT) + "\n…" : text)}`;
   const clearAll = () => {
      if (!clearing) return setClearing(true);
      list.forEach(([id]) => dropEdit(id));
      setClearing(false);
      setOpen(false);
   };

   return (
      <>
         <Tooltip title={`Правки: ${list.length} — скопировать, сохранить или отправить в Telegram`}>
            <IconButton aria-label={`Правки: ${list.length}`} onClick={() => setOpen(true)} sx={{ position: "relative", width: 40, height: 40, color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.1) }, ...sx }}>
               <RiEditLine size={20} />
               <Box
                  component="span"
                  sx={{ position: "absolute", top: 3, right: 1, minWidth: 18, height: 18, px: "5px", borderRadius: "2px", bgcolor: "#ff3b30", color: "#fff", fontSize: 11, fontWeight: 800, lineHeight: "18px", textAlign: "center", boxShadow: "0 0 0 2px var(--md-sys-color-background)" }}
               >
                  {list.length}
               </Box>
            </IconButton>
         </Tooltip>
         <Dialog
            open={open}
            onClose={() => (setOpen(false), setClearing(false))}
            fullWidth
            maxWidth="sm"
            slotProps={{ paper: { sx: { bgcolor: color.elevated, backgroundImage: "none", border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-xl)" } } }}
         >
            <Stack direction="row" sx={{ alignItems: "center", px: 2.5, pt: 2, pb: 1 }}>
               <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Правки · {list.length}</Typography>
                  <Typography sx={{ color: "text.secondary", fontSize: 13 }}>Ещё не в Google Таблице — отправь одним сообщением</Typography>
               </Box>
               <IconButton aria-label="Закрыть" onClick={() => setOpen(false)}>
                  <RiCloseLine size={22} />
               </IconButton>
            </Stack>
            <Stack sx={{ px: 1.5, pb: 1, gap: 0.5, maxHeight: "50vh", overflowY: "auto" }}>
               {!list.length && <Typography sx={{ px: 1, py: 2, color: "text.secondary" }}>Правок нет.</Typography>}
               {list.map(([id, e], i) => {
                  const d = describeEdit(e, data);
                  return (
                     <Stack key={id} direction="row" sx={{ gap: 1.5, p: 1, borderRadius: "var(--r-md)", "&:hover": { bgcolor: alpha("#fff", 0.04) }, "&:hover .edit-drop": { opacity: 1 } }}>
                        <Box sx={{ flex: "none", width: 24, color: "text.secondary", fontVariantNumeric: "tabular-nums", pt: 0.25 }}>{i + 1}.</Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                           <Typography sx={{ fontWeight: 700, fontSize: 15 }}>«{d.title}»</Typography>
                           <Typography sx={{ color: "text.secondary", fontSize: 12 }}>{d.where}</Typography>
                           {d.changes.map((c) => (
                              <Typography key={c} sx={{ fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
                                 {c}
                              </Typography>
                           ))}
                        </Box>
                        <Tooltip title="Убрать правку">
                           <IconButton className="edit-drop" aria-label="Убрать правку" onClick={() => dropEdit(id)} sx={{ alignSelf: "flex-start", width: 32, height: 32, opacity: 0.4 }}>
                              <RiCloseLine size={18} />
                           </IconButton>
                        </Tooltip>
                     </Stack>
                  );
               })}
            </Stack>
            {tooLong && <Typography sx={{ px: 2.5, pb: 1, fontSize: 12, color: "#ffc24d" }}>Длинно для одного сообщения Telegram — отправь файлом (Сохранить) или скопируй.</Typography>}
            <Stack direction="row" sx={{ px: 2, pb: 2, pt: 1, gap: 1, flexWrap: "wrap", alignItems: "center" }}>
               <Button variant="contained" startIcon={copied ? <RiCheckLine size={18} /> : <RiFileCopyLine size={18} />} onClick={copy} disabled={!list.length}>
                  {copied ? "Скопировано" : "Скопировать"}
               </Button>
               <Button startIcon={<RiTelegramFill size={18} />} href={tgHref} target="_blank" rel="noopener" disabled={!list.length} sx={{ bgcolor: alpha("#2AABEE", 0.16), color: "#6cc6f2", "&:hover": { bgcolor: alpha("#2AABEE", 0.26) } }}>
                  В Telegram
               </Button>
               <Button startIcon={<RiDownload2Line size={18} />} onClick={save} disabled={!list.length} sx={{ bgcolor: alpha("#fff", 0.08), color: "#fff" }}>
                  Сохранить .txt
               </Button>
               <Button startIcon={<RiDeleteBin6Line size={18} />} onClick={clearAll} disabled={!list.length} sx={{ ml: "auto", color: clearing ? "#ff6b6b" : alpha("#fff", 0.6) }}>
                  {clearing ? "Точно очистить?" : "Очистить"}
               </Button>
            </Stack>
         </Dialog>
      </>
   );
}
