/*
 * Помойный аукцион. Данные — под тем же ключом, что в lite (zhmil.auction): начал в одной версии — продолжил в другой.
 *
 *   Раскладка под OBS: Чат | Аук | Нейросеть / Камера. «Разметка» — зоны видны, их границы можно тянуть мышкой,
 *     размеры запоминаются (zhmil.auction-layout). Своего скролла у аука нет — листается вся страница, а Чат и правая
 *     колонка стоят на месте. Кнопки (Назад, Вперёд, Очистить, Разметка, Картинка, настройки) — внизу справа, под Камерой.
 *   Комментарий над таймером — в две строки, компактно (подсказка прячется через 10 секунд).
 *   Таймер: цифры стоят на месте и меняются как на iPhone; нажми на время — впиши своё (10, 5:30, 1:02:00).
 *   Лот: пока пишешь название — подсказки из каталога (постер, название, год, «смотрели в 2021»).
 *     Сумма — только цифры. По умолчанию 7 пустых лотов на 0 ₽ — впиши название прямо в строку; поле сверху добавляет
 *     ещё лоты. У лота слева место и доля в %, крестик — снаружи, при наведении.
 *     «Где смотреть» — Кинопоиск, Start, Иви, Premier, Яндекс и свои сайты; название уточняется через API Кинопоиска.
 *   Шестерёнка — настройки: ключ Кинопоиска (скрыт), свои кинотеатры. Всё хранится в этом браузере.
 *   Конец таймера — рулетка по лотам, победитель, сколько занял аук и хлопушки.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import Dialog from "@mui/material/Dialog";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { Btn, IconBtn, Field, color, radius } from "../kit";
import { gsap, Flip, reducedMotion } from "../lib/gsap.js";
import { simplify, formatDate, count } from "../lib/format.js";
import { titleHref, streamHref } from "../lib/router.js";
import { createRoller } from "../lib/roll.js";
import {
   RiPlayFill,
   RiCloseLine,
   RiAddLine,
   RiEyeLine,
   RiEyeOffLine,
   RiExternalLinkLine,
   RiFilmLine,
   RiSettings3Line,
   RiSearch2Line,
   RiDeleteBin6Line,
   RiArrowGoBackLine,
} from "../lib/icons.js";

const STORAGE_KEY = "zhmil.auction";
const BACKGROUND_KEY = "zhmil.auction-bg";
const LAYOUT_KEY = "zhmil.auction-layout";
const SETTINGS_KEY = "zhmil.auction-settings";
const HISTORY_LIMIT = 100;
const START_MS = 10 * 60 * 1000;
const SLOTS = 7; // пустых лотов на 0 ₽ по умолчанию (пока лотов меньше)
const PLACES = [color.gold, "#c0c0c0", "#cd7f32"];
const NUMBERS = { fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" };
const KP_API = "https://api.poiskkino.dev/v1.5/movie/search";

// Кинотеатры по умолчанию: {name} — название, {kp} — номер на Кинопоиске (если известен)
const CINEMAS = [
   { name: "Кинопоиск", url: "https://www.kinopoisk.ru/index.php?kp_query={name}", kpUrl: "https://www.kinopoisk.ru/film/{kp}/" },
   { name: "Start", url: "https://start.ru/search?query={name}" },
   { name: "Иви", url: "https://www.ivi.ru/search/?q={name}" },
   { name: "Premier", url: "https://premier.one/search?query={name}" },
   { name: "Яндекс", url: "https://yandex.ru/search/?text={name} смотреть" },
];

const readJson = (key, fallback) => {
   try {
      return { ...fallback, ...JSON.parse(localStorage.getItem(key)) };
   } catch {
      return fallback;
   }
};
const writeJson = (key, value) => {
   try {
      localStorage.setItem(key, JSON.stringify(value));
   } catch {
      // без хранилища — до перезагрузки
   }
};

function load() {
   const fresh = { lots: [], nextId: 1, timer: { ms: START_MS, endsAt: null }, history: [[]], historyIndex: 0, comment: "", startedAt: null, endedAt: null };
   const saved = readJson(STORAGE_KEY, fresh);
   if (saved.timer && saved.timer.ms === undefined) saved.timer.ms = (saved.timer.seconds || 0) * 1000; // старый формат lite
   return saved;
}

const round = (n) => Math.round(n * 100) / 100;
const formatSum = (n) => Number(n || 0).toLocaleString("ru-RU");
const digitsOnly = (text) => String(text).replace(/\D/g, "");
const parseSum = (text) => {
   const number = parseInt(digitsOnly(text), 10);
   return number > 0 ? number : null;
};
const pad = (n, size) => String(n).padStart(size, "0");

// 352271 → "05:52.271", больше часа → "1:05:52.271"
function formatTimer(ms) {
   const h = Math.floor(ms / 3600000);
   const m = Math.floor((ms % 3600000) / 60000);
   const s = Math.floor((ms % 60000) / 1000);
   return (h ? h + ":" + pad(m, 2) : pad(m, 2)) + ":" + pad(s, 2) + "." + pad(Math.floor(ms % 1000), 3);
}

// «10» → 10 минут, «5:30» → 5 мин 30 с, «1:02:00» → час и две минуты
function parseTimeInput(text) {
   const parts = String(text).trim().split(/[:.,\s]+/).filter(Boolean).map(Number);
   if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
   if (parts.length === 1) return parts[0] * 60;
   if (parts.length === 2) return parts[0] * 60 + parts[1];
   return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

// 1100000 → "18 мин 20 с"
function formatSpan(ms) {
   const total = Math.max(0, Math.round(ms / 1000));
   const h = Math.floor(total / 3600);
   const m = Math.floor((total % 3600) / 60);
   const s = total % 60;
   return [h && `${h} ч`, (h || m) && `${m} мин`, `${s} с`].filter(Boolean).join(" ");
}

// Тайтлы каталога по началу/куску названия: точное совпадение и начало — выше
function matchTitles(titles, text, limit = 6) {
   const query = simplify(text);
   if (!titles || query.length < 2) return [];
   const rank = (t) => (simplify(t.title) === query ? 0 : simplify(t.title).startsWith(query) ? 1 : 2);
   return titles
      .filter((t) => t.search.includes(query))
      .sort((a, b) => rank(a) - rank(b) || String(b.lastDate || "").localeCompare(String(a.lastDate || "")))
      .slice(0, limit);
}
const findTitle = (titles, text) => (simplify(text).length >= 3 ? matchTitles(titles, text, 1)[0] || null : null);

// «Уже смотрели» в этом году, «Смотрели в 2021» — раньше
function watchedLabel(title) {
   const year = String(title.lastDate || "").slice(0, 4);
   return year && Number(year) < new Date().getFullYear() ? `смотрели в ${year}` : "уже смотрели";
}

export default function Auction({ data, streamer }) {
   const [state, setState] = useState(load);
   const [editing, setEditing] = useState(false); // «Разметка»
   const [layout, setLayout] = useState(() => readJson(LAYOUT_KEY, { left: 24, right: 24, split: 50 }));
   const [winner, setWinner] = useState(null);
   const [spin, setSpin] = useState(null); // id лота под «рулеткой»
   const [shownTitle, setShownTitle] = useState(null);
   const [cinema, setCinema] = useState(null); // название лота для «Где смотреть»
   const [settingsOpen, setSettingsOpen] = useState(false);
   const [settings, setSettings] = useState(() => readJson(SETTINGS_KEY, { kpToken: "", cinemas: CINEMAS }));
   const [background, setBackground] = useState(() => {
      try {
         return localStorage.getItem(BACKGROUND_KEY) || "";
      } catch {
         return "";
      }
   });
   const listEl = useRef(null);
   const gridEl = useRef(null);
   const rightEl = useRef(null);
   const flipState = useRef(null);
   const stateRef = useRef(state);
   stateRef.current = state;
   const titles = data && data.titles;

   useEffect(() => writeJson(STORAGE_KEY, state), [state]);
   useEffect(() => writeJson(LAYOUT_KEY, layout), [layout]);
   useEffect(() => writeJson(SETTINGS_KEY, settings), [settings]);
   useEffect(() => {
      if (!editing) return;
      const onKey = (e) => e.key === "Escape" && setEditing(false);
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [editing]);

   // ---------- таймер ----------
   const running = Boolean(state.timer.endsAt);
   const msLeft = (timer = stateRef.current.timer) => (timer.endsAt ? Math.max(0, timer.endsAt - Date.now()) : timer.ms);

   const finish = () => {
      const lots = sortedLots(stateRef.current.lots);
      const endedAt = Date.now();
      setState((s) => ({ ...s, timer: { ms: 0, endsAt: null }, endedAt }));
      if (!lots.length) return;
      const took = stateRef.current.startedAt ? endedAt - stateRef.current.startedAt : 0;
      // Рулетка: подсветка бегает по первым лотам, замедляется и встаёт на победителя
      const pool = lots.slice(0, Math.min(5, lots.length));
      const steps = reducedMotion() ? [] : Array.from({ length: 14 }, (_, i) => pool[i % pool.length]);
      let delay = 0;
      steps.forEach((lot, i) => {
         delay += 60 + i * i * 2.2;
         setTimeout(() => setSpin(lot.id), delay);
      });
      setTimeout(() => setSpin(lots[0].id), delay + 140);
      setTimeout(() => {
         setSpin(null);
         setWinner({ lot: lots[0], took, total: lots.reduce((n, l) => n + l.sum, 0) });
      }, delay + 900);
   };

   const setTimer = (timer) => setState((s) => ({ ...s, timer }));
   const toggle = () => {
      const left = msLeft(state.timer);
      if (running) setTimer({ ms: left, endsAt: null });
      else if (left > 0)
         setState((s) => ({
            ...s,
            timer: { ms: left, endsAt: Date.now() + left },
            // Первый старт — начало аука (после прошлого победителя — новый аук)
            startedAt: !s.startedAt || s.endedAt ? Date.now() : s.startedAt,
            endedAt: null,
         }));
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
   const clearAll = () => state.lots.length && commit([], { startedAt: null, endedAt: null });

   // Лоты переезжают на новые места плавно
   useLayoutEffect(() => {
      if (!flipState.current) return;
      Flip.from(flipState.current, { duration: 0.45, ease: "power2.inOut", absolute: false, onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, scale: 0.96 }, { autoAlpha: 1, scale: 1, duration: 0.3 }) });
      flipState.current = null;
   }, [state.lots]);

   const lots = useMemo(() => sortedLots(state.lots), [state.lots]);
   const total = lots.reduce((n, lot) => n + lot.sum, 0);

   // Пустые лоты: у каждого свой ключ, чтобы строка, в которую ты перешёл, не прыгала, когда соседняя стала лотом
   const blankKeys = useRef([]);
   const blankSeq = useRef(0);
   const blankCount = Math.max(0, SLOTS - lots.length);
   while (blankKeys.current.length < blankCount) blankKeys.current.push(blankSeq.current++);
   const addFromBlank = (key) => (name, sum, stay) => {
      // Enter — строка остаётся под курсором (уезжает на место ниже); ушёл мышкой — строка становится лотом
      if (!stay) blankKeys.current = blankKeys.current.filter((k) => k !== key);
      addLot(name, sum);
   };

   const controls = (
      <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", flex: "none" }}>
         <Btn size="sm" onClick={() => moveHistory(-1)} disabled={state.historyIndex === 0} startIcon={<RiArrowGoBackLine size={16} />}>
            Назад
         </Btn>
         <Btn size="sm" onClick={() => moveHistory(1)} disabled={state.historyIndex >= state.history.length - 1}>
            Вперёд
         </Btn>
         <Btn size="sm" tone="danger" onClick={clearAll} startIcon={<RiDeleteBin6Line size={16} />}>
            Очистить
         </Btn>
         <Btn size="sm" active={editing} onClick={() => setEditing(!editing)} aria-pressed={editing}>
            Разметка
         </Btn>
         <BackgroundButton value={background} onChange={setBackground} />
         <Tooltip title="Настройки: ключ Кинопоиска, кинотеатры">
            <IconBtn size="sm" aria-label="Настройки аукциона" onClick={() => setSettingsOpen(true)}>
               <RiSettings3Line size={18} />
            </IconBtn>
         </Tooltip>
      </Stack>
   );

   const center = (
      <Stack sx={{ width: 1, maxWidth: 760, mx: "auto", gap: 1.25, minWidth: 0 }}>
         <Comment value={state.comment} onChange={(comment) => setState((s) => ({ ...s, comment }))} />
         <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: { xs: 1.5, md: 2.5 } }}>
            <IconBtn
               aria-label={running ? "Пауза" : "Старт"}
               onClick={toggle}
               sx={{ width: { xs: 44, md: 60 }, height: { xs: 44, md: 60 }, flex: "none", borderRadius: "50%", bgcolor: running ? color.surface : "#22c55e", color: "#fff", "&:hover": { bgcolor: running ? color.surfaceHover : "#16a34a" } }}
            >
               {running ? <PauseIcon /> : <RiPlayFill size={32} />}
            </IconBtn>
            <TimerFace msLeft={msLeft} timer={state.timer} onEnd={finish} onSet={setTime} />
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
               <Btn key={label} size="sm" onClick={onClick} sx={{ minWidth: 48 }}>
                  {label}
               </Btn>
            ))}
         </Stack>

         <NewLot titles={titles} onAdd={addLot} onShowTitle={setShownTitle} />

         <Box component="ol" ref={listEl} sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 0.75 }}>
            {lots.map((lot, i) => (
               <LotRow
                  key={lot.id}
                  lot={lot}
                  place={i}
                  share={total ? lot.sum / total : 0}
                  spinning={spin === lot.id}
                  title={findTitle(titles, lot.name)}
                  onTitle={setShownTitle}
                  onCinema={() => setCinema(lot.name)}
                  onRename={(value) => (value.trim() ? updateLot(lot.id, { name: value.trim() }) : null)}
                  onSum={(value) => updateLot(lot.id, { sum: value })}
                  onAdd={(value) => updateLot(lot.id, { sum: round(lot.sum + value) })}
                  onRemove={() => commit(state.lots.filter((l) => l.id !== lot.id))}
               />
            ))}
            {blankKeys.current.slice(0, blankCount).map((key, i) => (
               <BlankLot key={"blank" + key} place={lots.length + i} titles={titles} onAdd={addFromBlank(key)} onShowTitle={setShownTitle} />
            ))}
         </Box>

         <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", color: color.muted, fontSize: 14, justifyContent: "center" }}>
            {total > 0 && (
               <span>
                  Всего: <b style={{ color: "#fff", fontWeight: 600 }}>{formatSum(total)} ₽</b>
               </span>
            )}
            {lots.length > 0 && <span>{count(lots.length, "лот", "лота", "лотов")}</span>}
            <Duration startedAt={state.startedAt} endedAt={state.endedAt} />
         </Stack>
         {/* Телефон и узкий экран: кнопки под списком */}
         <Box sx={{ display: { xs: "block", lg: "none" } }}>{controls}</Box>
      </Stack>
   );

   // Чат и правая колонка стоят на месте, пока листается страница
   const sticky = { position: "sticky", top: "calc(var(--header-h) + 16px)", height: "calc(100dvh - var(--header-h) - 32px)" };
   const handleProps = { layout, onChange: setLayout, gridEl, rightEl };

   return (
      <Box sx={{ position: "relative", isolation: "isolate" }}>
         {/* Своя картинка — фоном под всем аукционом, приглушённая */}
         {background && (
            <Box aria-hidden sx={{ position: "fixed", inset: 0, zIndex: -1, backgroundImage: `url(${background})`, backgroundSize: "cover", backgroundPosition: "center", "&::after": { content: '""', position: "absolute", inset: 0, bgcolor: alpha("#000", 0.62) } }} />
         )}

         <Box
            ref={gridEl}
            sx={{
               display: "grid",
               gridTemplateColumns: { xs: "1fr", lg: `${layout.left}% minmax(0, 1fr) ${layout.right}%` },
               alignItems: "start",
               gap: 2,
               p: { xs: 1.5, md: 2 },
               minHeight: "calc(100dvh - var(--header-h) - var(--bottom-nav-h))",
            }}
         >
            <Zone label="Чат" editing={editing} sx={{ display: { xs: "none", lg: "flex" }, ...sticky }}>
               {editing && <DragHandle kind="left" {...handleProps} />}
            </Zone>
            <Zone label="Аук" editing={editing} center>
               {center}
            </Zone>
            <Stack ref={rightEl} sx={{ display: { xs: "none", lg: "flex" }, gap: 1.5, minHeight: 0, ...sticky }}>
               <Zone label="Нейросеть" editing={editing} sx={{ flex: `0 0 ${layout.split}%` }} />
               <Zone label="Камера" editing={editing} sx={{ flex: 1 }} />
               {controls}
               {editing && <DragHandle kind="right" {...handleProps} />}
               {editing && <DragHandle kind="split" {...handleProps} />}
            </Stack>
         </Box>

         {winner && <Winner {...winner} onClose={() => setWinner(null)} />}
         <TitleDialog title={shownTitle} streamer={streamer} onClose={() => setShownTitle(null)} onCinema={(name) => setCinema(name)} />
         <CinemaDialog name={cinema} titles={titles} settings={settings} onClose={() => setCinema(null)} onSettings={() => setSettingsOpen(true)} />
         <SettingsDialog open={settingsOpen} settings={settings} onChange={setSettings} onClose={() => setSettingsOpen(false)} />
      </Box>
   );
}

function sortedLots(lots) {
   return lots.slice().sort((a, b) => b.sum - a.sum || a.id - b.id);
}

/*
 * Время: каждая цифра в своей ячейке (соседи не прыгают), минуты и секунды катятся как на iPhone,
 * сотни миллисекунд — коротким движением, остальные — просто меняются. Нажми на время — впиши своё.
 */
function TimerFace({ msLeft, timer, onEnd, onSet }) {
   const face = useRef(null);
   const roller = useRef(null);
   const [edit, setEdit] = useState(null);

   useLayoutEffect(() => {
      if (!face.current) return;
      // После ввода времени элемент новый — и «катилка» нужна новая
      if (!roller.current || roller.current.root !== face.current) roller.current = createRoller(face.current);
      let frame = 0;
      let ended = false;
      const draw = () => {
         const left = msLeft();
         const text = formatTimer(left);
         const dot = text.indexOf(".");
         const slow = [...text].map((c, i) => i).filter((i) => i < dot);
         roller.current.set(text, { slow, fast: [dot + 1] });
         face.current.dataset.ending = String(Boolean(timer.endsAt) && left <= 60000);
         if (timer.endsAt && left === 0 && !ended) {
            ended = true;
            onEnd();
            return;
         }
         if (timer.endsAt) frame = requestAnimationFrame(draw);
      };
      draw();
      // Вкладка в фоне не рисует кадры — конец ловим и так
      const check = setInterval(() => timer.endsAt && msLeft() === 0 && !ended && draw(), 250);
      return () => {
         cancelAnimationFrame(frame);
         clearInterval(check);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [timer, edit === null]);

   const sx = { ...NUMBERS, fontSize: { xs: "clamp(40px, 12vw, 72px)", md: "clamp(64px, 6.5vw, 112px)" }, fontWeight: 600, lineHeight: 1, "--roll-w": "0.6em", "--roll-sep-w": "0.26em" };
   if (edit !== null) {
      return (
         <Box
            component="form"
            onSubmit={(e) => {
               e.preventDefault();
               const seconds = parseTimeInput(edit);
               if (seconds !== null) onSet(seconds);
               setEdit(null);
            }}
         >
            <InputBase
               autoFocus
               value={edit}
               onChange={(e) => setEdit(e.target.value.replace(/[^\d:., ]/g, ""))}
               onBlur={() => setEdit(null)}
               onKeyDown={(e) => e.key === "Escape" && setEdit(null)}
               placeholder="10:00"
               inputProps={{ "aria-label": "Время: минуты или мм:сс", inputMode: "numeric", style: { textAlign: "center", width: "4.6em", padding: 0 } }}
               sx={{ ...sx, color: "primary.main", borderBottom: "2px solid", borderColor: "primary.main" }}
            />
         </Box>
      );
   }
   return (
      <Box
         ref={face}
         role="button"
         tabIndex={0}
         title="Нажми, чтобы вписать время"
         aria-label="Таймер — нажми, чтобы вписать время"
         onClick={() => setEdit(formatTimer(msLeft()).replace(/\.\d+$/, ""))}
         onKeyDown={(e) => e.key === "Enter" && setEdit(formatTimer(msLeft()).replace(/\.\d+$/, ""))}
         sx={{ ...sx, cursor: "text", whiteSpace: "nowrap", transition: "color .4s", '&[data-ending="true"]': { color: color.red }, "&:hover": { opacity: 0.85 } }}
      />
   );
}

// Комментарий над таймером: две строки, компактно. Подсказка «нажми, чтобы написать» прячется через 10 секунд
function Comment({ value, onChange }) {
   const [hint, setHint] = useState(true);
   useEffect(() => {
      const timer = setTimeout(() => setHint(false), 10000);
      return () => clearTimeout(timer);
   }, []);
   return (
      <InputBase
         value={value}
         onChange={(e) => onChange(e.target.value)}
         placeholder="Комментарий — нажми, чтобы написать"
         multiline
         maxRows={2}
         fullWidth
         slotProps={{ input: { style: { textAlign: "center" }, "aria-label": "Комментарий над таймером" } }}
         sx={{
            fontSize: { xs: 14, md: 16 },
            lineHeight: 1.3,
            fontWeight: 500,
            color: color.textSoft,
            p: 0,
            "& textarea::placeholder": { color: color.muted, opacity: hint ? 1 : 0, transition: "opacity .6s" },
            "&:hover textarea::placeholder, &.Mui-focused textarea::placeholder": { opacity: 1 },
         }}
      />
   );
}

// Новый лот: пока пишешь — подсказки из каталога (как поиск). Сумма — только цифры
// Подсказки по названию из каталога: открыты, пока печатаешь; стрелки — выбрать, Esc — закрыть
function useHints(titles, name) {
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

// Список подсказок: постер, название, год, «смотрели …», «подробнее»
function HintList({ hint, onPick, onShowTitle, sx }) {
   return (
      <Box role="listbox" sx={{ position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 20, p: 0.75, borderRadius: `${radius.lg}px`, bgcolor: alpha("#161618", 0.98), border: `1px solid ${color.border}`, boxShadow: "0 18px 40px rgba(0,0,0,.6)", ...sx }}>
         {hint.hints.map((t, i) => (
            <Stack
               key={t.key}
               role="option"
               aria-selected={i === hint.active}
               direction="row"
               onMouseDown={(e) => e.preventDefault()}
               onClick={() => onPick(t)}
               onMouseEnter={() => hint.setActive(i)}
               sx={{ alignItems: "center", gap: 1.25, p: 0.75, borderRadius: `${radius.md}px`, cursor: "pointer", bgcolor: i === hint.active ? alpha("#fff", 0.08) : "transparent" }}
            >
               <Box sx={{ width: 36, flex: "none", aspectRatio: "2 / 3", borderRadius: "4px", overflow: "hidden", bgcolor: color.cover }}>
                  {t.poster && <Box component="img" src={t.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
               </Box>
               <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 15, lineHeight: 1.25 }}>{t.title}</Typography>
                  <Typography sx={{ color: color.muted, fontSize: 13 }}>{[t.year, `${watchedLabel(t)}`].filter(Boolean).join(" · ")}</Typography>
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
                  <RiEyeLine size={14} /> подробнее
               </Box>
            </Stack>
         ))}
      </Box>
   );
}

// Поле сверху: ещё один лот (сверх пустых)
function NewLot({ titles, onAdd, onShowTitle }) {
   const [name, setName] = useState("");
   const [amount, setAmount] = useState("");
   const hint = useHints(titles, name);

   const submit = (e) => {
      e.preventDefault();
      if (hint.picked) return pick(hint.picked);
      const sum = amount.trim() ? parseSum(amount) : 0;
      if (!name.trim() || sum === null) return;
      onAdd(name, sum);
      setName("");
      setAmount("");
      hint.reset();
      e.currentTarget.elements.name.focus();
   };
   const pick = (title) => {
      setName(title.title);
      hint.reset();
      hint.box.current && hint.box.current.querySelector("[data-amount]").focus();
   };

   return (
      <Box ref={hint.box} component="form" onSubmit={submit} autoComplete="off" sx={{ position: "relative", display: "grid", gridTemplateColumns: { xs: "1fr 124px", sm: "1fr 150px auto" }, gap: 1, mt: 0.5 }}>
         <Field
            name="name"
            value={name}
            onChange={(e) => {
               setName(e.target.value);
               hint.setOpen(true);
               hint.setActive(-1);
            }}
            onFocus={() => hint.setOpen(true)}
            onKeyDown={hint.onKeyDown}
            placeholder="Ещё лот — название"
            required
            inputProps={{ "aria-label": "Название лота", "aria-autocomplete": "list", "aria-expanded": hint.shown }}
         />
         <Field value={amount} onChange={(e) => setAmount(digitsOnly(e.target.value))} placeholder="Сумма, ₽" inputProps={{ inputMode: "numeric", "aria-label": "Сумма", "data-amount": true }} />
         <Btn tone="soft" size="lg" type="submit" startIcon={<RiAddLine size={18} />} sx={{ gridColumn: { xs: "1 / -1", sm: "auto" } }}>
            Добавить
         </Btn>
         {hint.shown && <HintList hint={hint} onPick={pick} onShowTitle={onShowTitle} sx={{ width: { xs: 1, sm: "calc(100% - 160px - 8px)" } }} />}
      </Box>
   );
}

function LotRow({ lot, place, share, spinning, title, onTitle, onCinema, onRename, onSum, onAdd, onRemove }) {
   const [plus, setPlus] = useState("");
   const accent = PLACES[place];
   const percent = Math.round(share * 1000) / 10;
   return (
      <Stack
         component="li"
         data-lot
         data-flip-id={lot.id}
         direction="row"
         sx={{
            alignItems: "center",
            gap: 0.75,
            // Крестик «удалить» — снаружи лота, виден при наведении (на телефоне всегда)
            "& [data-remove]": { opacity: { xs: 1, md: 0 }, transition: "opacity .15s" },
            "&:hover [data-remove], &:focus-within [data-remove]": { opacity: 1 },
         }}
      >
         <Box
            sx={{
               position: "relative",
               flex: 1,
               minWidth: 0,
               display: "grid",
               gridTemplateColumns: { xs: "40px minmax(0,1fr) auto", sm: "48px minmax(0,1fr) auto auto" },
               gridTemplateAreas: { xs: '"place name sum" "place name add"', sm: '"place name sum add"' },
               alignItems: "center",
               columnGap: 1.25,
               rowGap: 0.5,
               minHeight: 56,
               py: 0.75,
               pl: 1,
               pr: 1,
               borderRadius: `${radius.md}px`,
               border: `2px solid ${spinning ? "#fff" : accent ? alpha(accent, 0.7) : "transparent"}`,
               bgcolor: spinning ? alpha("#fff", 0.16) : alpha("#1c1c1e", 0.9),
               transform: spinning ? "scale(1.015)" : "none",
               transition: "transform .08s, background-color .08s, border-color .08s",
               overflow: "hidden",
               // Доля лота в общей сумме — фоном
               "&::before": { content: '""', position: "absolute", inset: 0, width: `${percent}%`, bgcolor: alpha(accent || "#ffffff", accent ? 0.16 : 0.06), transition: "width .5s", pointerEvents: "none" },
               "& > *": { position: "relative" },
            }}
         >
            {/* Слева: место и под ним доля в % */}
            <Stack sx={{ gridArea: "place", alignItems: "center", lineHeight: 1 }}>
               <Typography sx={{ fontWeight: 600, fontSize: 18, color: accent || color.muted, ...NUMBERS }}>{place + 1}</Typography>
               <Typography sx={{ fontSize: 11, fontWeight: 500, color: accent || color.muted, opacity: 0.85, ...NUMBERS }} title="Доля от общей суммы">
                  {percent}%
               </Typography>
            </Stack>
            <Stack direction="row" sx={{ gridArea: "name", alignItems: "center", gap: 1, minWidth: 0 }}>
               {title && title.poster && (
                  <Box component="button" type="button" onClick={() => onTitle(title)} aria-label={`${title.title} — подробнее`} sx={{ width: 30, flex: "none", aspectRatio: "2 / 3", p: 0, border: 0, borderRadius: "3px", overflow: "hidden", cursor: "pointer", bgcolor: color.cover }}>
                     <Box component="img" src={title.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", display: "block" }} />
                  </Box>
               )}
               <Box sx={{ minWidth: 0, flex: 1 }}>
                  {/* Длинное название переносится на несколько строк, а не обрезается */}
                  <InputBase
                     defaultValue={lot.name}
                     key={lot.name}
                     onBlur={(e) => e.target.value !== lot.name && onRename(e.target.value)}
                     onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.target.blur())}
                     multiline
                     fullWidth
                     slotProps={{ input: { "aria-label": "Название лота" } }}
                     sx={{ fontSize: { xs: 16, sm: 18 }, fontWeight: 500, color: color.textSoft, p: 0, lineHeight: 1.3 }}
                  />
                  {title && (
                     <Box
                        component="button"
                        type="button"
                        onClick={() => onTitle(title)}
                        sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, p: 0, border: 0, bgcolor: "transparent", color: color.gold, font: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer", opacity: 0.85, "&:hover": { opacity: 1, textDecoration: "underline" } }}
                     >
                        <RiEyeLine size={13} />
                        {title.title !== lot.name ? `${title.title}${title.year ? ", " + title.year : ""} — ` : ""}
                        {watchedLabel(title)}
                     </Box>
                  )}
               </Box>
            </Stack>
            <Stack direction="row" sx={{ gridArea: "sum", alignItems: "baseline", justifyContent: "flex-end", gap: 0.5 }}>
               <InputBase
                  defaultValue={formatSum(lot.sum)}
                  key={lot.sum}
                  onFocus={(e) => e.target.select()}
                  onInput={(e) => (e.target.value = e.target.value.replace(/[^\d\s ]/g, ""))}
                  onBlur={(e) => {
                     const value = digitsOnly(e.target.value);
                     const sum = value === "" || value === "0" ? 0 : parseSum(value);
                     if (sum !== null && sum !== lot.sum) onSum(sum);
                     else e.target.value = formatSum(lot.sum);
                  }}
                  onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
                  slotProps={{ input: { inputMode: "numeric", "aria-label": "Сумма лота", style: { textAlign: "right" } } }}
                  sx={{ fontSize: { xs: 17, sm: 20 }, fontWeight: 600, color: "#fff", width: { xs: 96, sm: 120 }, ...NUMBERS }}
               />
               <Typography sx={{ color: color.muted }}>₽</Typography>
            </Stack>
            <Stack direction="row" sx={{ gridArea: "add", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
               <Box
                  component="form"
                  onSubmit={(e) => {
                     e.preventDefault();
                     const value = parseSum(plus);
                     if (value) onAdd(value);
                     setPlus("");
                  }}
                  sx={{ display: "flex", gap: 0.5 }}
               >
                  <Field size="sm" value={plus} onChange={(e) => setPlus(digitsOnly(e.target.value))} placeholder="+ ₽" inputProps={{ inputMode: "numeric", "aria-label": "Добавить сумму" }} sx={{ height: 34, fontSize: 15, width: 76 }} />
                  <IconBtn size="sm" type="submit" aria-label="Добавить сумму" sx={{ width: 34, height: 34 }}>
                     <RiAddLine size={18} />
                  </IconBtn>
               </Box>
               <Tooltip title="Где смотреть">
                  <IconBtn size="sm" tone="ghost" aria-label="Где смотреть" onClick={onCinema} sx={{ width: 34, height: 34 }}>
                     <RiFilmLine size={18} />
                  </IconBtn>
               </Tooltip>
            </Stack>
         </Box>
         <IconBtn data-remove size="sm" tone="ghost" aria-label="Удалить лот" onClick={onRemove} sx={{ width: 30, height: 30, flex: "none", color: color.muted, "&:hover": { color: "#fff" } }}>
            <RiCloseLine size={18} />
         </IconBtn>
      </Stack>
   );
}

/*
 * Пустой лот на 0 ₽ (по умолчанию их 7). Выглядит как лот: место, 0%, название, сумма. Впиши название
 * (подсказки — как в поле сверху) и, если надо, сумму — когда уйдёшь из строки или нажмёшь Enter, станет настоящим лотом.
 */
function BlankLot({ place, titles, onAdd, onShowTitle }) {
   const [name, setName] = useState("");
   const [amount, setAmount] = useState("");
   const hint = useHints(titles, name);
   const accent = PLACES[place];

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
      <Stack
         component="li"
         direction="row"
         // Строка стала лотом, когда фокус ушёл из неё совсем (переход к сумме — не считается)
         onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && create()}
         sx={{ alignItems: "center", gap: 0.75 }}
      >
         <Box
            ref={hint.box}
            sx={{
               position: "relative",
               flex: 1,
               minWidth: 0,
               display: "grid",
               gridTemplateColumns: { xs: "40px minmax(0,1fr) auto", sm: "48px minmax(0,1fr) auto" },
               alignItems: "center",
               columnGap: 1.25,
               minHeight: 56,
               py: 0.75,
               px: 1,
               borderRadius: `${radius.md}px`,
               border: `2px solid ${accent ? alpha(accent, 0.35) : "transparent"}`,
               bgcolor: alpha("#1c1c1e", 0.6),
               "&:focus-within": { bgcolor: alpha("#1c1c1e", 0.9) },
            }}
         >
            <Stack sx={{ alignItems: "center", lineHeight: 1, color: accent || color.muted, opacity: 0.6 }}>
               <Typography sx={{ fontWeight: 600, fontSize: 18, color: "inherit", ...NUMBERS }}>{place + 1}</Typography>
               <Typography sx={{ fontSize: 11, fontWeight: 500, color: "inherit", ...NUMBERS }}>0%</Typography>
            </Stack>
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
               placeholder="Название лота"
               fullWidth
               slotProps={{ input: { "aria-label": `Лот ${place + 1}: название`, autoComplete: "off" } }}
               sx={{ fontSize: { xs: 16, sm: 18 }, fontWeight: 500, color: color.textSoft, p: 0, "& input::placeholder": { color: alpha("#fff", 0.28), opacity: 1 } }}
            />
            <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "flex-end", gap: 0.5 }}>
               <InputBase
                  value={amount}
                  onChange={(e) => setAmount(digitsOnly(e.target.value))}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), create(true), e.currentTarget.closest("li").querySelector("input").focus())}
                  placeholder="0"
                  slotProps={{ input: { inputMode: "numeric", "aria-label": `Лот ${place + 1}: сумма`, "data-amount": true, style: { textAlign: "right" } } }}
                  sx={{ fontSize: { xs: 17, sm: 20 }, fontWeight: 600, color: "#fff", width: { xs: 96, sm: 120 }, "& input::placeholder": { color: alpha("#fff", 0.35), opacity: 1 }, ...NUMBERS }}
               />
               <Typography sx={{ color: color.muted }}>₽</Typography>
            </Stack>
            {hint.shown && <HintList hint={hint} onPick={pick} onShowTitle={onShowTitle} sx={{ left: { xs: 48, sm: 58 }, right: 140 }} />}
         </Box>
         <Box sx={{ width: 30, flex: "none" }} />
      </Stack>
   );
}

// Сколько идёт аук (с первого старта таймера) или сколько он занял
function Duration({ startedAt, endedAt }) {
   const [, tick] = useState(0);
   useEffect(() => {
      if (!startedAt || endedAt) return;
      const timer = setInterval(() => tick((n) => n + 1), 1000);
      return () => clearInterval(timer);
   }, [startedAt, endedAt]);
   if (!startedAt) return null;
   return <span>{endedAt ? `Аук занял: ${formatSpan(endedAt - startedAt)}` : `Аук идёт: ${formatSpan(Date.now() - startedAt)}`}</span>;
}

// «Картинка»: свой фон аукциона. Картинка уменьшается до 1920 px и хранится в этом браузере
function BackgroundButton({ value, onChange }) {
   const input = useRef(null);
   const [error, setError] = useState("");
   const pick = (file) => {
      if (!file) return;
      const image = new Image();
      image.onload = () => {
         const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
         const canvas = document.createElement("canvas");
         canvas.width = Math.round(image.width * scale);
         canvas.height = Math.round(image.height * scale);
         canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
         const url = canvas.toDataURL("image/jpeg", 0.82);
         URL.revokeObjectURL(image.src);
         try {
            localStorage.setItem(BACKGROUND_KEY, url);
            setError("");
         } catch {
            setError("Картинка не поместилась в память браузера — возьми поменьше");
         }
         onChange(url);
      };
      image.onerror = () => setError("Это не картинка");
      image.src = URL.createObjectURL(file);
   };
   return (
      <>
         <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0])} />
         <Btn size="sm" onClick={() => input.current.click()}>
            {value ? "Другая картинка" : "Картинка"}
         </Btn>
         {value && (
            <Btn
               size="sm"
               tone="ghost"
               onClick={() => {
                  try {
                     localStorage.removeItem(BACKGROUND_KEY);
                  } catch {
                     // нечего убирать
                  }
                  onChange("");
               }}
            >
               Убрать картинку
            </Btn>
         )}
         {error && <Typography sx={{ color: color.red, fontSize: 13 }}>{error}</Typography>}
      </>
   );
}

// Зона раскладки: в обычном режиме — пустое место (сюда в OBS ставится чат, камера…), в «Разметке» — рамка с названием
function Zone({ label, editing, center = false, sx, children }) {
   return (
      <Box
         aria-label={children ? undefined : label}
         sx={{
            position: "relative",
            minHeight: 0,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            borderRadius: `${radius.md}px`,
            outline: editing ? "2px dashed rgba(255,255,255,0.55)" : "2px dashed transparent",
            outlineOffset: center ? 6 : 0,
            bgcolor: editing && !center ? alpha("#fff", 0.04) : "transparent",
            transition: "outline-color .3s, background-color .3s",
            ...sx,
         }}
      >
         {editing && (
            <Typography sx={{ position: "absolute", top: center ? 0 : "50%", left: "50%", transform: center ? "translate(-50%, -50%)" : "translate(-50%, -50%)", px: 1, borderRadius: 1, bgcolor: center ? "primary.main" : "transparent", color: center ? "#fff" : alpha("#fff", 0.8), fontSize: center ? 12 : 18, fontWeight: 600, letterSpacing: "1px", textTransform: "uppercase", pointerEvents: "none", zIndex: 2 }}>
               {label}
            </Typography>
         )}
         {children}
      </Box>
   );
}

/*
 * «Разметка»: ручки на границах колонок. Тянешь вертикальные — меняется ширина Чата и правой колонки,
 * горизонтальную — где кончается Нейросеть и начинается Камера. Esc или «Разметка» ещё раз — выйти.
 * Ручки сидят внутри «прилипших» колонок, поэтому видны при любой прокрутке.
 */
function DragHandle({ kind, layout, onChange, gridEl, rightEl }) {
   const drag = (event) => {
      event.preventDefault();
      const grid = gridEl.current;
      const style = getComputedStyle(grid);
      const box = grid.getBoundingClientRect();
      const left = box.left + parseFloat(style.paddingLeft);
      const width = box.width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const column = rightEl.current.getBoundingClientRect();
      const clamp = (v, min, max) => Math.round(Math.min(max, Math.max(min, v)) * 10) / 10;
      const move = (e) => {
         const x = ((e.clientX - left) / width) * 100;
         if (kind === "left") onChange((l) => ({ ...l, left: clamp(x, 8, 40) }));
         if (kind === "right") onChange((l) => ({ ...l, right: clamp(100 - x, 10, 40) }));
         if (kind === "split") onChange((l) => ({ ...l, split: clamp(((e.clientY - column.top) / column.height) * 100, 15, 80) }));
      };
      const up = () => {
         window.removeEventListener("pointermove", move);
         window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
   };

   const vertical = { top: 0, bottom: 0, width: 16, cursor: "col-resize" };
   const place = {
      left: { ...vertical, right: -16 },
      right: { ...vertical, left: -16 },
      split: { left: 0, right: 0, top: `calc(${layout.split}% - 2px)`, height: 16, cursor: "row-resize" },
   }[kind];
   const bar = kind === "split" ? { width: 64, height: 6 } : { width: 6, height: 64 };

   return (
      <Box
         onPointerDown={drag}
         role="separator"
         aria-label={kind === "split" ? "Граница Нейросеть / Камера" : kind === "left" ? "Граница Чат / Аук" : "Граница Аук / правая колонка"}
         sx={{ position: "absolute", zIndex: 5, display: "grid", placeItems: "center", touchAction: "none", ...place }}
      >
         {/* Видимая «ручка» */}
         <Box sx={{ ...bar, borderRadius: 4, bgcolor: "primary.main", boxShadow: "0 0 0 3px rgba(0,0,0,.5)", transition: "transform .15s", "*:hover > &": { transform: "scale(1.3)" } }} />
      </Box>
   );
}

// Победитель: крупно, сумма, доля, сколько занял аук — и хлопушки
function Winner({ lot, took, total, onClose }) {
   const ref = useRef(null);
   useEffect(() => {
      if (!ref.current) return;
      const stop = confetti(ref.current);
      if (reducedMotion()) return stop;
      const tl = gsap.timeline();
      tl.fromTo(ref.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
         .fromTo(ref.current.querySelector("[data-name]"), { scale: 0.3, autoAlpha: 0, rotationX: -70 }, { scale: 1, autoAlpha: 1, rotationX: 0, duration: 0.9, ease: "back.out(1.8)" }, "-=0.05")
         .fromTo(ref.current.querySelectorAll("[data-pop]"), { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.5 }, "-=0.4")
         .to(ref.current.querySelector("[data-name]"), { textShadow: "0 0 40px rgba(255,215,0,.7)", repeat: 3, yoyo: true, duration: 0.6 });
      return () => {
         tl.kill();
         stop();
      };
   }, []);
   return (
      <Box ref={ref} role="dialog" aria-label="Победитель" sx={{ position: "fixed", inset: 0, zIndex: 1300, display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.85), backdropFilter: "blur(8px)", textAlign: "center", p: 3, overflow: "hidden", perspective: "800px" }}>
         <Box sx={{ position: "relative", zIndex: 1 }}>
            <Typography data-pop sx={{ color: color.muted, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase" }}>
               Победитель
            </Typography>
            <Typography data-name sx={{ fontWeight: 600, fontSize: { xs: 44, md: 88 }, lineHeight: 1.05, color: color.gold, my: 2, wordBreak: "break-word" }}>
               {lot.name}
            </Typography>
            <Typography data-pop sx={{ fontSize: { xs: 28, md: 40 }, fontWeight: 600, ...NUMBERS }}>
               {formatSum(lot.sum)} ₽
               {total > 0 && (
                  <Box component="span" sx={{ color: color.muted, fontWeight: 500 }}>
                     {" "}
                     · {Math.round((lot.sum / total) * 100)}%
                  </Box>
               )}
            </Typography>
            {took > 0 && (
               <Typography data-pop sx={{ mt: 1, color: alpha("#fff", 0.75), fontSize: 18 }}>
                  Аук занял {formatSpan(took)}
               </Typography>
            )}
            <Box data-pop sx={{ mt: 4 }}>
               <Btn tone="accent" size="lg" onClick={onClose}>
                  Закрыть
               </Btn>
            </Box>
         </Box>
      </Box>
   );
}

/*
 * Хлопушки: из двух нижних углов вылетают конфетти и падают вниз. Без библиотек — кусочки и GSAP.
 * Возвращает функцию «убрать».
 */
function confetti(container, pieces = 160) {
   const colors = [color.gold, "#ff3b30", "#22c55e", "#3b82f6", "#a855f7", "#ffffff", "#ff922b"];
   const layer = document.createElement("div");
   layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:0";
   container.appendChild(layer);
   const width = container.clientWidth;
   const height = container.clientHeight;
   const shots = [];
   for (let i = 0; i < pieces; i++) {
      const left = i % 2 === 0;
      const el = document.createElement("i");
      const size = 6 + Math.random() * 8;
      el.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size * (0.4 + Math.random() * 0.8)}px;background:${colors[i % colors.length]};border-radius:${Math.random() < 0.3 ? "50%" : "2px"}`;
      layer.appendChild(el);
      const x0 = left ? 0 : width;
      const peakX = x0 + (left ? 1 : -1) * (width * (0.15 + Math.random() * 0.45));
      const peakY = height * (0.05 + Math.random() * 0.45);
      const tl = gsap.timeline({ delay: Math.random() * 0.35 + (i < pieces / 2 ? 0 : 0.6) });
      tl.set(el, { x: x0, y: height, rotation: Math.random() * 360 })
         .to(el, { x: peakX, y: peakY, rotation: "+=" + (Math.random() * 720 - 360), duration: 0.9 + Math.random() * 0.4, ease: "power2.out" })
         .to(el, { x: peakX + (Math.random() * 160 - 80), y: height + 40, rotation: "+=" + Math.random() * 540, duration: 1.8 + Math.random() * 1.2, ease: "power1.in" })
         .to(el, { opacity: 0, duration: 0.3 }, "-=0.3");
      shots.push(tl);
   }
   const cleanup = setTimeout(() => layer.remove(), 6000);
   return () => {
      clearTimeout(cleanup);
      shots.forEach((t) => t.kill());
      layer.remove();
   };
}

// Окно тайтла, который уже смотрели: постер, год, оценки и записи (открываются в новой вкладке — аук не теряется)
function TitleDialog({ title, streamer, onClose, onCinema }) {
   const keep = useRef(title);
   if (title) keep.current = title;
   const t = keep.current;
   return (
      <Dialog open={Boolean(title)} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: "#141416", border: `1px solid ${color.border}`, borderRadius: `${radius.xl}px` } } }}>
         {t && (
            <Box sx={{ p: 2.5 }}>
               <Stack direction="row" sx={{ gap: 2, alignItems: "flex-start" }}>
                  <Box sx={{ width: 96, flex: "none", aspectRatio: "2 / 3", borderRadius: `${radius.md}px`, overflow: "hidden", bgcolor: color.cover }}>
                     {t.poster && <Box component="img" src={t.poster} alt="" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                     <Typography sx={{ color: color.gold, fontWeight: 600, fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>{watchedLabel(t)}</Typography>
                     <Typography sx={{ fontWeight: 600, fontSize: 26, lineHeight: 1.15, mt: 0.5 }}>{t.title}</Typography>
                     <Typography sx={{ color: color.muted, mt: 0.5 }}>
                        {[t.year, t.rating && `КП ${t.rating}`, t.zhmilRating != null && `${streamer ? streamer.name : "Стример"}: ${t.zhmilRating}`].filter(Boolean).join(" · ")}
                     </Typography>
                  </Box>
                  <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                     <RiCloseLine size={22} />
                  </IconBtn>
               </Stack>
               <Typography sx={{ mt: 2.5, mb: 1, fontWeight: 600 }}>Смотрели на {count(t.watch.length, "стриме", "стримах", "стримах")}</Typography>
               <Stack sx={{ gap: 0.5, maxHeight: 280, overflowY: "auto" }}>
                  {t.watch.map((w, i) => (
                     <Stack
                        key={w.stream.id + i}
                        direction="row"
                        component="a"
                        href={streamHref(w.stream.streamer || (streamer && streamer.id), w.stream.id)}
                        target="_blank"
                        rel="noopener"
                        sx={{ gap: 1.25, alignItems: "center", p: 0.75, borderRadius: `${radius.md}px`, color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.07) } }}
                     >
                        <Box sx={{ width: 96, flex: "none", aspectRatio: "16 / 9", borderRadius: `${radius.sm}px`, overflow: "hidden", bgcolor: color.cover }}>
                           {w.stream.image && <Box component="img" src={w.stream.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                           <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3 }}>
                              {w.stream.shortTitle || w.stream.title}
                           </Typography>
                           {w.stream.date && <Typography sx={{ fontSize: 12, color: color.muted }}>{formatDate(w.stream.date)}</Typography>}
                        </Box>
                     </Stack>
                  ))}
               </Stack>
               <Stack direction="row" sx={{ gap: 1, mt: 2, flexWrap: "wrap" }}>
                  <Btn tone="soft" href={titleHref(streamer ? streamer.id : "", t)} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />}>
                     Открыть в каталоге
                  </Btn>
                  <Btn tone="soft" onClick={() => onCinema(t.title)} startIcon={<RiFilmLine size={16} />}>
                     Где смотреть
                  </Btn>
               </Stack>
            </Box>
         )}
      </Dialog>
   );
}

/*
 * «Где смотреть»: в лоте часто кусок названия — уточняем через каталог и API Кинопоиска (ключ — на компьютере
 * в .env через /api/kp-search, или в настройках аукциона). Выбрал фильм — ссылки на кинотеатры и поиск в Яндексе.
 */
function CinemaDialog({ name, titles, settings, onClose, onSettings }) {
   const keep = useRef(name);
   if (name) keep.current = name;
   const [query, setQuery] = useState("");
   const [results, setResults] = useState([]);
   const [status, setStatus] = useState("");
   const [chosen, setChosen] = useState(null);

   useEffect(() => {
      if (!name) return;
      setQuery(name);
      setChosen(null);
      search(name);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [name]);

   async function search(text) {
      const local = matchTitles(titles, text, 4).map((t) => ({ kp: t.kp || null, name: t.title, year: t.year, poster: t.poster, local: true }));
      setResults(local);
      setChosen(local[0] || { name: text, kp: null });
      setStatus("Ищу на Кинопоиске…");
      const found = await kpSearch(text, settings.kpToken);
      if (found.error) return setStatus(found.error);
      const merged = [...local, ...found.docs.filter((d) => !local.some((l) => l.kp && l.kp === d.kp))].slice(0, 8);
      setResults(merged);
      setChosen((current) => (current && current.kp ? current : merged[0] || { name: text, kp: null }));
      setStatus(found.docs.length ? "" : "На Кинопоиске не нашлось — ищи по названию");
   }

   const target = chosen || { name: keep.current || "", kp: null };
   const link = (cinema) => {
      const template = target.kp && cinema.kpUrl ? cinema.kpUrl : cinema.url;
      return template.replace(/\{kp\}/g, target.kp || "").replace(/\{name\}/g, encodeURIComponent(target.name));
   };

   return (
      <Dialog open={Boolean(name)} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: "#141416", border: `1px solid ${color.border}`, borderRadius: `${radius.xl}px` } } }}>
         <Box sx={{ p: 2.5 }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1.5 }}>
               <Typography sx={{ flex: 1, fontWeight: 600, fontSize: 20 }}>Где смотреть</Typography>
               <IconBtn size="sm" tone="ghost" aria-label="Настройки" onClick={onSettings}>
                  <RiSettings3Line size={20} />
               </IconBtn>
               <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconBtn>
            </Stack>
            <Box component="form" onSubmit={(e) => (e.preventDefault(), search(query))} sx={{ display: "flex", gap: 1 }}>
               <Field value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Название фильма" inputProps={{ "aria-label": "Название фильма" }} sx={{ flex: 1 }} />
               <IconBtn type="submit" aria-label="Искать">
                  <RiSearch2Line size={20} />
               </IconBtn>
            </Box>
            {status && <Typography sx={{ color: color.muted, fontSize: 13, mt: 1 }}>{status}</Typography>}
            <Stack sx={{ gap: 0.5, mt: 1.5, maxHeight: 300, overflowY: "auto" }}>
               {results.map((r, i) => {
                  const on = chosen && chosen.name === r.name && chosen.kp === r.kp;
                  return (
                     <Stack
                        key={(r.kp || r.name) + i}
                        direction="row"
                        component="button"
                        type="button"
                        onClick={() => setChosen(r)}
                        aria-pressed={on}
                        sx={{ alignItems: "center", gap: 1.25, p: 0.75, border: 0, borderRadius: `${radius.md}px`, bgcolor: on ? alpha("#fff", 0.12) : "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}
                     >
                        <Box sx={{ width: 36, flex: "none", aspectRatio: "2 / 3", borderRadius: "4px", overflow: "hidden", bgcolor: color.cover }}>
                           {r.poster && <Box component="img" src={r.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                           <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{r.name}</Typography>
                           <Typography sx={{ color: color.muted, fontSize: 12 }}>{[r.year, r.kp && `КП ${r.kp}`, r.local && "есть в каталоге"].filter(Boolean).join(" · ")}</Typography>
                        </Box>
                     </Stack>
                  );
               })}
            </Stack>
            <Typography sx={{ mt: 2, mb: 1, fontSize: 13, color: color.muted }}>
               Открыть «{target.name}»{target.kp ? ` (КП ${target.kp})` : ""}:
            </Typography>
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
               {(settings.cinemas || CINEMAS).map((cinema) => (
                  <Btn key={cinema.name} tone="soft" href={link(cinema)} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={15} />}>
                     {cinema.name}
                  </Btn>
               ))}
            </Stack>
         </Box>
      </Dialog>
   );
}

// Поиск на Кинопоиске: сначала через сервер сайта (ключ из .env не уходит в браузер), иначе — ключом из настроек
async function kpSearch(text, token) {
   try {
      const response = await fetch("/api/kp-search?q=" + encodeURIComponent(text));
      if (response.ok) return { docs: (await response.json()).docs || [] };
   } catch {
      // сервера нет (Vercel) — пробуем напрямую
   }
   if (!token) return { error: "Нет ключа Кинопоиска — добавь его в настройках (шестерёнка) или KP_TOKEN в .env", docs: [] };
   try {
      const response = await fetch(KP_API + "?page=1&limit=8&query=" + encodeURIComponent(text), { headers: { "X-API-KEY": token, accept: "application/json" } });
      if (response.status === 401 || response.status === 403) return { error: "Ключ Кинопоиска не подошёл", docs: [] };
      if (!response.ok) return { error: "Кинопоиск ответил " + response.status, docs: [] };
      const docs = ((await response.json()).docs || []).map((d) => ({ kp: d.id, name: d.name || d.alternativeName || d.enName || text, year: d.year || null, poster: (d.poster && (d.poster.previewUrl || d.poster.url)) || null }));
      return { docs };
   } catch {
      return { error: "Кинопоиск не отвечает", docs: [] };
   }
}

// Настройки: ключ Кинопоиска (скрыт, можно показать) и кинотеатры — название и адрес с {name} / {kp}
function SettingsDialog({ open, settings, onChange, onClose }) {
   const [show, setShow] = useState(false);
   const cinemas = settings.cinemas || CINEMAS;
   const setCinema = (i, changes) => onChange({ ...settings, cinemas: cinemas.map((c, j) => (j === i ? { ...c, ...changes } : c)) });
   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: "#141416", border: `1px solid ${color.border}`, borderRadius: `${radius.xl}px` } } }}>
         <Box sx={{ p: 2.5 }}>
            <Stack direction="row" sx={{ alignItems: "center", mb: 2 }}>
               <Typography sx={{ flex: 1, fontWeight: 600, fontSize: 20 }}>Настройки аукциона</Typography>
               <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconBtn>
            </Stack>

            <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Ключ Кинопоиска</Typography>
            <Typography sx={{ color: color.muted, fontSize: 13, mb: 1 }}>
               Нужен для «Где смотреть», если сайт открыт не через npm start (там ключ берётся из .env). Бот @poiskkinodev_bot. Хранится только в этом браузере.
            </Typography>
            <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
               <Field
                  type={show ? "text" : "password"}
                  value={settings.kpToken || ""}
                  onChange={(e) => onChange({ ...settings, kpToken: e.target.value.trim() })}
                  placeholder="XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX"
                  inputProps={{ "aria-label": "Ключ Кинопоиска", autoComplete: "off", spellCheck: false }}
                  sx={{ flex: 1 }}
               />
               <IconBtn aria-label={show ? "Скрыть ключ" : "Показать ключ"} onClick={() => setShow(!show)}>
                  {show ? <RiEyeOffLine size={20} /> : <RiEyeLine size={20} />}
               </IconBtn>
            </Stack>

            <Typography sx={{ fontWeight: 600, mt: 3, mb: 0.5 }}>Кинотеатры</Typography>
            <Typography sx={{ color: color.muted, fontSize: 13, mb: 1 }}>
               {"{name}"} — название фильма, {"{kp}"} — номер на Кинопоиске. Второй адрес — если номер известен.
            </Typography>
            <Stack sx={{ gap: 1 }}>
               {cinemas.map((c, i) => (
                  <Stack key={i} direction="row" sx={{ gap: 1, alignItems: "center" }}>
                     <Field value={c.name} onChange={(e) => setCinema(i, { name: e.target.value })} inputProps={{ "aria-label": "Название" }} sx={{ width: 120, flex: "none" }} />
                     <Field value={c.url} onChange={(e) => setCinema(i, { url: e.target.value })} inputProps={{ "aria-label": "Адрес поиска" }} sx={{ flex: 1 }} />
                     <IconBtn size="sm" tone="ghost" aria-label="Убрать" onClick={() => onChange({ ...settings, cinemas: cinemas.filter((_, j) => j !== i) })}>
                        <RiCloseLine size={18} />
                     </IconBtn>
                  </Stack>
               ))}
            </Stack>
            <Stack direction="row" sx={{ gap: 1, mt: 1.5 }}>
               <Btn size="sm" tone="soft" startIcon={<RiAddLine size={16} />} onClick={() => onChange({ ...settings, cinemas: [...cinemas, { name: "Другой", url: "https://example.com/search?q={name}" }] })}>
                  Другой сайт
               </Btn>
               <Btn size="sm" tone="ghost" onClick={() => onChange({ ...settings, cinemas: CINEMAS })}>
                  Как было
               </Btn>
            </Stack>
         </Box>
      </Dialog>
   );
}

function PauseIcon() {
   return (
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
         <path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z" />
      </svg>
   );
}
