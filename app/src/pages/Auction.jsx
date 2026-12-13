/*
 * Помойный аукцион. Данные — под тем же ключом, что в lite (zhmil.auction): начал в одной версии — продолжил в другой.
 *
 *   Раскладка под OBS: три колонки — Чат, Аук и правая (Нейросеть + «Камера и настройки»). «Разметка» — зоны видны:
 *     границы колонок и Нейросеть/Камера тянутся мышкой, а сами блоки (Чат, Аук, Камера, Нейросеть) перетаскиваются
 *     за плашку с названием — бросил на другой блок, и они поменялись местами. «Сбросить» — всё как было.
 *     Разметка запоминается (zhmil.auction-layout) и переживает перезагрузку. Своего скролла у аука нет — листается
 *     вся страница, а Чат и правая колонка стоят на месте.
 *   «Камера и настройки» — внизу блока камеры все кнопки и сведения: время аука, банк, лоты · Назад · Вперёд ·
 *     Разметка · Правила · Очистить · Настройки (на телефоне — под лотами).
 *   Сверху комментарий, рядом — правила (кнопка «Вывести»), под ними таймер: ▶/⏸ слева, ↺ «Сброс» справа,
 *     ± время под ним. Вручную время не вписывается. Код таймера — auction/Timer.jsx.
 *   Лоты — во всю ширину (auction/Lots.jsx); новый лот — строка «+» над всеми лотами, ещё пустые строки (их число —
 *   в настройках) — под лотами.
 *   Выкуп: лот, набравший сумму выкупа (по умолчанию 20 000 ₽, у лота может быть своя), сразу побеждает; кнопка
 *     «Выкупить» у лота — то же вручную.
 *   Конец таймера — сразу экран победителя с салютом (auction/Winner.jsx). Донат после конца — «ПРАВИЛ НЕ ЗНАЛ».
 *   Настройки и формат данных — auction/Settings.jsx и auction/model.js.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import Tooltip from "@mui/material/Tooltip";
import Dialog from "@mui/material/Dialog";
import { alpha } from "@mui/material/styles";
import { Btn, AuctionBackdrop, color, radius } from "../kit";
import { useDecor, hasDecor } from "../lib/decor.js";
import { gsap, Flip, reducedMotion } from "../lib/gsap.js";
import { simplify, count } from "../lib/format.js";
import {
   STORAGE_KEY,
   BACKGROUND_KEY,
   DECOR_KEY,
   cleanDecor,
   LAYOUT_KEY,
   SETTINGS_KEY,
   HISTORY_LIMIT,
   DEFAULT_LAYOUT,
   loadSettings,
   loadState,
   readJson,
   writeJson,
   readText,
   writeText,
   cleanLayout,
   isDefaultLayout,
   round,
   sortedLots,
   findTitle,
   formatSum,
   formatMinutes,
   buyoutOf,
} from "./auction/model.js";
import { TimerHead, TimerControls, timeLeft } from "./auction/Timer.jsx";
import { LotRow, BlankLot } from "./auction/Lots.jsx";
import { TitleDialog, LotDialog, paper } from "./auction/Dialogs.jsx";
import SettingsDialog from "./auction/Settings.jsx";
import { Winner, LateDonation } from "./auction/Winner.jsx";
import { RiArrowGoBackLine, RiArrowGoForwardLine, RiDeleteBin6Line, RiSettings3Line, RiLayoutMasonryLine, RiDragMove2Line, RiRestartLine, RiFileList3Line, RiTimeLine, RiAuctionLine, RiWallet3Line, RiStackLine } from "../lib/icons.js";

const ZONE_LABELS = { chat: "Чат", auc: "Аук", ai: "Нейросеть", cam: "Камера и настройки" };

export default function Auction({ data, streamer }) {
   const [settings, setSettings] = useState(loadSettings);
   const [state, setState] = useState(() => loadState(settings));
   const [background, setBackgroundState] = useState(() => readText(BACKGROUND_KEY));
   // Узор из Telegram: свой (этот браузер) или общий для сайта (менеджер /app/decor). Картинка главнее
   const [ownDecor, setOwnDecor] = useState(() => cleanDecor(readJson(DECOR_KEY, null)) || null);
   const siteDecor = useDecor().auction;
   const decor = ownDecor || (hasDecor(siteDecor) ? siteDecor : null);
   const [editing, setEditing] = useState(false); // «Разметка»
   const [layout, setLayout] = useState(() => cleanLayout(readJson(LAYOUT_KEY, {})));
   const [winner, setWinner] = useState(null);
   const [late, setLate] = useState(null); // донат после конца таймера: { name, amount }
   const [shownTitle, setShownTitle] = useState(null);
   const [lotTarget, setLotTarget] = useState(null); // «Где смотреть / ссылка лота»: { name, lotId? }
   const [buyoutAsk, setBuyoutAsk] = useState(null); // лот, который выкупают вручную (подтверждение)
   const [settingsOpen, setSettingsOpen] = useState(false);
   const listEl = useRef(null);
   const gridEl = useRef(null);
   const flipState = useRef(null);
   const stateRef = useRef(state);
   stateRef.current = state;
   const titles = data && data.titles;

   useEffect(() => void writeJson(STORAGE_KEY, state), [state]);
   useEffect(() => void writeJson(LAYOUT_KEY, layout), [layout]);
   useEffect(() => void writeJson(SETTINGS_KEY, settings), [settings]);
   useEffect(() => {
      if (!editing) return;
      const onKey = (e) => e.key === "Escape" && setEditing(false);
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [editing]);

   // Фон хранится отдельно (большая картинка); false — не влезла в память браузера
   const setBackground = (value) => {
      const ok = writeText(BACKGROUND_KEY, value);
      if (ok) setBackgroundState(value);
      return ok;
   };

   const setDecor = (value) => {
      const next = cleanDecor(value) || null;
      setOwnDecor(next);
      writeText(DECOR_KEY, next ? JSON.stringify(next) : "");
   };

   // ---------- таймер ----------
   const timer = state.timer;
   const running = Boolean(timer.endsAt);
   const defaultMs = settings.durationMin * 60000;
   const setTimer = (next, extra = {}) => setState((s) => ({ ...s, ...extra, timer: { ...s.timer, ...next } }));

   const toggle = () => {
      const left = timeLeft(timer);
      if (running) return setTimer({ ms: left, endsAt: null });
      if (left <= 0) return;
      setState((s) => ({
         ...s,
         timer: { ...s.timer, ms: left, endsAt: Date.now() + left },
         // Первый старт — начало аука (после прошлого победителя — новый аук)
         startedAt: !s.startedAt || s.endedAt ? Date.now() : s.startedAt,
         endedAt: null,
      }));
   };
   // ± время. Добавили время после конца — аук продолжается (донаты снова принимаются)
   const addTime = (seconds) => {
      const delta = seconds * 1000;
      if (running) return setTimer({ endsAt: Math.max(Date.now(), timer.endsAt + delta) });
      const ms = Math.max(0, timer.ms + delta);
      setTimer({ ms }, ms > 0 ? { endedAt: null } : {});
   };
   // Сброс — к длительности из настроек. После конца аука — заодно новый аук
   const reset = () => setTimer({ ms: defaultMs, endsAt: null }, state.endedAt ? { startedAt: null, endedAt: null } : {});

   // Конец: по таймеру — победитель первый лот; выкуп — этот лот. Без перебора слотов: сразу победа и салют
   const finish = (buyoutLotId = null) => {
      const s = stateRef.current;
      const lots = sortedLots(s.lots);
      const endedAt = Date.now();
      setState((prev) => ({ ...prev, timer: { ...prev.timer, ms: 0, endsAt: null }, endedAt }));
      if (!lots.length) return;
      const total = lots.reduce((n, l) => n + l.sum, 0);
      setWinner({ lotId: buyoutLotId || lots[0].id, buyout: Boolean(buyoutLotId), took: s.startedAt ? endedAt - s.startedAt : 0, total, lots: lots.length });
   };

   // ---------- лоты ----------
   const ended = Boolean(state.endedAt) && !running;
   const lateCheck = (amount, name) => {
      if (amount > 0 && Boolean(stateRef.current.endedAt) && !stateRef.current.timer.endsAt) setLate({ amount, name });
   };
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
      lateCheck(sum, existing ? existing.name : name.trim());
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

   // Выкуп: лот, сумма которого только что дошла до выкупа (а аук ещё идёт), сразу побеждает
   const prevSums = useRef(null);
   useEffect(() => {
      const before = prevSums.current;
      prevSums.current = new Map(state.lots.map((l) => [l.id, l.sum]));
      if (!before || state.endedAt || winner) return;
      const hit = state.lots.find((l) => {
         const limit = buyoutOf(l, settings);
         return limit > 0 && l.sum >= limit && (before.get(l.id) ?? 0) < limit;
      });
      if (hit) finish(hit.id);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [state.lots]);

   // Лоты переезжают на новые места плавно
   useLayoutEffect(() => {
      if (!flipState.current) return;
      Flip.from(flipState.current, { duration: 0.45, ease: "power2.inOut", absolute: false, onEnter: (els) => gsap.fromTo(els, { autoAlpha: 0, scale: 0.97 }, { autoAlpha: 1, scale: 1, duration: 0.3 }) });
      flipState.current = null;
   }, [state.lots]);

   const lots = useMemo(() => sortedLots(state.lots), [state.lots]);
   const total = lots.reduce((n, lot) => n + lot.sum, 0);

   // Пустые строки: у каждой свой ключ, чтобы строка, в которую ты перешёл, не прыгала, когда соседняя стала лотом.
   // Одна пустая есть всегда — через неё добавляется новый лот (отдельной формы нет)
   const blankKeys = useRef([]);
   const blankSeq = useRef(0);
   const blankCount = Math.max(1, settings.blankLots - lots.length);
   while (blankKeys.current.length < blankCount) blankKeys.current.push(blankSeq.current++);
   const addFromBlank = (key) => (name, sum, stay) => {
      // Enter — строка остаётся под курсором (уезжает на место ниже); ушёл мышкой — строка становится лотом
      if (!stay) blankKeys.current = blankKeys.current.filter((k) => k !== key);
      addLot(name, sum);
   };

   const winnerLot = winner && (state.lots.find((l) => l.id === winner.lotId) || null);
   const targetLot = lotTarget && lotTarget.lotId ? state.lots.find((l) => l.id === lotTarget.lotId) || null : null;
   const rules = settings.rules.trim();
   const showRules = settings.showRules && Boolean(rules);

   // ---------- «Камера и настройки»: сведения и кнопки ----------
   // Блок незаметный: без рамки и фона и уже своей зоны — его целиком закрывает камера в OBS, зрители его не видят
   const tool = { color: color.text, fontWeight: 600, "&:hover": { bgcolor: alpha("#fff", 0.08), color: "#fff" }, "&.Mui-disabled": { color: color.text, opacity: 0.35 } };
   const controls = (
      <Stack role="toolbar" aria-label="Управление аукционом" sx={{ gap: 0.5, width: "84%", maxWidth: 1, mx: "auto", p: 0.5, border: 0, bgcolor: "transparent" }}>
         {/* Сведения об ауке: время, банк, лоты */}
         <Stats startedAt={state.startedAt} endedAt={state.endedAt} total={total} lots={lots.length} buyout={settings.buyout} />
         <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap", alignItems: "center", justifyContent: "center" }}>
            <Tooltip title="Отменить последнее действие с лотами" describeChild>
               <span>
                  <Btn size="sm" tone="ghost" onClick={() => moveHistory(-1)} disabled={state.historyIndex === 0} startIcon={<RiArrowGoBackLine size={16} />} sx={tool}>
                     Назад
                  </Btn>
               </span>
            </Tooltip>
            <Tooltip title="Вернуть отменённое" describeChild>
               <span>
                  <Btn size="sm" tone="ghost" onClick={() => moveHistory(1)} disabled={state.historyIndex >= state.history.length - 1} startIcon={<RiArrowGoForwardLine size={16} />} sx={tool}>
                     Вперёд
                  </Btn>
               </span>
            </Tooltip>
            <Tooltip title="Зоны под OBS: тяни границы, перетаскивай блоки за плашку с названием. Esc — выйти" describeChild>
               <Btn size="sm" tone={editing ? "tonal" : "ghost"} onClick={() => setEditing(!editing)} aria-pressed={editing} startIcon={<RiLayoutMasonryLine size={16} />} sx={editing ? undefined : tool}>
                  Разметка
               </Btn>
            </Tooltip>
            {(editing || !isDefaultLayout(layout)) && (
               <Tooltip title="Вернуть блоки и размеры как было" describeChild>
                  <span>
                     <Btn size="sm" tone="ghost" onClick={() => setLayout({ ...DEFAULT_LAYOUT, order: DEFAULT_LAYOUT.order.slice() })} disabled={isDefaultLayout(layout)} startIcon={<RiRestartLine size={16} />} sx={tool}>
                        Сбросить
                     </Btn>
                  </span>
               </Tooltip>
            )}
            <Tooltip title={rules ? (showRules ? "Убрать правила с экрана" : "Вывести правила рядом с комментарием") : "Сначала напиши правила в настройках"} describeChild>
               <span>
                  <Btn size="sm" tone={showRules ? "tonal" : "ghost"} disabled={!rules} onClick={() => setSettings((s) => ({ ...s, showRules: !s.showRules }))} aria-pressed={showRules} startIcon={<RiFileList3Line size={16} />} sx={showRules ? undefined : tool}>
                     {showRules ? "Убрать правила" : "Вывести правила"}
                  </Btn>
               </span>
            </Tooltip>
            <Btn size="sm" tone="ghost" onClick={clearAll} disabled={!state.lots.length} startIcon={<RiDeleteBin6Line size={16} />} sx={{ ...tool, color: "#ff6b6b", "&:hover": { bgcolor: alpha(color.red, 0.12), color: "#ff8a8a" } }}>
               Очистить
            </Btn>
            <Btn size="sm" tone="ghost" onClick={() => setSettingsOpen(true)} startIcon={<RiSettings3Line size={16} />} sx={tool}>
               Настройки
            </Btn>
         </Stack>
      </Stack>
   );

   const center = (
      <Stack sx={{ width: 1, maxWidth: 880, mx: "auto", gap: 1, minWidth: 0 }}>
         {/* Комментарий и правила — над таймером, рядом друг с другом */}
         <Box sx={{ display: "grid", gridTemplateColumns: showRules ? { xs: "1fr", md: "minmax(0, 1fr) minmax(0, 0.9fr)" } : "1fr", gap: { xs: 1, md: 2 }, alignItems: "start" }}>
            <Comment value={state.comment} settings={settings.comment} onChange={(comment) => setState((s) => ({ ...s, comment }))} />
            {showRules && (
               <Box sx={{ px: 1.5, py: 1, borderRadius: `${radius.md}`, bgcolor: alpha("#141416", 0.8), border: `1px solid ${color.border}`, maxHeight: 132, overflowY: "auto" }}>
                  <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: color.muted }}>Правила</Typography>
                  <Typography sx={{ fontSize: 14.5, lineHeight: 1.4, whiteSpace: "pre-wrap", color: alpha("#fff", 0.9) }}>{rules}</Typography>
               </Box>
            )}
         </Box>
         <TimerHead timer={timer} scale={settings.timerScale} onToggle={toggle} onReset={reset} onEnd={() => finish()} resetLabel={`Сброс — ${settings.durationMin} мин`} />
         <TimerControls onAdd={addTime} />

         <Box component="ol" ref={listEl} aria-label="Лоты" sx={{ listStyle: "none", m: 0, mt: 0.75, p: 0, display: "flex", flexDirection: "column", gap: 0.875 }}>
            {/* Новый лот — над всеми лотами */}
            <BlankLot key={"blank" + blankKeys.current[0]} place={lots.length} adding titles={titles} onAdd={addFromBlank(blankKeys.current[0])} onShowTitle={setShownTitle} />
            {lots.map((lot, i) => (
               <LotRow
                  key={lot.id}
                  lot={lot}
                  place={i}
                  share={total ? lot.sum / total : 0}
                  title={findTitle(titles, lot.name)}
                  onTitle={setShownTitle}
                  onLink={() => setLotTarget({ name: lot.name, lotId: lot.id })}
                  onRename={(value) => (value.trim() ? updateLot(lot.id, { name: value.trim() }) : null)}
                  onSum={(value) => (lateCheck(value - lot.sum, lot.name), updateLot(lot.id, { sum: value }))}
                  onAdd={(value) => (lateCheck(value, lot.name), updateLot(lot.id, { sum: round(lot.sum + value) }))}
                  onRemove={() => commit(state.lots.filter((l) => l.id !== lot.id))}
               />
            ))}
            {blankKeys.current.slice(1, blankCount).map((key, i) => (
               <BlankLot key={"blank" + key} place={lots.length + i} titles={titles} onAdd={addFromBlank(key)} onShowTitle={setShownTitle} />
            ))}
         </Box>
         {ended && (
            <Typography sx={{ textAlign: "center", color: color.muted, fontSize: 13 }}>
               Таймер кончился — донаты не принимаются. «Сброс» или + время — продолжить
            </Typography>
         )}
         {/* Телефон и узкий экран: кнопки под списком */}
         <Box sx={{ display: { xs: "flex", lg: "none" }, justifyContent: "center", mt: 1 }}>{controls}</Box>
      </Stack>
   );

   // ---------- раскладка ----------
   // Чат и правая колонка стоят на месте, пока листается страница; колонка с Ауком — нет
   const sticky = { position: "sticky", top: "calc(var(--header-h) + 8px)", height: "calc(100dvh - var(--header-h) - 16px)" };
   const order = layout.order;
   const aucAt = order.indexOf("auc");
   const widthOf = (col) => (col === "auc" ? "minmax(0, 1fr)" : `${col === "chat" ? layout.left : layout.right}%`);
   const drag = useZoneDrag(layout, setLayout);
   const zoneProps = (id) => ({ id, label: ZONE_LABELS[id], editing, drag });
   const handle = (col) => {
      if (!editing || col === "auc") return null;
      const at = order.indexOf(col);
      return <DragHandle edge={at < aucAt ? "right" : "left"} onWidth={(w) => setLayout((l) => ({ ...l, [col === "chat" ? "left" : "right"]: Math.round(Math.min(40, Math.max(col === "chat" ? 8 : 10, w)) * 10) / 10 }))} gridEl={gridEl} />;
   };
   const top = layout.camTop ? "cam" : "ai";
   const bottom = layout.camTop ? "ai" : "cam";
   const columns = {
      chat: (
         <Zone key="chat" {...zoneProps("chat")} sx={{ display: { xs: "none", lg: "flex" }, ...sticky }}>
            {handle("chat")}
         </Zone>
      ),
      auc: (
         <Zone key="auc" {...zoneProps("auc")} center>
            {center}
         </Zone>
      ),
      side: (
         <Stack key="side" sx={{ display: { xs: "none", lg: "flex" }, gap: 1.5, minHeight: 0, position: "relative", ...sticky }}>
            <Zone {...zoneProps(top)} sx={{ flex: `0 0 calc(${layout.split}% - 6px)` }}>
               {top === "cam" && <Box sx={{ mt: "auto" }}>{controls}</Box>}
            </Zone>
            <Zone {...zoneProps(bottom)} sx={{ flex: 1 }}>
               {bottom === "cam" && <Box sx={{ mt: "auto" }}>{controls}</Box>}
            </Zone>
            {handle("side")}
            {editing && <SplitHandle onSplit={(split) => setLayout((l) => ({ ...l, split }))} split={layout.split} />}
         </Stack>
      ),
   };

   return (
      <Box sx={{ position: "relative", isolation: "isolate" }}>
         {/* Своя картинка — фоном под всем аукционом, приглушённая */}
         {background && (
            <Box aria-hidden sx={{ position: "fixed", inset: 0, zIndex: -1, backgroundImage: `url("${background}")`, backgroundSize: "cover", backgroundPosition: "center", "&::after": { content: '""', position: "absolute", inset: 0, bgcolor: alpha("#000", 0.62) } }} />
         )}
         {/* Или узор из Telegram во весь экран: лого в центре, кольца вокруг (цветной — приглушён, чтобы лоты читались) */}
         {!background && decor && (
            <AuctionBackdrop decor={decor} aria-hidden sx={{ position: "fixed", inset: 0, zIndex: -1, bgcolor: "transparent" }}>
               {decor.tint === "color" && <Box sx={{ position: "absolute", inset: 0, bgcolor: alpha("#000", 0.45) }} />}
            </AuctionBackdrop>
         )}

         <Box
            ref={gridEl}
            sx={{
               display: "grid",
               gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: order.map(widthOf).join(" ") },
               alignItems: "start",
               gap: 2,
               px: { xs: 1.5, md: 2 },
               pt: { xs: 0.75, md: 1 },
               pb: { xs: 1.5, md: 2 },
               minHeight: "calc(100dvh - var(--header-h) - var(--bottom-nav-h))",
            }}
         >
            {order.map((col) => columns[col])}
         </Box>

         {winner && winnerLot && (
            <Winner lot={winnerLot} title={findTitle(titles, winnerLot.name)} total={winner.total} took={winner.took} lots={winner.lots} buyout={winner.buyout} settings={settings} streamer={streamer} onClose={() => setWinner(null)} />
         )}
         {late && (
            <LateDonation
               info={late}
               rules={rules}
               onKeep={() => setLate(null)}
               onUndo={() => {
                  moveHistory(-1);
                  setLate(null);
               }}
            />
         )}
         <BuyoutDialog
            lot={buyoutAsk}
            buyout={buyoutAsk ? buyoutOf(buyoutAsk, settings) : 0}
            onClose={() => setBuyoutAsk(null)}
            onConfirm={() => {
               const lot = buyoutAsk;
               setBuyoutAsk(null);
               finish(lot.id);
            }}
         />
         <TitleDialog title={shownTitle} streamer={streamer} onClose={() => setShownTitle(null)} onCinema={(name) => setLotTarget({ name })} />
         <LotDialog target={lotTarget} lot={targetLot} titles={titles} settings={settings} onClose={() => setLotTarget(null)} onSettings={() => setSettingsOpen(true)} onLot={updateLot} />
         <SettingsDialog open={settingsOpen} settings={settings} background={background} decor={ownDecor} siteDecor={hasDecor(siteDecor) ? siteDecor : null} onChange={setSettings} onBackground={setBackground} onDecor={setDecor} onClose={() => setSettingsOpen(false)} />
      </Box>
   );
}

// Время аука (идёт — живое, кончился — сколько занял), банк и число лотов. Время — без секунд
function Stats({ startedAt, endedAt, total, lots, buyout }) {
   const [, tick] = useState(0);
   useEffect(() => {
      if (!startedAt || endedAt) return;
      const id = setInterval(() => tick((n) => n + 1), 15000);
      return () => clearInterval(id);
   }, [startedAt, endedAt]);
   const item = (icon, value, label) => (
      <Stack direction="row" title={label} sx={{ alignItems: "center", gap: 0.5, minWidth: 0 }}>
         <Box component="span" sx={{ display: "inline-flex", color: color.muted }}>
            {icon}
         </Box>
         <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
            {value}
         </Box>
      </Stack>
   );
   return (
      <Stack direction="row" sx={{ gap: { xs: 1.5, md: 2 }, justifyContent: "center", flexWrap: "wrap", fontSize: 14, color: "#fff", px: 0.5 }}>
         {item(<RiTimeLine size={16} />, startedAt ? formatMinutes((endedAt || Date.now()) - startedAt) : "не начат", endedAt ? "Сколько шёл аук" : "Сколько идёт аук")}
         {item(<RiWallet3Line size={16} />, `${formatSum(total)} ₽`, "Банк — все донаты")}
         {item(<RiStackLine size={16} />, count(lots, "лот", "лота", "лотов"), "Лотов")}
         {buyout > 0 && item(<RiAuctionLine size={16} />, `${formatSum(buyout)} ₽`, "Выкуп — лот, набравший столько, сразу побеждает")}
      </Stack>
   );
}

// Подтверждение ручного выкупа
function BuyoutDialog({ lot, buyout, onClose, onConfirm }) {
   const keep = useRef(lot);
   if (lot) keep.current = lot;
   const l = keep.current;
   return (
      <Dialog open={Boolean(lot)} onClose={onClose} maxWidth="xs" fullWidth slotProps={paper}>
         {l && (
            <Box sx={{ p: 2.5 }}>
               <Typography sx={{ fontWeight: 700, fontSize: 20 }}>Выкупить «{l.name}»?</Typography>
               <Typography sx={{ color: color.muted, mt: 1, fontSize: 15 }}>
                  Аук закончится, этот лот сразу победит{buyout ? ` (выкуп — ${formatSum(buyout)} ₽)` : ""}.
               </Typography>
               <Stack direction="row" sx={{ gap: 1, mt: 2.5, justifyContent: "flex-end" }}>
                  <Btn tone="soft" onClick={onClose}>
                     Отмена
                  </Btn>
                  <Btn tone="accent" onClick={onConfirm} startIcon={<RiAuctionLine size={18} />} autoFocus>
                     Выкупить
                  </Btn>
               </Stack>
            </Box>
         )}
      </Dialog>
   );
}

// Комментарий над таймером: размер, строки и выравнивание — из настроек. Подсказка «нажми, чтобы написать» прячется через 10 секунд
function Comment({ value, settings, onChange }) {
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
         maxRows={settings.lines}
         fullWidth
         slotProps={{ input: { style: { textAlign: settings.align }, "aria-label": "Комментарий над таймером" } }}
         sx={{
            fontSize: { xs: Math.min(settings.size, 20), md: settings.size },
            lineHeight: 1.25,
            fontWeight: 600,
            color: "#fff",
            p: 0,
            alignSelf: "center",
            "& textarea::placeholder": { color: color.muted, fontWeight: 500, fontSize: "0.8em", opacity: hint ? 1 : 0, transition: "opacity .6s" },
            "&:hover textarea::placeholder, &.Mui-focused textarea::placeholder": { opacity: 1 },
         }}
      />
   );
}

/*
 * Перетаскивание блоков в «Разметке»: тянешь плашку с названием блока и бросаешь на другой блок — они меняются местами.
 * Чат, Аук и правая колонка — колонками; Нейросеть и Камера — внутри правой (вверх/вниз) или вместе с ней.
 */
function useZoneDrag(layout, setLayout) {
   const [state, setState] = useState(null); // { from, over }
   const columnOf = (zone) => (zone === "ai" || zone === "cam" ? "side" : zone);
   const swap = (from, to) => {
      if (!to || from === to) return;
      setLayout((l) => {
         const a = columnOf(from);
         const b = columnOf(to);
         if (a === b) return a === "side" ? { ...l, camTop: !l.camTop } : l;
         const order = l.order.slice();
         const i = order.indexOf(a);
         const j = order.indexOf(b);
         [order[i], order[j]] = [order[j], order[i]];
         return { ...l, order };
      });
   };
   const start = (from) => (event) => {
      event.preventDefault();
      const target = (e) => {
         const el = document.elementFromPoint(e.clientX, e.clientY);
         const zone = el && el.closest("[data-zone]");
         return zone ? zone.dataset.zone : null;
      };
      setState({ from, over: null });
      const move = (e) => setState({ from, over: target(e) });
      const up = (e) => {
         window.removeEventListener("pointermove", move);
         window.removeEventListener("pointerup", up);
         setState(null);
         swap(from, target(e));
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
   };
   // С клавиатуры: Enter / пробел на плашке — Нейросеть и Камера меняются местами, колонка — с соседней справа (по кругу)
   const step = (from) => {
      if (from === "ai" || from === "cam") return swap(from, from === "ai" ? "cam" : "ai");
      const next = layout.order[(layout.order.indexOf(from) + 1) % layout.order.length];
      swap(from, next === "side" ? "ai" : next);
   };
   return { state, start, step };
}

// Зона раскладки: в обычном режиме — пустое место (сюда в OBS ставится чат, камера…), в «Разметке» — рамка с плашкой
function Zone({ id, label, editing, drag, center = false, sx, children }) {
   const dragging = drag.state;
   const over = dragging && dragging.over === id && dragging.from !== id;
   return (
      <Box
         data-zone={id}
         aria-label={center ? undefined : label}
         sx={{
            position: "relative",
            minHeight: 0,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            borderRadius: `${radius.md}`,
            outline: editing ? `2px dashed ${over ? "var(--md-sys-color-primary)" : "rgba(255,255,255,0.55)"}` : "2px dashed transparent",
            outlineOffset: center ? 6 : 0,
            bgcolor: over ? alpha("#fff", 0.1) : editing && !center ? alpha("#fff", 0.04) : "transparent",
            opacity: dragging && dragging.from === id ? 0.55 : 1,
            transition: "outline-color .2s, background-color .2s, opacity .2s",
            ...sx,
         }}
      >
         {editing && (
            <Box
               role="button"
               tabIndex={0}
               aria-label={`${label}: перетащи на другой блок, чтобы поменять местами`}
               onPointerDown={drag.start(id)}
               onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), drag.step(id))}
               sx={{
                  position: "absolute",
                  top: center ? 0 : "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  zIndex: 6,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                  px: 1.25,
                  py: 0.5,
                  borderRadius: `${radius.sm}`,
                  bgcolor: center ? "primary.main" : alpha("#141416", 0.9),
                  color: center ? "primary.contrastText" : "#fff",
                  border: center ? 0 : `1px solid ${alpha("#fff", 0.3)}`,
                  fontSize: center ? 12 : 15,
                  fontWeight: 700,
                  letterSpacing: "1px",
                  textTransform: "uppercase",
                  whiteSpace: "nowrap",
                  cursor: dragging ? "grabbing" : "grab",
                  touchAction: "none",
                  userSelect: "none",
               }}
            >
               <RiDragMove2Line size={center ? 14 : 16} />
               {label}
            </Box>
         )}
         {children}
      </Box>
   );
}

// Ручка ширины колонки: стоит на краю, обращённом к Ауку. Ширина — от внешнего края колонки до курсора
function DragHandle({ edge, onWidth, gridEl }) {
   const drag = (event) => {
      event.preventDefault();
      const column = event.currentTarget.parentElement.getBoundingClientRect();
      const grid = gridEl.current;
      const style = getComputedStyle(grid);
      const width = grid.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const move = (e) => onWidth(((edge === "right" ? e.clientX - column.left : column.right - e.clientX) / width) * 100);
      const up = () => {
         window.removeEventListener("pointermove", move);
         window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
   };
   return (
      <Box
         onPointerDown={drag}
         role="separator"
         aria-label="Граница колонки — тяни, чтобы поменять ширину"
         sx={{ position: "absolute", zIndex: 5, top: 0, bottom: 0, width: 16, cursor: "col-resize", display: "grid", placeItems: "center", touchAction: "none", ...(edge === "right" ? { right: -16 } : { left: -16 }) }}
      >
         <Box sx={{ width: 6, height: 64, borderRadius: "2px", bgcolor: "primary.main", boxShadow: "0 0 0 3px rgba(0,0,0,.5)", transition: "transform .15s", "*:hover > &": { transform: "scale(1.3)" } }} />
      </Box>
   );
}

// Ручка между Нейросетью и Камерой — высота верхнего блока в %
function SplitHandle({ split, onSplit }) {
   const drag = (event) => {
      event.preventDefault();
      const column = event.currentTarget.parentElement.getBoundingClientRect();
      const move = (e) => onSplit(Math.round(Math.min(85, Math.max(15, ((e.clientY - column.top) / column.height) * 100)) * 10) / 10);
      const up = () => {
         window.removeEventListener("pointermove", move);
         window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
   };
   return (
      <Box
         onPointerDown={drag}
         role="separator"
         aria-label="Граница Нейросеть / Камера — тяни, чтобы поменять высоту"
         sx={{ position: "absolute", zIndex: 5, left: 0, right: 0, top: `calc(${split}% - 8px)`, height: 16, cursor: "row-resize", display: "grid", placeItems: "center", touchAction: "none" }}
      >
         <Box sx={{ width: 64, height: 6, borderRadius: "2px", bgcolor: "primary.main", boxShadow: "0 0 0 3px rgba(0,0,0,.5)", transition: "transform .15s", "*:hover > &": { transform: "scale(1.3)" } }} />
      </Box>
   );
}
