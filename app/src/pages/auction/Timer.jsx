/*
 * Таймер аукциона — написан заново, без библиотек анимации чисел.
 *
 *   Каждая цифра — в своей ячейке постоянной ширины (0.6em, tabular-nums): ничего не сдвигается и не «дышит»,
 *   когда меняются значения. Цифры обновляются прямо в DOM каждый кадр (requestAnimationFrame), React при этом
 *   не перерисовывается — поэтому миллисекунды идут плавно, а цифры не дрожат.
 *   Минуты белые, секунды цвета стримера, двоеточия тусклые, миллисекунды мелкие; последняя минута — всё красное.
 *   Вручную время не вписывается: только кнопки ± и «Сброс».
 *   Конец ловится и во вкладке в фоне (там кадры не рисуются) — раз в 250 мс.
 */
import { useLayoutEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { Btn, IconBtn, color } from "../../kit";
import { RiPlayFill, RiRestartLine } from "../../lib/icons.js";

// Сколько осталось: на паузе — ms, на ходу — по часам
export const timeLeft = (timer, now = Date.now()) => (timer.endsAt ? Math.max(0, timer.endsAt - now) : Math.max(0, timer.ms));

const pad = (n, size = 2) => String(n).padStart(size, "0");
function split(ms) {
   const t = Math.max(0, Math.floor(ms));
   const h = Math.floor(t / 3600000);
   return { h: String(h), mm: pad(Math.floor((t % 3600000) / 60000)), ss: pad(Math.floor((t % 60000) / 1000)), ms: pad(t % 1000, 3) };
}
// Для подписей: 352271 → "05:52"
export function clockLabel(ms) {
   const p = split(ms);
   return (p.h !== "0" ? p.h + ":" : "") + p.mm + ":" + p.ss;
}

const CELL = { display: "inline-block", width: "0.6em", textAlign: "center" };

// Ряд пустых ячеек: цифры в них пишет только таймер (React их текст не трогает — нет гонки с перерисовкой)
function Digits({ count, cells, sx }) {
   cells.current.length = count;
   return (
      <Box component="span" sx={{ display: "inline-flex", ...sx }}>
         {Array.from({ length: count }, (_, i) => (
            <Box component="span" key={i} ref={(el) => (cells.current[i] = el)} sx={CELL} />
         ))}
      </Box>
   );
}

export function TimerFace({ timer, scale = 100, onEnd }) {
   const root = useRef(null);
   const hoursBox = useRef(null);
   const hours = useRef([]);
   const minutes = useRef([]);
   const seconds = useRef([]);
   const millis = useRef([]);
   const endRef = useRef(onEnd);
   endRef.current = onEnd;
   const running = Boolean(timer.endsAt);
   const first = split(timeLeft(timer));

   useLayoutEffect(() => {
      let frame = 0;
      let ended = false;
      let last = null;
      const write = (cells, value) => {
         for (let i = 0; i < value.length; i++) {
            const el = cells.current[i];
            if (el && el.textContent !== value[i]) el.textContent = value[i];
         }
      };
      const draw = () => {
         const left = timeLeft(timer);
         const p = split(left);
         // Часы: показываются, только когда больше часа (их ячейки пересоздаются редко — React)
         if (hoursBox.current) hoursBox.current.style.display = p.h === "0" ? "none" : "inline-flex";
         if (p.h !== "0") write(hours, p.h.padStart(hours.current.length, "0").slice(-hours.current.length));
         write(minutes, p.mm);
         write(seconds, p.ss);
         write(millis, p.ms);
         // Последняя минута на ходу и ноль после конца — красным
         const ending = left < 60000 && (running || left === 0) ? "1" : "";
         if (ending !== last && root.current) {
            root.current.dataset.ending = ending;
            last = ending;
         }
         if (running && left === 0 && !ended) {
            ended = true;
            endRef.current();
            return;
         }
         if (running) frame = requestAnimationFrame(draw);
      };
      draw();
      const check = running ? setInterval(() => !ended && timeLeft(timer) === 0 && draw(), 250) : 0;
      return () => {
         cancelAnimationFrame(frame);
         clearInterval(check);
      };
   }, [timer, running]);

   const k = scale / 100;
   const colon = (
      <Box component="span" sx={{ ...CELL, width: "0.34em", color: alpha("#fff", 0.32), transform: "translateY(-0.06em)", "[data-ending='1'] &": { color: "inherit" } }}>
         :
      </Box>
   );
   return (
      <Box
         ref={root}
         role="timer"
         aria-label={`Осталось ${clockLabel(timeLeft(timer))}`}
         sx={{
            display: "inline-flex",
            alignItems: "baseline",
            whiteSpace: "nowrap",
            fontVariantNumeric: "tabular-nums",
            fontFeatureSettings: '"tnum"',
            fontWeight: 650,
            lineHeight: 1,
            letterSpacing: 0,
            fontSize: { xs: `calc(clamp(44px, 13vw, 78px) * ${k})`, md: `calc(clamp(72px, 6.6vw, 118px) * ${k})` },
            color: "#fff",
            userSelect: "none",
            transition: "color .4s",
            "&[data-ending='1']": { color: color.red },
         }}
      >
         <Box component="span" ref={hoursBox} sx={{ display: first.h === "0" ? "none" : "inline-flex" }}>
            <Digits count={Math.max(1, first.h.length)} cells={hours} />
            {colon}
         </Box>
         <Digits count={2} cells={minutes} />
         {colon}
         <Digits count={2} cells={seconds} sx={{ color: "primary.main", "[data-ending='1'] &": { color: "inherit" } }} />
         {/* Миллисекунды — мелко и тише, свои ячейки постоянной ширины */}
         <Box component="span" aria-hidden sx={{ display: "inline-flex", fontSize: "0.36em", ml: "0.12em", color: alpha("#fff", 0.45), "[data-ending='1'] &": { color: "inherit" } }}>
            <Box component="span" sx={{ ...CELL, width: "0.32em" }}>
               .
            </Box>
            <Digits count={3} cells={millis} />
         </Box>
      </Box>
   );
}

// Старт / пауза — круг слева, сброс — справа; между ними время
export function TimerHead({ timer, scale, onToggle, onReset, onEnd, resetLabel }) {
   const running = Boolean(timer.endsAt);
   const side = { xs: 44, md: `calc(60px * ${scale / 100})` };
   return (
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: { xs: 1.25, md: 2.5 } }}>
         <IconBtn
            aria-label={running ? "Пауза" : "Старт"}
            onClick={onToggle}
            sx={{ width: side, height: side, flex: "none", borderRadius: "50%", bgcolor: running ? color.surface : "#22c55e", color: "#fff", "&:hover": { bgcolor: running ? color.surfaceHover : "#16a34a" } }}
         >
            {running ? <PauseIcon /> : <RiPlayFill size={32} />}
         </IconBtn>
         <TimerFace timer={timer} scale={scale} onEnd={onEnd} />
         <Tooltip title={resetLabel} placement="right" disableInteractive>
            <IconBtn aria-label={resetLabel} onClick={onReset} sx={{ width: side, height: side, flex: "none", borderRadius: "50%" }}>
               <RiRestartLine size={26} />
            </IconBtn>
         </Tooltip>
      </Stack>
   );
}

// ± время
export function TimerControls({ onAdd }) {
   const steps = [
      ["−2", -120],
      ["−1", -60],
      ["−½", -30],
      ["+½", 30],
      ["+1", 60],
      ["+2", 120],
   ];
   return (
      <Stack direction="row" sx={{ gap: 0.75, justifyContent: "center", alignItems: "center", flexWrap: "wrap" }}>
         {steps.map(([label, seconds]) => (
            <Btn key={label} size="sm" onClick={() => onAdd(seconds)} aria-label={`${seconds > 0 ? "Добавить" : "Убрать"} ${Math.abs(seconds) >= 60 ? Math.abs(seconds) / 60 + " мин" : "30 с"}`} sx={{ minWidth: 48, fontVariantNumeric: "tabular-nums" }}>
               {label}
            </Btn>
         ))}
      </Stack>
   );
}

function PauseIcon() {
   return (
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
         <path fill="currentColor" d="M6 5h4v14H6zM14 5h4v14h-4z" />
      </svg>
   );
}
