/*
 * Лоты аукциона.
 *   Лот — во всю ширину колонки: номер места (пиксельная цифра на плашке: у первых трёх — металл места),
 *   постер (если лот нашёлся в каталоге или привязан к Кинопоиску), название (правится прямо тут, длинное
 *   переносится), сумма, справа от неё доля в %, «+ ₽». Доля видна и заливкой строки (на её % ширины), и полосой снизу.
 *   «Где смотреть / ссылка» и ✕ — появляются при наведении (место под них занято всегда — строка
 *   не меняет размер); на телефоне, где наведения нет, видны всегда. Выкуп — в окне «Где смотреть».
 *   Большая сумма (4 445 555 554 ₽) не ломает строку — шрифт сам становится мельче.
 *   С постером строка получает его размытым тёмным фоном.
 *   Новый лот — строка «+» над всеми лотами: впиши название (подсказки из каталога), при желании сумму —
 *   Enter или уход из строки делает её лотом. Ещё пустые строки (их число — в настройках) — под лотами.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { Field, IconBtn, color, radius, font } from "../../kit";
import { matchTitles, findTitle, watchedLabel, formatSum, digitsOnly, parseSum, fitFont } from "./model.js";
import { RiAddLine, RiCloseLine, RiEyeFill, RiFilmLine, RiLinkM, RiAuctionLine } from "../../lib/icons.js";

// Металл первых трёх мест — градиентом, как медаль
const MEDALS = [
   "linear-gradient(145deg, #fff3b0 0%, #ffd84d 38%, #c99a06 100%)",
   "linear-gradient(145deg, #ffffff 0%, #d6d9de 40%, #8e949c 100%)",
   "linear-gradient(145deg, #ffd2a8 0%, #d9894a 42%, #8a4a1c 100%)",
];

export const PLACES = [color.gold, "#c0c0c0", "#cd7f32"];
const NUMBERS = { fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" };
const SUM_WIDTH = { xs: 96, md: 132 };
const SUM_MAX = { xs: 19, md: 24 };

// Колонки строки: одинаковые у лота и пустой строки — суммы стоят ровно друг под другом
// Доля в % — справа от суммы
const GRID = {
   gridTemplateColumns: { xs: "40px minmax(0,1fr) auto auto", md: "48px minmax(0,1fr) 140px 64px 118px 80px" },
   gridTemplateAreas: { xs: '"place name sum share" "place add add tools"', md: '"place name sum share add tools"' },
};
const BLANK_GRID = { ...GRID, gridTemplateAreas: { xs: '"place name sum share"', md: '"place name sum share add tools"' } };

// Шрифт суммы по её длине: всё влезает в колонку
const sumFont = (text) => ({ xs: `${fitFont(text + " ₽", SUM_WIDTH.xs, SUM_MAX.xs)}px`, md: `${fitFont(text + " ₽", SUM_WIDTH.md, SUM_MAX.md)}px` });

// Подсказки по названию из каталога: открыты, пока печатаешь; стрелки — выбрать, Esc — закрыть
export function useHints(titles, name) {
   const [open, setOpen] = useState(false);
   const [active, setActive] = useState(-1);
   const box = useRef(null);
   const hints = useMemo(() => matchTitles(titles, name), [titles, name]);

   useEffect(() => {
      if (!open) return;
      const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
      document.addEventListener("pointerdown", onDown);
      return () => document.removeEventListener("pointerdown", onDown);
   }, [open]);

   const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
      if (!hints.length) return;
      if (e.key === "ArrowDown") (e.preventDefault(), setOpen(true), setActive((a) => Math.min(hints.length - 1, a + 1)));
      if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(-1, a - 1)));
   };
   const reset = () => (setOpen(false), setActive(-1));
   return { box, open, setOpen, active, setActive, hints, onKeyDown, reset, shown: open && hints.length > 0, picked: open && active >= 0 ? hints[active] : null };
}

// Список подсказок: постер, название, год, «смотрели в …», «подробнее»
function HintList({ hint, onPick, onShowTitle, sx }) {
   return (
      <Box role="listbox" sx={{ position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 20, p: 0.75, borderRadius: `${radius.lg}`, bgcolor: alpha("#161618", 0.98), border: `1px solid ${color.border}`, boxShadow: "0 18px 40px rgba(0,0,0,.6)", ...sx }}>
         {hint.hints.map((t, i) => (
            <Stack
               key={t.key}
               role="option"
               aria-selected={i === hint.active}
               direction="row"
               onMouseDown={(e) => e.preventDefault()}
               onClick={() => onPick(t)}
               onMouseEnter={() => hint.setActive(i)}
               sx={{ alignItems: "center", gap: 1.25, p: 0.75, borderRadius: `${radius.md}`, cursor: "pointer", bgcolor: i === hint.active ? alpha("#fff", 0.08) : "transparent" }}
            >
               <Box sx={{ width: 36, flex: "none", aspectRatio: "2 / 3", borderRadius: "var(--r-xs)", overflow: "hidden", bgcolor: color.cover }}>
                  {t.poster && <Box component="img" src={t.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
               </Box>
               <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 15, lineHeight: 1.25 }}>{t.title}</Typography>
                  <Typography sx={{ color: color.muted, fontSize: 13 }}>{[t.year, watchedLabel(t)].filter(Boolean).join(" · ")}</Typography>
               </Box>
               <Box
                  component="button"
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                     e.stopPropagation();
                     onShowTitle(t);
                  }}
                  sx={{ border: 0, bgcolor: "transparent", color: color.gold, font: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 0.5 }}
               >
                  <RiEyeFill size={14} /> подробнее
               </Box>
            </Stack>
         ))}
      </Box>
   );
}

// Оболочка строки: рамка места, фон (постер — затемнённый), доля — заливкой и полосой снизу
function Shell({ place, poster, share = 0, blank = false, children, boxRef, sx }) {
   const accent = PLACES[place];
   const percent = Math.round(share * 1000) / 10;
   return (
      <Box
         ref={boxRef}
         sx={{
            position: "relative",
            display: "grid",
            ...(blank ? BLANK_GRID : GRID),
            alignItems: "center",
            columnGap: { xs: 1, md: 1.5 },
            rowGap: 0.75,
            minHeight: { xs: 60, md: 70 },
            py: 1,
            pl: { xs: 0.75, md: 1 },
            pr: { xs: 1, md: 1.25 },
            borderRadius: `${radius.md}`,
            border: `1px solid ${accent && !blank ? alpha(accent, 0.55) : "rgba(255, 255, 255, 0.08)"}`,
            bgcolor: blank ? alpha("#121215", 0.6) : "#121215",
            overflow: "hidden",
            transition: "border-color .2s, background-color .2s",
            "&:focus-within": blank ? { bgcolor: "#121215", borderColor: "rgba(255, 255, 255, 0.16)" } : undefined,
            ...sx,
         }}
      >
         {/* Постер лота — размытым тёмным фоном строки */}
         {poster && (
            <Box aria-hidden sx={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
               <Box component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", filter: "blur(18px) brightness(.32) saturate(1.2)", transform: "scale(1.25)" }} />
               <Box sx={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(0,0,0,.35), rgba(0,0,0,.6))" }} />
            </Box>
         )}
         {/* Доля от всех донатов: заливка на её ширину и яркая полоса снизу */}
         {!blank && percent > 0 && (
            <>
               <Box aria-hidden sx={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${percent}%`, bgcolor: alpha(accent || "#ffffff", accent ? 0.2 : 0.09), borderRight: `1px solid ${alpha(accent || "#ffffff", accent ? 0.45 : 0.18)}`, transition: "width .5s", pointerEvents: "none" }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, bottom: 0, height: 3, width: `${percent}%`, bgcolor: accent || alpha("#fff", 0.55), transition: "width .5s", pointerEvents: "none" }} />
            </>
         )}
         {children}
      </Box>
   );
}

/*
 * Номер места — пиксельная цифра (шрифт таймера) на плашке. Первые три — металл места градиентом (золото,
 * серебро, бронза) и маленькая корона у первого; дальше — тёмная плашка с рамкой. adding — строка нового лота: «+»
 */
function Place({ place, blank, adding = false }) {
   const medal = !blank && !adding && MEDALS[place];
   return (
      <Box
         aria-hidden={adding || undefined}
         sx={{
            gridArea: "place",
            position: "relative",
            alignSelf: "center",
            justifySelf: "center",
            width: { xs: 34, md: 40 },
            height: { xs: 34, md: 40 },
            display: "grid",
            placeItems: "center",
            borderRadius: "2px",
            background: medal || (adding ? "transparent" : "rgba(255, 255, 255, 0.04)"),
            border: medal ? "none" : `1px ${adding ? "dashed" : "solid"} rgba(255, 255, 255, ${adding ? 0.22 : 0.08})`,
            boxShadow: medal ? "inset 0 1px 0 rgba(255,255,255,.55), inset 0 -2px 0 rgba(0,0,0,.25)" : "none",
            color: medal ? "#141414" : alpha("#fff", blank || adding ? 0.4 : 0.85),
            fontFamily: font.mono,
            fontSize: { xs: 19, md: 23 },
            lineHeight: 1,
            pt: "2px",
            ...NUMBERS,
         }}
      >
         {adding ? <RiAddLine size={20} /> : place + 1}
         {/* Корона у первого места */}
         {medal && place === 0 && (
            <Box component="span" sx={{ position: "absolute", top: -7, left: "50%", transform: "translateX(-50%)", width: 14, height: 7, bgcolor: "#ffd84d", clipPath: "polygon(0 100%, 0 20%, 25% 65%, 50% 0, 75% 65%, 100% 20%, 100% 100%)" }} />
         )}
      </Box>
   );
}

// Доля в % — справа от суммы
function Share({ place, share }) {
   const accent = PLACES[place];
   const percent = Math.round(share * 1000) / 10;
   return (
      <Box
         component="span"
         title="Доля от всех донатов"
         sx={{ gridArea: "share", position: "relative", justifySelf: "end", alignSelf: "center", fontSize: { xs: 13, md: 15 }, fontWeight: 700, lineHeight: 1, color: accent || alpha("#fff", 0.7), whiteSpace: "nowrap", ...NUMBERS }}
      >
         {String(percent).replace(".", ",")}%
      </Box>
   );
}

const NAME_SX = { fontSize: { xs: 17, md: 21 }, fontWeight: 600, color: "#fff", p: 0, lineHeight: 1.25 };
const SUM_SX = { fontWeight: 700, color: "#fff", ...NUMBERS };

// Кнопки лота: видны при наведении (место занято всегда — ничего не прыгает); где наведения нет — видны всегда
const HOVER_TOOLS = {
   "@media (hover: hover)": {
      "& [data-tools]": { opacity: 0, pointerEvents: "none", transition: "opacity .15s" },
      "&:hover [data-tools], &:focus-within [data-tools]": { opacity: 1, pointerEvents: "auto" },
   },
};

export function LotRow({ lot, place, share, title, onTitle, onLink, onRename, onSum, onAdd, onRemove }) {
   const [plus, setPlus] = useState("");
   const poster = lot.poster || (title && title.poster) || null;
   const sumText = formatSum(lot.sum);
   return (
      <Box component="li" data-lot data-flip-id={lot.id} sx={HOVER_TOOLS}>
         <Shell place={place} poster={poster} share={share}>
            <Place place={place} />
            <Stack direction="row" sx={{ gridArea: "name", position: "relative", alignItems: "center", gap: { xs: 1, md: 1.5 }, minWidth: 0 }}>
               {poster && (
                  <Box
                     component="button"
                     type="button"
                     onClick={() => (title ? onTitle(title) : onLink())}
                     aria-label={`${lot.name} — подробнее`}
                     sx={{ width: { xs: 34, md: 42 }, flex: "none", aspectRatio: "2 / 3", p: 0, border: 0, borderRadius: "2px", overflow: "hidden", cursor: "pointer", bgcolor: color.cover, boxShadow: `0 0 0 1px ${alpha("#fff", 0.22)}, 0 6px 14px rgba(0,0,0,.55)` }}
                  >
                     <Box component="img" src={poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", display: "block" }} />
                  </Box>
               )}
               <Box sx={{ minWidth: 0, flex: 1 }}>
                  {/* Длинное название переносится, а не обрезается. Без своей подложки — фон у всей строки */}
                  <InputBase
                     defaultValue={lot.name}
                     key={lot.name}
                     onBlur={(e) => e.target.value !== lot.name && onRename(e.target.value)}
                     onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.target.blur())}
                     multiline
                     fullWidth
                     slotProps={{ input: { "aria-label": "Название лота" } }}
                     sx={{ ...NAME_SX, textShadow: poster ? "0 1px 8px rgba(0,0,0,.6)" : "none" }}
                  />
                  {(title || lot.url || lot.kp || lot.buyout > 0) && (
                     <Stack direction="row" sx={{ gap: 1.25, flexWrap: "wrap", mt: 0.25 }}>
                        {title && (
                           <Box component="button" type="button" onClick={() => onTitle(title)} sx={{ ...metaLink, color: color.gold }}>
                              <RiEyeFill size={13} />
                              {title.title !== lot.name ? `${title.title}${title.year ? ", " + title.year : ""} — ` : ""}
                              {watchedLabel(title)}
                           </Box>
                        )}
                        {(lot.url || lot.kp) && (
                           <Box component="button" type="button" onClick={onLink} sx={{ ...metaLink, color: alpha("#fff", 0.65) }}>
                              <RiLinkM size={13} />
                              {lot.url ? "своя ссылка" : `Кинопоиск${lot.year ? ", " + lot.year : ""}`}
                           </Box>
                        )}
                        {lot.buyout > 0 && (
                           <Box component="button" type="button" onClick={onLink} sx={{ ...metaLink, color: alpha("#fff", 0.65) }}>
                              <RiAuctionLine size={13} />
                              выкуп {formatSum(lot.buyout)} ₽
                           </Box>
                        )}
                     </Stack>
                  )}
               </Box>
            </Stack>
            <Stack sx={{ gridArea: "sum", position: "relative", alignItems: "flex-end", width: SUM_WIDTH }}>
               <Stack direction="row" sx={{ width: 1, alignItems: "baseline", justifyContent: "flex-end", gap: 0.5, fontSize: sumFont(sumText) }}>
                  <InputBase
                     defaultValue={sumText}
                     key={lot.sum}
                     onFocus={(e) => e.target.select()}
                     onInput={(e) => (e.target.value = e.target.value.replace(/[^\d\s ]/g, ""))}
                     onBlur={(e) => {
                        const value = digitsOnly(e.target.value);
                        const sum = value === "" || value === "0" ? 0 : parseSum(value);
                        if (sum !== null && sum !== lot.sum) onSum(sum);
                        else e.target.value = formatSum(lot.sum);
                     }}
                     onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
                     slotProps={{ input: { inputMode: "numeric", "aria-label": "Сумма лота" } }}
                     sx={{ ...SUM_SX, fontSize: "inherit", width: "auto", flex: 1, minWidth: 0, "& input": { textAlign: "right", p: 0, width: "100%" } }}
                  />
                  <Typography component="span" sx={{ color: alpha("#fff", 0.6), fontWeight: 600, fontSize: "0.75em" }}>
                     ₽
                  </Typography>
               </Stack>
            </Stack>
            <Share place={place} share={share} />
            <Box
               component="form"
               onSubmit={(e) => {
                  e.preventDefault();
                  const value = parseSum(plus);
                  if (value) onAdd(value);
                  setPlus("");
               }}
               sx={{ gridArea: "add", position: "relative", display: "flex", gap: 0.5, justifySelf: { xs: "start", md: "end" } }}
            >
               <Field size="sm" value={plus} onChange={(e) => setPlus(digitsOnly(e.target.value))} placeholder="+ ₽" inputProps={{ inputMode: "numeric", "aria-label": "Добавить сумму" }} sx={{ height: 36, fontSize: 15, width: 76, bgcolor: alpha("#000", 0.35) }} />
               <IconBtn size="sm" type="submit" aria-label="Добавить сумму" sx={{ width: 36, height: 36 }}>
                  <RiAddLine size={18} />
               </IconBtn>
            </Box>
            <Stack data-tools direction="row" sx={{ gridArea: "tools", position: "relative", gap: 0.25, justifySelf: "end", alignItems: "center" }}>
               <Tooltip title="Где смотреть, ссылка и выкуп лота" describeChild>
                  <IconBtn size="sm" tone="ghost" aria-label="Где смотреть и ссылка лота" onClick={onLink} sx={{ width: 36, height: 36 }}>
                     <RiFilmLine size={18} />
                  </IconBtn>
               </Tooltip>
               <Tooltip title="Удалить лот" describeChild>
                  <IconBtn size="sm" tone="ghost" aria-label="Удалить лот" onClick={onRemove} sx={{ width: 36, height: 36, color: alpha("#fff", 0.75), "&:hover": { color: "#ff6b6b", bgcolor: alpha(color.red, 0.12) } }}>
                     <RiCloseLine size={20} />
                  </IconBtn>
               </Tooltip>
            </Stack>
         </Shell>
      </Box>
   );
}

const metaLink = { display: "inline-flex", alignItems: "flex-start", "& svg": { flex: "none", mt: "2px" }, gap: 0.5, p: 0, border: 0, textAlign: "left", bgcolor: "transparent", font: "inherit", fontSize: 12.5, fontWeight: 600, cursor: "pointer", opacity: 0.95, "&:hover": { opacity: 1, textDecoration: "underline" } };

/*
 * Пустая строка на 0 ₽. Выглядит как лот: место, название, сумма. Впиши название (подсказки из каталога)
 * и, если надо, сумму — Enter или уход из строки делает её настоящим лотом.
 */
// adding — строка нового лота над всеми лотами: вместо номера «+»
export function BlankLot({ place, titles, onAdd, onShowTitle, adding = false }) {
   const [name, setName] = useState("");
   const [amount, setAmount] = useState("");
   const hint = useHints(titles, name);
   // Уже смотрели на стриме — предупреждение прямо под строкой, пока печатаешь
   const seen = useMemo(() => findTitle(titles, name), [titles, name]);

   const create = (stay = false) => {
      if (!name.trim()) return;
      onAdd(name, parseSum(amount) || 0, stay);
      setName("");
      setAmount("");
      hint.reset();
   };
   const pick = (title) => {
      setName(title.title);
      hint.reset();
      hint.box.current && hint.box.current.querySelector("[data-amount]").focus();
   };

   return (
      <Box
         component="li"
         // Строка стала лотом, когда фокус ушёл из неё совсем (переход к сумме — не считается)
         onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && create()}
      >
         <Shell place={place} blank boxRef={hint.box} sx={{ overflow: "visible" }}>
            <Place place={place} blank adding={adding} />
            <InputBase
               value={name}
               onChange={(e) => {
                  setName(e.target.value);
                  hint.setOpen(true);
                  hint.setActive(-1);
               }}
               onFocus={() => name && hint.setOpen(true)}
               onKeyDown={(e) => {
                  hint.onKeyDown(e);
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (hint.picked) pick(hint.picked);
                  else create(true);
               }}
               placeholder={adding ? "Новый лот — название" : "Название лота"}
               fullWidth
               slotProps={{ input: { "aria-label": adding ? "Новый лот: название" : `Лот ${place + 1}: название`, autoComplete: "off" } }}
               sx={{ ...NAME_SX, gridArea: "name", fontWeight: 500, "& input::placeholder": { color: alpha("#fff", 0.3), opacity: 1 } }}
            />
            <Stack direction="row" sx={{ gridArea: "sum", width: SUM_WIDTH, alignItems: "baseline", justifyContent: "flex-end", gap: 0.5, fontSize: sumFont(formatSum(amount || 0)) }}>
               <InputBase
                  value={amount}
                  onChange={(e) => setAmount(digitsOnly(e.target.value))}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), create(true), e.currentTarget.closest("li").querySelector("input").focus())}
                  placeholder="0"
                  slotProps={{ input: { inputMode: "numeric", "aria-label": adding ? "Новый лот: сумма" : `Лот ${place + 1}: сумма`, "data-amount": true } }}
                  sx={{ ...SUM_SX, fontSize: "inherit", width: "auto", flex: 1, minWidth: 0, "& input": { textAlign: "right", p: 0, width: "100%" }, "& input::placeholder": { color: alpha("#fff", 0.35), opacity: 1 } }}
               />
               <Typography component="span" sx={{ color: alpha("#fff", 0.45), fontWeight: 600, fontSize: "0.75em" }}>
                  ₽
               </Typography>
            </Stack>
            {hint.shown && <HintList hint={hint} onPick={pick} onShowTitle={onShowTitle} sx={{ left: { xs: 48, md: 60 }, right: { xs: 8, md: 210 } }} />}
         </Shell>
         {seen && !hint.shown && (
            <Box component="button" type="button" onClick={() => onShowTitle(seen)} sx={{ display: "flex", alignItems: "center", gap: 0.5, ml: { xs: "48px", md: "60px" }, mt: 0.5, p: 0, border: 0, bgcolor: "transparent", color: color.gold, font: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
               <RiEyeFill size={14} />
               Уже смотрели: {seen.title}
               {seen.year ? `, ${seen.year}` : ""} — {watchedLabel(seen)}
               {seen.watch && seen.watch.length > 1 ? ` (${seen.watch.length} раза)` : ""}
            </Box>
         )}
      </Box>
   );
}
