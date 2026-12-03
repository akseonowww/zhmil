/*
 * «Когда стрим»: плашка для хедера и большой блок с отсчётом и неделей для главной.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { upcomingStreams, splitDuration, formatIn, formatClock } from "../lib/schedule.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiBroadcastLine } from "../lib/icons.js";
import { color, font, radius } from "../kit/tokens.js";

// Текущее время, обновляется раз в interval мс (и сразу при возвращении на вкладку)
export function useNow(interval = 30000) {
   const [now, setNow] = useState(() => new Date());
   useEffect(() => {
      const tick = () => setNow(new Date());
      const timer = setInterval(tick, interval);
      document.addEventListener("visibilitychange", tick);
      return () => {
         clearInterval(timer);
         document.removeEventListener("visibilitychange", tick);
      };
   }, [interval]);
   return now;
}

export function useNextStream(schedule, interval) {
   const now = useNow(interval);
   const list = useMemo(() => upcomingStreams(schedule, now), [schedule, now]);
   return { now, next: list[0] || null, list };
}

// Маленькая плашка в хедере: «в эфире» или «через 2 ч 10 мин»
export function NextStreamPill({ schedule, compact = false }) {
   const { now, next } = useNextStream(schedule, 30000);
   if (!next) return null;
   const tz = schedule.timezone || "Europe/Moscow";
   return (
      <Stack
         direction="row"
         title={next.live ? "Стрим идёт по расписанию" : `Следующий стрим: ${next.start.toLocaleString("ru-RU", { timeZone: tz, weekday: "long", hour: "2-digit", minute: "2-digit" })} МСК`}
         sx={{
            alignItems: "center",
            gap: 1,
            px: 1.5,
            height: 34,
            borderRadius: 999,
            fontSize: 13,
            fontWeight: 700,
            whiteSpace: "nowrap",
            bgcolor: next.live ? alpha("#ff3b30", 0.15) : alpha("#fff", 0.06),
            color: next.live ? "#ff6b61" : "text.secondary",
         }}
      >
         {next.live ? <span className="live-dot" /> : <RiBroadcastLine size={16} />}
         {next.live ? "В эфире" : compact ? formatIn(next.start - now) : `Стрим через ${formatIn(next.start - now)}`}
      </Stack>
   );
}

/*
 * Большой блок для главной: отсчёт до стрима и полоска дней недели.
 */
export function NextStreamCard({ schedule, streamer }) {
   const { now, next, list } = useNextStream(schedule, 1000);
   const root = useRef(null);
   const tz = (schedule && schedule.timezone) || "Europe/Moscow";
   const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-day]", { autoAlpha: 0, y: 12, stagger: 0.04, duration: 0.5, delay: 0.2 });
      },
      { scope: root }
   );

   if (!schedule || !next) return null;
   const parts = splitDuration(next.start - now);
   const days = buildWeek(now, list, tz);

   return (
      <Box ref={root} sx={{ p: { xs: 2, md: 2.5 }, borderRadius: `${radius.md}px`, bgcolor: color.surface, textAlign: "left" }}>
         <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 2, mb: 2 }}>
            <Typography sx={{ color: color.muted, fontWeight: 600, letterSpacing: "1px", textTransform: "uppercase", fontSize: 14 }}>
               {next.live ? "Сейчас по расписанию" : "Следующий стрим"}
            </Typography>
            <Typography sx={{ color: "text.secondary", fontSize: 13 }}>
               {formatClock(next.start, tz)} МСК
               {localTz !== tz && ` · у тебя ${formatClock(next.start)}`}
            </Typography>
         </Stack>

         {next.live ? (
            <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
               <span className="live-dot" style={{ width: 14, height: 14 }} />
               <Typography sx={{ fontFamily: font.display, textTransform: "uppercase", fontSize: { xs: 36, md: 48 }, lineHeight: 1 }}>
                  {streamer.name} в эфире
               </Typography>
            </Stack>
         ) : (
            <Stack direction="row" sx={{ gap: { xs: 1, md: 1.5 } }} aria-live="polite">
               {parts.days > 0 && <Digit value={parts.days} label="дн" />}
               <Digit value={parts.hours} label="ч" />
               <Digit value={parts.minutes} label="мин" />
               <Digit value={parts.seconds} label="сек" />
            </Stack>
         )}

         <Stack direction="row" sx={{ gap: { xs: 0.5, md: 1 }, mt: 2.5 }}>
            {days.map((day) => (
               <Box
                  key={day.key}
                  data-day
                  sx={{
                     flex: 1,
                     minWidth: 0,
                     py: 1,
                     borderRadius: `${radius.sm}px`,
                     textAlign: "center",
                     bgcolor: day.isNext ? "primary.main" : day.stream ? alpha("#fff", 0.1) : "transparent",
                     color: day.isNext ? "#fff" : day.stream ? "text.primary" : "text.disabled",
                     outline: day.today ? `2px solid ${alpha("#fff", 0.5)}` : "none",
                     outlineOffset: -2,
                  }}
               >
                  <Typography sx={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", opacity: 0.8 }}>{day.weekday}</Typography>
                  <Typography sx={{ fontSize: { xs: 16, md: 20 }, fontWeight: 800 }}>{day.date}</Typography>
               </Box>
            ))}
         </Stack>
      </Box>
   );
}

// Цифра отсчёта: при смене значения старое уезжает вверх, новое выезжает снизу
function Digit({ value, label }) {
   const ref = useRef(null);
   const previous = useRef(value);
   useEffect(() => {
      if (previous.current !== value && ref.current && !reducedMotion()) {
         gsap.fromTo(ref.current, { yPercent: 40, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.35, ease: "back.out(2)" });
      }
      previous.current = value;
   }, [value]);
   return (
      <Box sx={{ minWidth: { xs: 64, md: 84 }, px: 1, py: 1, borderRadius: `${radius.sm}px`, bgcolor: "#000", textAlign: "center", overflow: "hidden" }}>
         <Box ref={ref} sx={{ fontFamily: font.mono, fontSize: { xs: 34, md: 46 }, lineHeight: 1.1 }}>
            {String(value).padStart(2, "0")}
         </Box>
         <Typography sx={{ fontSize: 12, color: "text.secondary", fontWeight: 600 }}>{label}</Typography>
      </Box>
   );
}

function buildWeek(now, list, tz) {
   const fmt = (date, options) => date.toLocaleDateString("ru-RU", { timeZone: tz, ...options });
   const todayKey = fmt(now, { year: "numeric", month: "2-digit", day: "2-digit" });
   const streamDays = new Map(list.map((s, i) => [fmt(s.start, { year: "numeric", month: "2-digit", day: "2-digit" }), i]));
   return Array.from({ length: 7 }, (_, i) => {
      const date = new Date(now.getTime() + i * 86400000);
      const key = fmt(date, { year: "numeric", month: "2-digit", day: "2-digit" });
      return {
         key,
         weekday: fmt(date, { weekday: "short" }).replace(".", ""),
         date: fmt(date, { day: "numeric" }),
         today: key === todayKey,
         stream: streamDays.has(key),
         isNext: streamDays.get(key) === 0,
      };
   });
}
