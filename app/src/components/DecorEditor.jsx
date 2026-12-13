/*
 * Выбор оформления из Telegram (lib/decor.js): лого + фон из 2–5 штук, ЧБ или цветной узор.
 *   DecorEditor  — ячейки «Лого» и «Фон 1–5», переключатель узора, библиотека с фильтрами (клик — в выбранную ячейку)
 *   DecorDialog  — то же в окне (свои подборки в «Моё», фон аукциона)
 * Библиотека — public/tg/emoji.json (lib/watching.js → useTgEmoji). Пополняется в менеджере /app/decor (npm start).
 *
 * Размеры — переменные в src/custom.css: --z-decor-pick (клетка библиотеки, 120px), --z-decor-slot-logo (ячейка
 * «Лого»), --z-decor-slot (ячейки «Фон»), --z-decor-library-height (высота списка). Классы — z-decor-editor…, z-decor-pick…
 */
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha } from "@mui/material/styles";
import { Btn, IconBtn, Segmented, Field, TgMedia, color, radius } from "../kit";
import { cx } from "../kit/tokens.js";
import { useTgEmoji } from "../lib/watching.js";
import { useTgMap } from "../kit/decor.jsx";
import { RiCloseLine, RiAddLine, RiSearchLine } from "../lib/icons.js";

const KINDS = [
   { value: "all", label: "Всё" },
   { value: "emoji", label: "Эмодзи" },
   { value: "sticker", label: "Стикеры" },
   { value: "gif", label: "Гифки" },
   { value: "image", label: "Картинки" },
];
const PAGE = 240;
const MAX_BG = 5;

// Откуда штука: «Переслано боту», набор, «Каналы»
const groupOf = (item) => (item.via === "bot" ? "bot" : item.set ? "set:" + item.set : "channels");

export function useLibraryGroups(items) {
   return useMemo(() => {
      const groups = new Map();
      for (const item of items || []) {
         const key = groupOf(item);
         if (!groups.has(key)) groups.set(key, { key, label: key === "bot" ? "Переслано боту" : key === "channels" ? "Из каналов" : item.setTitle || item.set, count: 0 });
         groups.get(key).count++;
      }
      // Сначала пересланное боту, потом наборы, каналы в конце
      const rank = (g) => (g.key === "bot" ? 0 : g.key === "channels" ? 2 : 1);
      return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, "ru"));
   }, [items]);
}

export const emptyDecor = { logo: "", bg: [] };
const clean = (next) => {
   const logo = next.logo || "";
   const bg = (next.bg || []).filter(Boolean).slice(0, MAX_BG);
   return logo || bg.length ? { ...(logo ? { logo } : {}), ...(bg.length ? { bg } : {}), ...(next.tint === "color" ? { tint: "color" } : {}) } : null;
};

/*
 * value — Decor или null, onChange(next | null). preview(value) — что показать над ячейками.
 * libraryNote — что написать, когда библиотека пустая.
 */
export default function DecorEditor({ value, onChange, preview, libraryNote, sx }) {
   const current = value || emptyDecor;
   const bg = current.bg || [];
   const map = useTgMap();
   const firstSlot = !current.logo ? "logo" : bg.length < MAX_BG ? bg.length : "logo";
   const [slot, setSlot] = useState(firstSlot);
   const active = slot === "logo" || slot <= bg.length ? slot : bg.length;

   const put = (id) => {
      if (active === "logo") {
         const next = clean({ ...current, logo: id });
         onChange(next);
         setSlot(bg.length < MAX_BG ? bg.length : "logo");
      } else {
         const list = bg.slice();
         const at = Math.min(active, list.length);
         list[at] = id;
         onChange(clean({ ...current, bg: list }));
         setSlot(list.length < MAX_BG ? list.length : at);
      }
   };
   const remove = (which) => {
      if (which === "logo") onChange(clean({ ...current, logo: "" }));
      else onChange(clean({ ...current, bg: bg.filter((_, i) => i !== which) }));
      setSlot(which);
   };

   const slots = ["logo", ...bg.map((_, i) => i), ...(bg.length < MAX_BG ? [bg.length] : [])];

   return (
      <Stack className="z-decor-editor" sx={{ gap: 2, minWidth: 0, ...sx }}>
         {preview && <Box className="z-decor-editor__preview">{preview(value)}</Box>}
         <Stack direction="row" className="z-decor-editor__slots" sx={{ gap: 1.25, flexWrap: "wrap", alignItems: "flex-start" }}>
            {slots.map((which) => {
               const id = which === "logo" ? current.logo : bg[which];
               const item = id ? map.get(id) : null;
               const on = active === which;
               const size = which === "logo" ? "var(--z-decor-slot-logo, 120px)" : "var(--z-decor-slot, 88px)";
               return (
                  <Stack key={which} className={cx("z-decor-slot", which === "logo" ? "z-decor-slot--logo" : "z-decor-slot--bg", on && "z-decor-slot--active", id && "z-decor-slot--filled")} sx={{ alignItems: "center", gap: 0.5, width: size }}>
                     <Box sx={{ position: "relative" }}>
                        <ButtonBase
                           onClick={() => setSlot(which)}
                           aria-pressed={on}
                           aria-label={which === "logo" ? "Лого" : `Фон ${which + 1}`}
                           className="z-decor-slot__button"
                           sx={{
                              width: size,
                              aspectRatio: "1 / 1",
                              borderRadius: `${radius.sm}`,
                              border: `1px ${id ? "solid" : "dashed"} ${on ? "#fff" : alpha("#fff", 0.22)}`,
                              outline: on ? "2px solid #fff" : "none",
                              outlineOffset: 1,
                              bgcolor: alpha("#fff", 0.04),
                              color: color.muted,
                              p: 0.75,
                           }}
                        >
                           {id ? <TgMedia item={item} still={which !== "logo"} sx={{ width: 1, height: 1 }} /> : <RiAddLine size={20} />}
                        </ButtonBase>
                        {id && (
                           <ButtonBase
                              aria-label="Убрать"
                              onClick={() => remove(which)}
                              className="z-decor-slot__remove"
                              sx={{ position: "absolute", top: -6, right: -6, width: 20, height: 20, borderRadius: "50%", bgcolor: "#fff", color: "#000", "&:hover": { bgcolor: "#ddd" } }}
                           >
                              <RiCloseLine size={14} />
                           </ButtonBase>
                        )}
                     </Box>
                     <Typography className="z-decor-slot__label" sx={{ fontSize: 12, color: on ? "#fff" : color.muted, fontWeight: on ? 600 : 400 }}>{which === "logo" ? "Лого" : `Фон ${which + 1}`}</Typography>
                  </Stack>
               );
            })}
         </Stack>
         <Stack direction="row" className="z-decor-editor__tint" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <Typography sx={{ fontSize: 13, color: color.muted }}>Узор</Typography>
            <Segmented
               size="sm"
               value={current.tint === "color" ? "color" : "mono"}
               onChange={(tint) => value && onChange(clean({ ...current, tint }))}
               options={[
                  { value: "mono", label: "ЧБ" },
                  { value: "color", label: "Цветной" },
               ]}
            />
            {value && (
               <Btn size="sm" tone="ghost" onClick={() => (onChange(null), setSlot("logo"))}>
                  Очистить
               </Btn>
            )}
         </Stack>
         <Typography className="z-decor-editor__hint" sx={{ fontSize: 12.5, color: color.muted, mt: -1 }}>
            {active === "logo" ? "Выбери лого" : `Выбери картинку для фона ${active + 1}`} — нажми на штуку ниже. Фон — от 2 до 5 штук, они идут кольцами вокруг лого. Анимированные стикеры .tgs показываются картинкой.
         </Typography>
         <Library onPick={put} used={current} note={libraryNote} />
      </Stack>
   );
}

// Библиотека: фильтр по виду, по набору, поиск по эмодзи и названию набора
export function Library({ onPick, used, note, onForget, height = "var(--z-decor-library-height, 520px)" }) {
   const items = useTgEmoji();
   const groups = useLibraryGroups(items);
   const [kind, setKind] = useState("all");
   const [group, setGroup] = useState("");
   const [query, setQuery] = useState("");
   const [limit, setLimit] = useState(PAGE);
   const counts = useMemo(() => {
      const c = { all: (items || []).length };
      for (const item of items || []) c[item.kind] = (c[item.kind] || 0) + 1;
      return c;
   }, [items]);
   const list = useMemo(() => {
      const q = query.trim().toLowerCase();
      return (items || []).filter(
         (item) =>
            (kind === "all" || item.kind === kind) &&
            (!group || groupOf(item) === group) &&
            (!q || (item.emoji && item.emoji.includes(q)) || String(item.setTitle || "").toLowerCase().includes(q) || String(item.set || "").toLowerCase().includes(q))
      );
   }, [items, kind, group, query]);
   const bgIndex = (id) => (used && used.bg ? used.bg.indexOf(id) : -1);

   if (items === null) return <Typography className="z-decor-library z-decor-library--loading" sx={{ color: color.muted, fontSize: 14 }}>Загружаю библиотеку…</Typography>;
   if (!items.length) return <Typography className="z-decor-library z-decor-library--empty" sx={{ color: color.muted, fontSize: 14 }}>{note || "Библиотека пустая."}</Typography>;

   return (
      <Stack className="z-decor-library" sx={{ gap: 1.25, minWidth: 0 }}>
         <Stack direction="row" className="z-decor-library__filters" sx={{ gap: 1, flexWrap: "wrap", alignItems: "center" }}>
            <Box sx={{ overflowX: "auto", maxWidth: 1, scrollbarWidth: "none" }}>
               <Segmented size="sm" value={kind} onChange={(v) => (setKind(v), setLimit(PAGE))} options={KINDS.filter((k) => k.value === "all" || counts[k.value]).map((k) => ({ ...k, count: counts[k.value] || 0 }))} sx={{ maxWidth: "none", minWidth: "max-content" }} />
            </Box>
            <Box sx={{ position: "relative", flex: "1 1 160px", minWidth: 140, maxWidth: 260 }}>
               <Box sx={{ position: "absolute", left: 10, top: 8, color: color.muted, pointerEvents: "none", display: "flex" }}>
                  <RiSearchLine size={16} />
               </Box>
               <Field size="sm" value={query} onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))} placeholder="😎 или набор" inputProps={{ "aria-label": "Поиск по эмодзи и наборам" }} sx={{ width: 1, height: 32, pl: 4, fontSize: 14 }} />
            </Box>
         </Stack>
         {groups.length > 1 && (
            <Stack direction="row" className="z-decor-library__groups" sx={{ gap: 0.75, overflowX: "auto", pb: 0.5, scrollbarWidth: "thin" }}>
               {[{ key: "", label: "Все", count: items.length }, ...groups].map((g) => (
                  <Btn key={g.key || "all"} size="sm" tone={group === g.key ? "accent" : "soft"} onClick={() => (setGroup(g.key), setLimit(PAGE))} sx={{ flex: "none", borderRadius: "var(--r-sm)" }}>
                     {g.label}
                     <Box component="span" sx={{ ml: 0.75, opacity: 0.6, fontWeight: 500 }}>
                        {g.count}
                     </Box>
                  </Btn>
               ))}
            </Stack>
         )}
         <Box className="z-decor-library__list" sx={{ maxHeight: height, overflowY: "auto", pr: 0.5, scrollbarWidth: "thin" }}>
            {/* Размер клетки — переменная --z-decor-pick (src/custom.css) */}
            <Box className="z-decor-library__grid" sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(var(--z-decor-pick, 120px), 100%), 1fr))", gap: 1 }}>
               {list.slice(0, limit).map((item) => {
                  const id = "tg:" + item.id;
                  const isLogo = used && used.logo === id;
                  const at = bgIndex(id);
                  return (
                     <Box key={item.id} className={cx("z-decor-pick", (isLogo || at >= 0) && "z-decor-pick--used", `z-decor-pick--${item.kind}`)} sx={{ position: "relative", "&:hover .forget": { opacity: 1 } }}>
                        <ButtonBase
                           onClick={() => onPick && onPick(id)}
                           className="z-decor-pick__button"
                           title={[item.emoji, item.setTitle || (item.via === "bot" ? "переслано боту" : item.from), item.kind === "gif" ? "гифка" : ""].filter(Boolean).join(" · ")}
                           sx={{
                              width: 1,
                              aspectRatio: "1 / 1",
                              p: 1,
                              borderRadius: `${radius.sm}`,
                              bgcolor: isLogo || at >= 0 ? alpha("#fff", 0.14) : alpha("#fff", 0.03),
                              outline: isLogo || at >= 0 ? "2px solid #fff" : "none",
                              outlineOffset: -2,
                              "&:hover": { bgcolor: alpha("#fff", 0.1) },
                           }}
                        >
                           <TgMedia item={item} still className="z-decor-pick__media" sx={{ width: 1, height: 1 }} loading="lazy" />
                        </ButtonBase>
                        {(isLogo || at >= 0) && (
                           <Box className="z-decor-pick__badge" sx={{ position: "absolute", left: 4, top: 4, px: 0.5, height: 18, minWidth: 18, borderRadius: "2px", bgcolor: "#fff", color: "#000", fontSize: 10, fontWeight: 800, display: "grid", placeItems: "center", pointerEvents: "none" }}>{isLogo ? "Л" : at + 1}</Box>
                        )}
                        {onForget && (
                           <ButtonBase className="forget z-decor-pick__forget" aria-label="Убрать из библиотеки" onClick={() => onForget(item)} sx={{ position: "absolute", top: -4, right: -4, width: 18, height: 18, borderRadius: "50%", bgcolor: "#fff", color: "#000", opacity: 0, transition: "opacity .15s", "@media (hover: none)": { opacity: 1 } }}>
                              <RiCloseLine size={12} />
                           </ButtonBase>
                        )}
                     </Box>
                  );
               })}
            </Box>
            {list.length > limit && (
               <Btn size="sm" tone="soft" onClick={() => setLimit(limit + PAGE)} className="z-decor-library__more" sx={{ mt: 1.25 }}>
                  Ещё {Math.min(PAGE, list.length - limit)} из {list.length - limit}
               </Btn>
            )}
            {!list.length && <Typography sx={{ color: color.muted, fontSize: 14, py: 2 }}>Ничего не нашлось.</Typography>}
         </Box>
      </Stack>
   );
}

// Окно с выбором (свои подборки, фон аукциона)
export function DecorDialog({ open, title = "Лого и узор из Telegram", value, onChange, onClose, preview }) {
   const mobile = useMediaQuery("(max-width:600px)");
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={mobile} scroll="paper" className="z-decor-dialog" slotProps={{ paper: { className: "z-decor-dialog__paper", sx: { bgcolor: color.elevated, border: `1px solid ${color.border}` } } }}>
         <Stack direction="row" sx={{ alignItems: "center", px: 2.5, py: 1.5, borderBottom: `1px solid ${color.border}` }}>
            <Typography sx={{ flex: 1, fontSize: 18, fontWeight: 700 }}>{title}</Typography>
            <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
               <RiCloseLine size={22} />
            </IconBtn>
         </Stack>
         <Box sx={{ p: 2.5, overflowY: "auto" }}>
            <DecorEditor value={value} onChange={onChange} preview={preview} libraryNote="Библиотека пока пустая: эмодзи, стикеры и гифки добавляются в менеджере оформления сайта." />
         </Box>
         <Stack direction="row" sx={{ justifyContent: "flex-end", px: 2.5, py: 1.5, borderTop: `1px solid ${color.border}` }}>
            <Btn tone="accent" onClick={onClose}>
               Готово
            </Btn>
         </Stack>
      </Dialog>
   );
}
