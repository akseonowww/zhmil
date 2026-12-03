/*
 * Помойный аукцион — тот же, что в lite, и хранит данные под тем же ключом (zhmil.auction):
 * открыл в одной версии — продолжил в другой.
 *
 *   таймер с плавными миллисекундами (шрифт Better VCR), ±время, комментарий над таймером
 *   лоты: добавить, прибавить сумму, переименовать, удалить, «Назад/Вперёд», «Очистить»
 *   у лота фон — доля от общей суммы; первые три места — золото, серебро, бронза
 *   «Разметка» показывает зоны под чат, нейросеть и камеру для OBS
 * Порядок лотов меняется с анимацией (GSAP Flip), победитель появляется крупно.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import { alpha } from "@mui/material/styles";
import { Btn, IconBtn, Field, Surface, SectionLabel, color, font, radius } from "../kit";
import { gsap, Flip, reducedMotion } from "../lib/gsap.js";
import { simplify } from "../lib/format.js";
import { openTitle } from "../lib/router.js";
import { RiPlayFill, RiCloseLine, RiAddLine } from "../lib/icons.js";

const STORAGE_KEY = "zhmil.auction";
const HISTORY_LIMIT = 100;
const START_MS = 10 * 60 * 1000;
const PLACES = [color.gold, "#c0c0c0", "#cd7f32"];

function load() {
   const fresh = { lots: [], nextId: 1, timer: { ms: START_MS, endsAt: null }, history: [[]], historyIndex: 0, comment: "" };
   try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved) return fresh;
      if (saved.timer && saved.timer.ms === undefined) saved.timer.ms = (saved.timer.seconds || 0) * 1000; // старый формат lite
      return { ...fresh, ...saved };
   } catch {
      return fresh;
   }
}

const round = (n) => Math.round(n * 100) / 100;
const formatSum = (n) => Number(n || 0).toLocaleString("ru-RU");
const parseSum = (text) => {
   const number = parseFloat(String(text).replace(/\s/g, "").replace(",", "."));
   return number > 0 ? round(number) : null;
};
const pad = (n, size) => String(n).padStart(size, "0");

// 352271 → "05:52.271", больше часа → "1:05:52.271"
function formatTimer(ms) {
   const h = Math.floor(ms / 3600000);
   const m = Math.floor((ms % 3600000) / 60000);
   const s = Math.floor((ms % 60000) / 1000);
   return (h ? h + ":" : "") + pad(m, 2) + ":" + pad(s, 2) + "." + pad(Math.floor(ms % 1000), 3);
}

export default function Auction({ data }) {
   const [state, setState] = useState(load);
   const [zones, setZones] = useState(false);
   const [winner, setWinner] = useState(null);
   const timeEl = useRef(null);
   const listEl = useRef(null);
   const flipState = useRef(null);
   const stateRef = useRef(state);
   stateRef.current = state;

   // Сохраняем при каждом изменении
   useEffect(() => {
      try {
         localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
         // без хранилища аукцион просто не переживёт перезагрузку
      }
   }, [state]);

   // ---------- таймер ----------
   const running = Boolean(state.timer.endsAt);
   const msLeft = (timer = stateRef.current.timer) => (timer.endsAt ? Math.max(0, timer.endsAt - Date.now()) : timer.ms);

   // Время рисуем прямо в DOM (60 раз в секунду без перерисовки React)
   useLayoutEffect(() => {
      let frame = 0;
      const draw = () => {
         const left = msLeft();
         if (timeEl.current) {
            timeEl.current.textContent = formatTimer(left);
            timeEl.current.dataset.ending = String(Boolean(stateRef.current.timer.endsAt) && left <= 60000);
         }
         if (stateRef.current.timer.endsAt && left === 0) {
            setState((s) => ({ ...s, timer: { ms: 0, endsAt: null } }));
            const top = sortedLots(stateRef.current.lots)[0];
            if (top) setWinner(top);
            return;
         }
         if (stateRef.current.timer.endsAt) frame = requestAnimationFrame(draw);
      };
      draw();
      // Вкладка в фоне не рисует кадры — конец ловим и так
      const check = setInterval(() => stateRef.current.timer.endsAt && msLeft() === 0 && draw(), 250);
      return () => {
         cancelAnimationFrame(frame);
         clearInterval(check);
      };
   }, [state.timer]);

   const setTimer = (timer) => setState((s) => ({ ...s, timer }));
   const toggle = () => {
      const left = msLeft(state.timer);
      if (running) setTimer({ ms: left, endsAt: null });
      else if (left > 0) setTimer({ ms: left, endsAt: Date.now() + left });
   };
   const addTime = (seconds) => {
      const t = state.timer;
      if (t.endsAt) setTimer({ ...t, endsAt: Math.max(Date.now(), t.endsAt + seconds * 1000) });
      else setTimer({ ...t, ms: Math.max(0, t.ms + seconds * 1000) });
   };
   const setTime = (seconds) => setTimer(state.timer.endsAt ? { ...state.timer, endsAt: Date.now() + seconds * 1000 } : { ms: seconds * 1000, endsAt: null });

   // ---------- лоты ----------
   const commit = (lots, extra = {}) => {
      if (listEl.current && !reducedMotion()) flipState.current = Flip.getState(listEl.current.querySelectorAll("[data-lot]"));
      setState((s) => {
         const history = s.history.slice(0, s.historyIndex + 1).concat([lots]).slice(-HISTORY_LIMIT);
         return { ...s, ...extra, lots, history, historyIndex: history.length - 1 };
      });
   };
   const updateLot = (id, changes) => commit(state.lots.map((lot) => (lot.id === id ? { ...lot, ...changes } : lot)));
   const addLot = (name, sum) => {
      const existing = state.lots.find((lot) => simplify(lot.name) === simplify(name));
      if (existing) return updateLot(existing.id, { sum: round(existing.sum + sum) });
      commit(state.lots.concat({ id: state.nextId, name: name.trim(), sum }), { nextId: state.nextId + 1 });
   };
   const moveHistory = (step) => {
      const index = state.historyIndex + step;
      if (index < 0 || index >= state.history.length) return;
      if (listEl.current && !reducedMotion()) flipState.current = Flip.getState(listEl.current.querySelectorAll("[data-lot]"));
      setState((s) => ({ ...s, historyIndex: index, lots: s.history[index] }));
   };

   // Лоты переезжают на новые места плавно
   useLayoutEffect(() => {
      if (!flipState.current) return;
      Flip.from(flipState.current, { duration: 0.45, ease: "power2.inOut", absolute: false, onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, scale: 0.96 }, { autoAlpha: 1, scale: 1, duration: 0.3 }) });
      flipState.current = null;
   }, [state.lots]);

   const lots = useMemo(() => sortedLots(state.lots), [state.lots]);
   const total = lots.reduce((n, lot) => n + lot.sum, 0);

   // ---------- форма ----------
   const [name, setName] = useState("");
   const [amount, setAmount] = useState("");
   const watchedTitle = useMemo(() => {
      const query = simplify(name);
      if (!data || query.length < 3) return null;
      return data.titles.find((t) => t.search.includes(query)) || null;
   }, [data, name]);

   const submit = (e) => {
      e.preventDefault();
      const sum = amount.trim() ? parseSum(amount) : 0;
      if (!name.trim() || sum === null) return;
      addLot(name, sum);
      setName("");
      setAmount("");
      e.currentTarget.elements.name.focus();
   };

   return (
      <Box
         sx={{
            position: "relative",
            minHeight: "calc(100dvh - var(--header-h) - var(--bottom-nav-h))",
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(560px, 720px) minmax(0, 1fr)" },
            gap: 2,
            p: { xs: 1.5, md: 2 },
         }}
      >
         <Zone label="Чат" show={zones} sx={{ display: { xs: "none", lg: "block" } }} />

         <Stack sx={{ gap: 1.5, minWidth: 0 }}>
            {/* ---------- таймер ---------- */}
            <Surface glass sx={{ p: { xs: 1.5, md: 2 }, textAlign: "center" }}>
               <InputBase
                  value={state.comment}
                  onChange={(e) => setState((s) => ({ ...s, comment: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.querySelector("input").blur()}
                  placeholder="Комментарий — нажми, чтобы написать"
                  fullWidth
                  slotProps={{ input: { style: { textAlign: "center" }, "aria-label": "Комментарий над таймером" } }}
                  sx={{ fontSize: { xs: 16, md: 20 }, color: color.textSoft, "& input::placeholder": { color: color.muted, opacity: 1 } }}
               />
               <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: { xs: 1.5, md: 2.5 }, my: 1 }}>
                  <IconBtn
                     aria-label={running ? "Пауза" : "Старт"}
                     onClick={toggle}
                     sx={{ width: { xs: 40, md: 56 }, height: { xs: 40, md: 56 }, flex: "none", borderRadius: "50%", bgcolor: running ? color.surface : "#22c55e", color: "#fff", "&:hover": { bgcolor: running ? color.surfaceHover : "#16a34a" } }}
                  >
                     {running ? <PauseIcon /> : <RiPlayFill size={30} />}
                  </IconBtn>
                  <Box
                     ref={timeEl}
                     aria-live="off"
                     sx={{
                        fontFamily: font.mono,
                        fontSize: { xs: "clamp(30px, 10.5vw, 64px)", md: "clamp(56px, 6.2vw, 120px)" },
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                        textShadow: "0 4px 30px #00000080",
                        transition: "color .4s",
                        '&[data-ending="true"]': { color: color.red },
                     }}
                  />
               </Stack>
               <Stack direction="row" sx={{ gap: 0.75, justifyContent: "center", flexWrap: "wrap" }}>
                  {[
                     ["−2", () => addTime(-120)],
                     ["−1", () => addTime(-60)],
                     ["−½", () => addTime(-30)],
                     ["=10", () => setTime(600)],
                     ["+½", () => addTime(30)],
                     ["+1", () => addTime(60)],
                     ["+2", () => addTime(120)],
                     ["Сброс", () => setTimer({ ms: START_MS, endsAt: null })],
                  ].map(([label, onClick]) => (
                     <Btn key={label} size="sm" onClick={onClick} sx={{ minWidth: 44 }}>
                        {label}
                     </Btn>
                  ))}
               </Stack>
            </Surface>

            {/* ---------- лоты ---------- */}
            <Surface glass sx={{ p: { xs: 1.5, md: 2 }, flex: 1, display: "flex", flexDirection: "column", minHeight: 360 }}>
               <Box component="form" onSubmit={submit} autoComplete="off" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 124px", sm: "1fr 150px auto" }, gap: 1 }}>
                  <Field name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Название лота" required inputProps={{ "aria-label": "Название лота" }} />
                  <Field value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Сумма, ₽" inputProps={{ inputMode: "decimal", "aria-label": "Сумма" }} />
                  <Btn tone="red" size="lg" type="submit" sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }}>
                     Добавить
                  </Btn>
               </Box>
               {watchedTitle && (
                  <Btn size="sm" tone="soft" onClick={() => openTitle(watchedTitle.key)} sx={{ alignSelf: "flex-start", mt: 1 }}>
                     Уже смотрели: {watchedTitle.title} →
                  </Btn>
               )}

               <Box component="ol" ref={listEl} sx={{ listStyle: "none", m: 0, mt: 1.5, p: 0, display: "flex", flexDirection: "column", gap: 0.75, flex: 1, overflowY: "auto" }}>
                  {lots.map((lot, i) => (
                     <LotRow
                        key={lot.id}
                        lot={lot}
                        place={i}
                        share={total ? lot.sum / total : 0}
                        onRename={(value) => (value.trim() ? updateLot(lot.id, { name: value.trim() }) : null)}
                        onSum={(value) => updateLot(lot.id, { sum: value })}
                        onAdd={(value) => updateLot(lot.id, { sum: round(lot.sum + value) })}
                        onRemove={() => commit(state.lots.filter((l) => l.id !== lot.id))}
                     />
                  ))}
               </Box>
               {!lots.length && <Typography sx={{ color: color.muted, my: 2 }}>Лотов пока нет</Typography>}

               <Stack direction="row" sx={{ gap: 0.75, mt: 1.5, flexWrap: "wrap", alignItems: "center" }}>
                  <Btn size="sm" onClick={() => moveHistory(-1)} disabled={state.historyIndex === 0}>
                     Назад
                  </Btn>
                  <Btn size="sm" onClick={() => moveHistory(1)} disabled={state.historyIndex >= state.history.length - 1}>
                     Вперёд
                  </Btn>
                  <Btn size="sm" tone="danger" onClick={() => state.lots.length && commit([])}>
                     Очистить
                  </Btn>
                  <Btn size="sm" active={zones} onClick={() => setZones(!zones)} sx={{ display: { xs: "none", lg: "inline-flex" } }}>
                     Разметка
                  </Btn>
                  <Box sx={{ flex: 1 }} />
                  {total > 0 && (
                     <Typography sx={{ color: color.muted, fontSize: 14 }}>
                        Всего: <b style={{ color: "#fff" }}>{formatSum(total)} ₽</b>
                     </Typography>
                  )}
               </Stack>
            </Surface>
         </Stack>

         <Stack sx={{ gap: 2, display: { xs: "none", lg: "flex" } }}>
            <Zone label="Нейросеть" show={zones} sx={{ flex: 1 }} />
            <Zone label="Камера" show={zones} sx={{ flex: 1 }} />
         </Stack>

         {winner && <Winner lot={winner} onClose={() => setWinner(null)} />}
      </Box>
   );
}

function sortedLots(lots) {
   return lots.slice().sort((a, b) => b.sum - a.sum || a.id - b.id);
}

function LotRow({ lot, place, share, onRename, onSum, onAdd, onRemove }) {
   const [plus, setPlus] = useState("");
   const accent = PLACES[place];
   return (
      <Box
         component="li"
         data-lot
         data-flip-id={lot.id}
         sx={{
            position: "relative",
            display: "grid",
            gridTemplateColumns: { xs: "24px minmax(0,1fr) 96px 32px", sm: "28px minmax(0,1fr) 140px 130px 32px" },
            alignItems: "center",
            gap: 1,
            minHeight: 52,
            pl: 1.5,
            pr: 0.75,
            borderRadius: `${radius.sm}px`,
            border: `2px solid ${accent ? alpha(accent, 0.7) : "transparent"}`,
            bgcolor: alpha("#fff", 0.07),
            overflow: "hidden",
            // Доля лота в общей сумме — фоном
            "&::before": {
               content: '""',
               position: "absolute",
               inset: 0,
               width: `${Math.round(share * 100)}%`,
               bgcolor: alpha(accent || "#ffffff", accent ? 0.18 : 0.06),
               transition: "width .5s",
               pointerEvents: "none",
            },
            "& > *": { position: "relative" },
         }}
      >
         <Typography sx={{ fontWeight: 700, color: accent || color.muted }}>{place + 1}</Typography>
         <InputBase
            defaultValue={lot.name}
            key={lot.name}
            onBlur={(e) => e.target.value !== lot.name && onRename(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
            multiline
            maxRows={3}
            slotProps={{ input: { "aria-label": "Название лота" } }}
            sx={{ fontSize: { xs: 16, sm: 18 }, fontWeight: 500, color: color.textSoft, py: 0.5 }}
         />
         <Stack direction="row" sx={{ alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
            <InputBase
               defaultValue={formatSum(lot.sum)}
               key={lot.sum}
               onFocus={(e) => e.target.select()}
               onBlur={(e) => {
                  const value = e.target.value.trim();
                  const sum = value === "" || value === "0" ? 0 : parseSum(value);
                  if (sum !== null && sum !== lot.sum) onSum(sum);
                  else e.target.value = formatSum(lot.sum);
               }}
               onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
               slotProps={{ input: { inputMode: "decimal", "aria-label": "Сумма лота", style: { textAlign: "right" } } }}
               sx={{ fontSize: { xs: 16, sm: 20 }, fontWeight: 700, color: "#fff", width: 1 }}
            />
            <Typography sx={{ color: color.muted }}>₽</Typography>
         </Stack>
         <Box
            component="form"
            onSubmit={(e) => {
               e.preventDefault();
               const value = parseSum(plus);
               if (value) onAdd(value);
               setPlus("");
            }}
            sx={{ display: { xs: "none", sm: "flex" }, gap: 0.5 }}
         >
            <Field size="sm" value={plus} onChange={(e) => setPlus(e.target.value)} placeholder="+ ₽" inputProps={{ inputMode: "decimal", "aria-label": "Добавить сумму" }} sx={{ height: 36, fontSize: 15, width: 88 }} />
            <IconBtn size="sm" type="submit" aria-label="Добавить сумму">
               <RiAddLine size={18} />
            </IconBtn>
         </Box>
         <IconBtn size="sm" tone="ghost" aria-label="Удалить лот" onClick={onRemove} sx={{ width: 32, height: 32, color: color.muted, "&:hover": { color: "#fff" } }}>
            <RiCloseLine size={18} />
         </IconBtn>
      </Box>
   );
}

function Zone({ label, show, sx }) {
   return (
      <Box
         aria-hidden
         sx={{
            borderRadius: `${radius.md}px`,
            border: show ? "2px dashed rgba(255,255,255,0.35)" : "2px dashed transparent",
            display: "grid",
            placeItems: "center",
            color: show ? color.muted : "transparent",
            fontSize: 18,
            fontWeight: 600,
            letterSpacing: "1px",
            textTransform: "uppercase",
            transition: "border-color .3s, color .3s",
            ...sx,
         }}
      >
         {label}
      </Box>
   );
}

function Winner({ lot, onClose }) {
   const ref = useRef(null);
   useEffect(() => {
      if (!ref.current || reducedMotion()) return;
      const tl = gsap.timeline();
      tl.from(ref.current, { autoAlpha: 0, duration: 0.3 }).from(ref.current.querySelectorAll("[data-pop]"), { scale: 0.6, autoAlpha: 0, stagger: 0.12, duration: 0.6, ease: "back.out(2)" }, "-=0.1");
      return () => tl.kill();
   }, []);
   return (
      <Box ref={ref} role="dialog" aria-label="Победитель" sx={{ position: "fixed", inset: 0, zIndex: 1300, display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.85), backdropFilter: "blur(8px)", textAlign: "center", p: 3 }}>
         <Box>
            <SectionLabel sx={{ mt: 0 }}>Победитель</SectionLabel>
            <Typography data-pop sx={{ fontFamily: font.display, textTransform: "uppercase", fontSize: { xs: 48, md: 96 }, lineHeight: 1, color: color.gold, my: 2, wordBreak: "break-word" }}>
               {lot.name}
            </Typography>
            <Typography data-pop sx={{ fontFamily: font.mono, fontSize: { xs: 32, md: 48 }, mb: 4 }}>
               {formatSum(lot.sum)} ₽
            </Typography>
            <Btn tone="red" size="lg" onClick={onClose}>
               Закрыть
            </Btn>
         </Box>
      </Box>
   );
}

function PauseIcon() {
   return (
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
         <path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z" />
      </svg>
   );
}
