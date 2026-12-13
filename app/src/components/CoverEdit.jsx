/*
 * Свои подборки — плейлисты, франшизы, хронологии: обложка и фоновая шапка.
 *   CoverFields      — две картинки: ссылка или файл с компьютера (файл ужимается и хранится в браузере)
 *   CollectionDialog — название, вид (плейлист / франшиза), обложка, шапка, лого и узор из Telegram, удалить
 *   CollectionHead   — шапка подборки в «Моё»: фон-шапка (или узор), обложка (или лого), название, сколько, ✎
 *   Лого и узор (list.decor, формат — lib/decor.js) встают туда, где нет своей картинки: лого — вместо обложки,
 *   узор — вместо фоновой шапки.
 */
import { useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import InputBase from "@mui/material/InputBase";
import { alpha } from "@mui/material/styles";
import { Segmented, Btn, TgMedia, DecorPattern, useTgMap, color } from "../kit";
import { DecorDialog } from "./DecorEditor.jsx";
import { hasDecor } from "../lib/decor.js";
import { updateList, removeList } from "../lib/store.js";
import { RiImageAddLine, RiCloseLine, RiPencilLine, RiDeleteBin6Line, RiStackLine, RiPlayList2Line } from "../lib/icons.js";

export const KINDS = [
   { value: "playlist", label: "Плейлист" },
   { value: "franchise", label: "Франшиза" },
];

// Картинка с компьютера → JPEG не больше max пикселей по длинной стороне (чтобы влезло в хранилище браузера)
export function readImage(file, max = 1280) {
   return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
         const img = new Image();
         img.onerror = reject;
         img.onload = () => {
            const k = Math.min(1, max / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * k);
            canvas.height = Math.round(img.height * k);
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
         };
         img.src = reader.result;
      };
      reader.readAsDataURL(file);
   });
}

// Одна картинка: превью, ссылка, «Файл…», убрать
function ImageField({ label, note, value, onChange, ratio, max }) {
   return (
      <Box>
         <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>
            {label} <Box component="span" sx={{ color: color.muted, fontWeight: 400 }}>{note}</Box>
         </Typography>
         <Stack direction="row" sx={{ gap: 1, alignItems: "stretch" }}>
            <Box sx={{ width: ratio === "wide" ? 140 : 56, flex: "none", aspectRatio: ratio === "wide" ? "16 / 7" : "2 / 3", borderRadius: "var(--r-sm)", overflow: "hidden", bgcolor: color.cover, display: "grid", placeItems: "center", color: color.muted }}>
               {value ? <Box component="img" src={value} alt="" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} /> : <RiImageAddLine size={20} />}
            </Box>
            <Stack sx={{ flex: 1, minWidth: 0, gap: 0.75 }}>
               <InputBase
                  value={value && value.startsWith("data:") ? "файл с компьютера" : value || ""}
                  readOnly={Boolean(value && value.startsWith("data:"))}
                  onChange={(e) => onChange(e.target.value.trim())}
                  placeholder="ссылка на картинку https://…"
                  sx={{ height: 36, px: 1.25, fontSize: 14, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.05), border: `1px solid ${alpha("#fff", 0.12)}` }}
               />
               <Stack direction="row" sx={{ gap: 0.75 }}>
                  <Button component="label" size="small" sx={{ height: 30, px: 1.25, fontSize: 13, color: "#fff", bgcolor: alpha("#fff", 0.08), "&:hover": { bgcolor: alpha("#fff", 0.14) } }}>
                     Файл…
                     <input hidden type="file" accept="image/*" onChange={(e) => e.target.files[0] && readImage(e.target.files[0], max).then(onChange)} />
                  </Button>
                  {value && (
                     <Button size="small" onClick={() => onChange("")} sx={{ height: 30, px: 1.25, fontSize: 13, color: color.muted }}>
                        Убрать
                     </Button>
                  )}
               </Stack>
            </Stack>
         </Stack>
      </Box>
   );
}

export function CoverFields({ cover, banner, onChange }) {
   return (
      <Stack sx={{ gap: 1.5 }}>
         <ImageField label="Обложка" note="— на плитке, как постер" value={cover} ratio="poster" max={600} onChange={(v) => onChange({ cover: v })} />
         <ImageField label="Фоновая шапка" note="— широкая картинка сверху" value={banner} ratio="wide" max={1600} onChange={(v) => onChange({ banner: v })} />
      </Stack>
   );
}

// Лого и узор из Telegram: превью, «Выбрать…» (окно с библиотекой), «Убрать»
function DecorField({ list, onChange }) {
   const [open, setOpen] = useState(false);
   const decor = hasDecor(list.decor) ? list.decor : null;
   const map = useTgMap(decor ? [decor.logo] : []);
   const logo = decor && decor.logo ? map.get(decor.logo) : null;
   return (
      <Box>
         <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>
            Лого и узор из Telegram <Box component="span" sx={{ color: color.muted, fontWeight: 400 }}>— вместо обложки и шапки, если их нет</Box>
         </Typography>
         <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
            <DecorPattern decor={decor} logo={0.5} logoMin={12} item={0.5} rings={3} sx={{ width: 56, height: 56, flex: "none", borderRadius: "var(--r-sm)", bgcolor: color.cover, display: "grid", placeItems: "center", color: color.muted }}>
               {!logo && !decor && <RiImageAddLine size={20} />}
            </DecorPattern>
            <Btn size="sm" tone="soft" onClick={() => setOpen(true)}>
               {decor ? "Поменять…" : "Выбрать…"}
            </Btn>
            {decor && (
               <Button size="small" onClick={() => onChange(null)} sx={{ height: 30, px: 1.25, fontSize: 13, color: color.muted }}>
                  Убрать
               </Button>
            )}
         </Stack>
         <DecorDialog open={open} value={decor} onChange={onChange} onClose={() => setOpen(false)} preview={(value) => <CollectionHead list={{ ...list, decor: value }} count={list.items ? list.items.length : 0} />} />
      </Box>
   );
}

// Правка своего плейлиста или франшизы
export function CollectionDialog({ list, onClose }) {
   const [name, setName] = useState(list ? list.name : "");
   if (!list) return null;
   const patch = (change) => updateList(list.id, (l) => ({ ...l, ...change }));
   const later = list.id === "later";
   return (
      <Dialog open onClose={onClose} fullWidth maxWidth="xs" slotProps={{ paper: { sx: { bgcolor: color.elevated, border: `1px solid ${color.border}` } } }}>
         <Stack sx={{ p: 2.5, gap: 2 }}>
            <Stack direction="row" sx={{ alignItems: "center" }}>
               <Typography sx={{ flex: 1, fontSize: 18, fontWeight: 700 }}>Подборка</Typography>
               <IconButton aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconButton>
            </Stack>
            {!later && (
               <InputBase
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => patch({ name: name.trim() || list.name })}
                  placeholder="Название"
                  inputProps={{ "aria-label": "Название" }}
                  sx={{ height: 44, px: 1.5, fontSize: 17, fontWeight: 600, borderRadius: "var(--r-xs)", bgcolor: alpha("#fff", 0.05), border: `1px solid ${alpha("#fff", 0.12)}` }}
               />
            )}
            {!later && <Segmented value={list.kind || "playlist"} onChange={(kind) => patch({ kind })} options={KINDS} />}
            <CoverFields cover={list.cover} banner={list.banner} onChange={patch} />
            <DecorField list={list} onChange={(decor) => patch({ decor: decor || null })} />
            {!later && (
               <Button
                  startIcon={<RiDeleteBin6Line size={18} />}
                  onClick={() => {
                     removeList(list.id);
                     onClose();
                  }}
                  sx={{ alignSelf: "flex-start", color: "#ff8080" }}
               >
                  Удалить подборку
               </Button>
            )}
         </Stack>
      </Dialog>
   );
}

// Шапка подборки: фон — шапка (или узор из Telegram, или размытая обложка), слева обложка (или лого), название, «Франшиза · 12», ✎
export function CollectionHead({ list, count, onEdit }) {
   const franchise = list.kind === "franchise";
   const decor = hasDecor(list.decor) ? list.decor : null;
   const bg = list.banner || (!decor && list.cover);
   const slot = useRef(null);
   const map = useTgMap(decor ? [decor.logo] : []);
   const logo = decor && decor.logo && !list.cover ? map.get(decor.logo) : null;
   const edit = onEdit && (
      <ButtonBase aria-label="Обложка, шапка, название" onClick={onEdit} sx={{ width: 40, height: 40, flex: "none", borderRadius: "var(--r-btn)", bgcolor: alpha("#000", 0.5), color: "#fff", backdropFilter: "blur(8px)", "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
         <RiPencilLine size={20} />
      </ButtonBase>
   );
   if (!bg && !decor) {
      return (
         <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: "var(--page-pad)", mb: 1.5 }}>
            {franchise ? <RiStackLine size={20} /> : <RiPlayList2Line size={20} />}
            <Typography component="h2" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700 }}>
               {list.name}
            </Typography>
            <Typography sx={{ color: color.muted, fontSize: 15 }}>{count}</Typography>
            {onEdit && (
               <IconButton aria-label="Обложка, шапка, название" onClick={onEdit} size="small" sx={{ ml: 0.5, color: color.muted }}>
                  <RiPencilLine size={18} />
               </IconButton>
            )}
         </Stack>
      );
   }
   return (
      <Box sx={{ position: "relative", mx: "var(--page-pad)", mb: 1.5, height: { xs: 150, md: 200 }, borderRadius: "var(--r-md)", overflow: "hidden", bgcolor: color.cover }}>
         {bg && <Box aria-hidden component="img" src={bg} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", filter: list.banner ? "none" : "blur(24px) brightness(.6)", transform: list.banner ? "none" : "scale(1.2)" }} />}
         {!list.banner && decor && <DecorPattern decor={decor} anchor={slot} showLogo={false} item={0.34} shrink={0.9} halo={0.3} sx={{ position: "absolute", inset: 0 }} />}
         {bg && <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(0,0,0,.8) 0%, rgba(0,0,0,.35) 55%, rgba(0,0,0,0) 100%)" }} />}
         <Stack direction="row" sx={{ position: "relative", height: 1, alignItems: "flex-end", gap: 2, p: { xs: 1.5, md: 2.5 }, textShadow: decor ? "0 1px 12px #000" : "none" }}>
            {list.cover ? (
               <Box ref={slot} component="img" src={list.cover} alt="" referrerPolicy="no-referrer" sx={{ height: { xs: 110, md: 150 }, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "var(--r-sm)", boxShadow: "0 8px 24px rgba(0,0,0,.5)" }} />
            ) : (
               decor && (
                  <Box ref={slot} sx={{ height: { xs: 96, md: 132 }, aspectRatio: "1 / 1", flex: "none", alignSelf: "center", display: "grid", placeItems: "center" }}>
                     {logo && <TgMedia item={logo} fit="cover" sx={{ width: 1, height: 1 }} />}
                  </Box>
               )
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
               <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: alpha("#fff", 0.75) }}>
                  {franchise ? "Моя франшиза" : "Мой плейлист"} · {count}
               </Typography>
               <Typography component="h2" className="clamp-2" sx={{ fontSize: { xs: 24, md: 34 }, fontWeight: 800, lineHeight: 1.1 }}>
                  {list.name}
               </Typography>
            </Box>
            {edit}
         </Stack>
      </Box>
   );
}
