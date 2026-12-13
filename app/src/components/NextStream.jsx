/*
 * «Когда стрим»: плашка для хедера и большой блок для главной — отсчёт, полоска стримов по дням, календарь.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Dialog from "@mui/material/Dialog";
import { alpha } from "@mui/material/styles";
import { upcomingStreams, splitDuration, formatIn, formatClock } from "../lib/schedule.js";
import { formatDate } from "../lib/format.js";
import { streamHref } from "../lib/router.js";
import { IconBtn } from "../kit/base.jsx";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiBroadcastLine, RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine, RiPencilLine } from "../lib/icons.js";
import { color, radius, font } from "../kit/tokens.js";
import { LinkIcon } from "../kit/media.jsx";
import { createRoller } from "../lib/roll.js";
import { startOrbit } from "../lib/orbit.js";
import { DEV } from "../lib/dev.js";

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
            borderRadius: "2px",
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
 * Большой блок для главной — лента стримов на всю ширину страницы: слева прошедшие (темнее, с записями),
 * справа — по расписанию. Ближайший стрим — широкий блок с отсчётом прямо внутри, он стоит по центру.
 * Год над лентой открывает календарь сразу на весь год: двенадцать месяцев, дни стримов красным.
 */
export function NextStreamCard({ schedule, streamer, streams }) {
   const { now, next } = useNextStream(schedule, 1000);
   const [calendar, setCalendar] = useState(null); // null — закрыт, иначе ключ дня «2026-12-04»
   const tz = (schedule && schedule.timezone) || "Europe/Moscow";

   if (!schedule || !next) return null;
   return (
      <Box>
         <StreamStrip schedule={schedule} streamer={streamer} streams={streams} now={now} next={next} tz={tz} onCalendar={setCalendar} />
         {calendar !== null && <StreamCalendar open onClose={() => setCalendar(null)} initialDay={calendar} schedule={schedule} streamer={streamer} streams={streams} now={now} tz={tz} />}
      </Box>
   );
}

// «2026-12-04» в поясе стримера
const dayKey = (date, tz) => date.toLocaleDateString("sv-SE", { timeZone: tz });
const keyToDate = (key) => new Date(key + "T12:00:00");
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

// Записи по дням: Map(«2026-11-19» → [записи]); у записей без даты дня нет
function useStreamDays(streams) {
   return useMemo(() => {
      const days = new Map();
      for (const s of streams || []) {
         if (!s.date) continue;
         if (!days.has(s.date)) days.set(s.date, []);
         days.get(s.date).push(s);
      }
      return days;
   }, [streams]);
}

/*
 * Лента дней одной полосой: дни подряд, разделённые промежутком, без названий дней недели, месяца и года,
 * без скруглений. День со стримом — тёмно-красный, по расписанию — со временем; нажал на день — календарь на весь год.
 * Рамкой выделен только активный день — ближайший стрим: он шире остальных, в нём отсчёт до стрима и дата
 * «2026/12/13», а вокруг, как спутники, летают логотипы площадок, где будет стрим. Листается мышью, свайпом и стрелками.
 */
const STRIP_BEFORE = 35; // дней назад
const STRIP_AFTER = 21; // дней вперёд
const STRIP_GAP = { xs: "4px", md: "6px" };

function StreamStrip({ schedule, streamer, streams, now, next, tz, onCalendar }) {
   const scroller = useRef(null);
   const days = useStreamDays(streams);
   const today = dayKey(now, tz);
   const upcoming = useMemo(() => upcomingStreams(schedule, now, 14), [schedule, today]); // eslint-disable-line react-hooks/exhaustive-deps
   // Активный день — всегда сегодня: отсчёт до ближайшего стрима и его дата в одном блоке
   const activeKey = next ? today : null;

   const items = useMemo(() => {
      const plans = new Map();
      upcoming.forEach((plan, i) => plans.set(dayKey(plan.start, tz), { ...plan, first: i === 0 }));
      const base = keyToDate(today);
      return Array.from({ length: STRIP_BEFORE + STRIP_AFTER + 1 }, (_, i) => {
         const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() - STRIP_BEFORE + i, 12);
         const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
         return { key, date, streams: days.get(key) || [], plan: plans.get(key) || null };
      });
   }, [days, upcoming, today, tz]);

   // Сегодня — в левой трети ленты: видно и прошлое, и ближайшие стримы
   useLayoutEffect(() => {
      const el = scroller.current;
      const mark = el && el.querySelector("[data-today]");
      if (mark) el.scrollLeft = Math.max(0, mark.offsetLeft - el.clientWidth / 3);
   }, [items.length]);

   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.fromTo("[data-strip-day]", { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, stagger: 0.01, duration: 0.4, delay: 0.05, clearProps: "opacity,visibility,transform" });
      },
      { scope: scroller }
   );

   const scrollBy = (dir) => {
      const el = scroller.current;
      if (el) el.scrollBy({ left: dir * el.clientWidth * 0.75, behavior: reducedMotion() ? "auto" : "smooth" });
   };

   const platforms = useMemo(() => streamPlatforms(streamer), [streamer]);
   return (
      <Box sx={{ position: "relative", "&:hover [data-strip-arrow]": { opacity: 1 } }}>
         <Box
            ref={scroller}
            role="list"
            aria-label="Стримы по дням"
            sx={{
               display: "flex",
               gap: STRIP_GAP,
               alignItems: "stretch",
               overflowX: "auto",
               overscrollBehaviorX: "contain",
               scrollSnapType: "x proximity",
               scrollPaddingInline: "var(--page-pad)",
               px: "var(--page-pad)",
               // Сверху и снизу — место для спутников вокруг активного дня (лента обрезает всё, что выходит за неё)
               pt: { xs: "12px", md: "14px" },
               pb: { xs: "18px", md: "22px" },
               scrollbarWidth: "none",
               "&::-webkit-scrollbar": { display: "none" },
            }}
         >
            {items.map((item) =>
               item.key === activeKey ? (
                  <ActiveDay key={item.key} item={item} next={next} now={now} tz={tz} streamer={streamer} platforms={platforms} isToday={item.key === today} streamKey={dayKey(next.start, tz)} />
               ) : (
                  <StripDay key={item.key} item={item} isToday={item.key === today} todayKey={today} streamer={streamer} tz={tz} onCalendar={onCalendar} />
               )
            )}
         </Box>

         {[-1, 1].map((dir) => (
            <IconBtn
               key={dir}
               data-strip-arrow
               tone="soft"
               size="sm"
               aria-label={dir < 0 ? "Раньше" : "Позже"}
               onClick={() => scrollBy(dir)}
               sx={{ display: { xs: "none", md: "inline-flex" }, position: "absolute", top: 46, [dir < 0 ? "left" : "right"]: 8, opacity: 0, transition: "opacity .2s", zIndex: 4 }}
            >
               {dir < 0 ? <RiArrowLeftSLine size={20} /> : <RiArrowRightSLine size={20} />}
            </IconBtn>
         ))}
      </Box>
   );
}

// Чёрная плашка с белыми пиксельными буквами — как «ЯНВАРЬ» и «2025» на печатном календаре
const pixelPlate = { m: 0, display: "inline-block", fontFamily: font.mono, fontWeight: 400, lineHeight: 1, textTransform: "uppercase", color: "#fff", bgcolor: "#000", px: 1, pt: 0.75, pb: 0.5, letterSpacing: "0.02em" };

const DAY_H = { xs: 76, md: 96 };
const dayShape = { flex: "none", height: DAY_H, borderRadius: 0, scrollSnapAlign: "start" };

// Площадки, где идёт стрим: группа «Стрим» (у других стримеров — «Каналы»), без Telegram и заблокированных (с пометкой)
function streamPlatforms(streamer) {
   const groups = (streamer && streamer.links) || [];
   const group = groups.find((g) => g.title === "Стрим") || groups.find((g) => g.title === "Каналы");
   const seen = new Set();
   return ((group && group.items) || []).filter((link) => link.icon && link.icon !== "tg" && !link.note && !seen.has(link.icon) && seen.add(link.icon));
}

// «2026-12-13» → «2026/12/13»
const slashDate = (key) => String(key).replace(/-/g, "/");

// День стрима относительно сегодня: «» (сегодня), «завтра », «13.12 »
function whenDay(key, todayKey) {
   if (!key || key === todayKey) return "";
   const [y, m, d] = String(todayKey).split("-").map(Number);
   const tomorrow = new Date(y, m - 1, d + 1, 12);
   const tk = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}`;
   if (key === tk) return "завтра ";
   const [, km, kd] = String(key).split("-");
   return `${kd}.${km} `;
}

/*
 * Активный день — ближайший стрим: шире остальных, в рамке. Внутри — отсчёт до стрима (цифры прокручиваются)
 * или «В эфире», ниже — дата «2026/12/13». Вокруг по орбите летают логотипы площадок (lib/orbit.js):
 * сзади уходят за блок, спереди проходят поверх. Лицо блока — отдельный слой, чтобы спутники были и под ним, и над ним.
 */
function ActiveDay({ item, next, now, tz, streamer, platforms, isToday, streamKey }) {
   const clock = useRef(null);
   const roller = useRef(null);
   const parts = splitDuration(next.start - now);
   const text = (parts.days > 0 ? parts.days + "д " : "") + [parts.hours, parts.minutes, parts.seconds].map((n) => String(n).padStart(2, "0")).join(":");

   useLayoutEffect(() => {
      if (next.live || !clock.current) return;
      if (!roller.current || roller.current.root !== clock.current) roller.current = createRoller(clock.current);
      roller.current.set(text);
   }, [text, next.live]);

   const live = streamer.links && streamer.links.find((g) => g.title === "Стрим");
   const liveUrl = next.live && live ? live.items[0].url : null;
   return (
      <Box
         role="listitem"
         data-strip-day
         data-key={item.key}
         data-today={isToday || undefined}
         className="next-stream"
         title={`Стрим ${slashDate(item.key)} в ${formatClock(next.start, tz)} МСК` + (platforms.length ? ` · ${platforms.map((p) => p.name).join(", ")}` : "")}
         sx={{
            ...dayShape,
            position: "relative",
            isolation: "isolate",
            width: { xs: 210, md: 310 },
            // Поля по бокам — место для орбиты, чтобы спутники не наезжали на соседние дни
            mx: platforms.length ? { xs: "24px", md: "34px" } : 0,
            p: { xs: 1, md: 1.25 },
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            color: "#fff",
            textDecoration: "none",
         }}
      >
         {/* Лицо блока: фон и рамка */}
         <Box
            aria-hidden
            sx={{
               position: "absolute",
               inset: 0,
               zIndex: 1,
               background: next.live ? `linear-gradient(180deg, #a3131c 0%, ${PAPER.red} 55%, #5c0a10 100%)` : "#121215",
               outline: `2px solid ${next.live ? "#ff5a5f" : PAPER.ink}`,
               outlineOffset: -2,
            }}
         />
         {next.live ? (
            <Box component={liveUrl ? "a" : "span"} href={liveUrl || undefined} target={liveUrl ? "_blank" : undefined} rel={liveUrl ? "noopener" : undefined} sx={{ position: "relative", zIndex: 2, display: "inline-flex", alignItems: "center", gap: 1, fontFamily: font.mono, fontSize: { xs: 22, md: 30 }, lineHeight: 1, textTransform: "uppercase", color: "inherit", textDecoration: "none" }}>
               <span className="live-dot" /> В эфире
            </Box>
         ) : (
            <Box ref={clock} aria-label={`До стрима ${formatIn(next.start - now)}`} sx={{ position: "relative", zIndex: 2, fontFamily: font.mono, fontSize: { xs: 24, md: 34 }, lineHeight: 1.05, color: "#fff", overflow: "hidden", "--roll-w": "0.68em", "--roll-sep-w": "0.42em", letterSpacing: "0.04em" }} />
         )}
         <Box component="span" sx={{ position: "relative", zIndex: 2, fontFamily: font.mono, fontSize: { xs: 11, md: 14 }, lineHeight: 1, color: alpha("#fff", 0.75), letterSpacing: "0.02em", textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {isToday && "Сегодня · "}
            {next.live ? slashDate(item.key) : `стрим ${whenDay(streamKey, item.key)}${formatClock(next.start, tz)}`}
         </Box>
         {platforms.length > 0 && <Satellites platforms={platforms} />}
      </Box>
   );
}

// Логотипы площадок на орбите вокруг активного дня. Движение — в lib/orbit.js, здесь только разметка
function Satellites({ platforms }) {
   const orbit = useRef(null);
   const key = platforms.map((p) => p.icon).join(",");
   useEffect(() => (orbit.current ? startOrbit(orbit.current, { reduced: reducedMotion() }) : undefined), [key]);
   const size = { xs: 18, md: 22 };
   return (
      <Box
         ref={orbit}
         data-orbit
         sx={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            "& [data-ring]": { position: "absolute", overflow: "visible", pointerEvents: "none" },
            "& [data-ring] path": { fill: "none", stroke: alpha("#fff", 0.2), strokeWidth: 1, strokeDasharray: "2 5" },
         }}
      >
         <svg data-ring="back" aria-hidden="true">
            <path />
         </svg>
         <svg data-ring="front" aria-hidden="true">
            <path />
         </svg>
         {platforms.map((p) => (
            <Box
               key={p.icon}
               component="a"
               href={p.url}
               target="_blank"
               rel="noopener"
               data-sat
               title={`${p.name} — открыть`}
               aria-label={p.name}
               sx={{
                  pointerEvents: "auto",
                  cursor: "pointer",
                  borderRadius: "50%",
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: size,
                  height: size,
                  ml: { xs: "-9px", md: "-11px" },
                  mt: { xs: "-9px", md: "-11px" },
                  display: "grid",
                  willChange: "transform",
                  // Сияние: площадку видно и понятно, что её можно нажать
                  filter: "drop-shadow(0 0 6px rgba(255, 255, 255, 0.45)) drop-shadow(0 0 14px rgba(255, 90, 95, 0.35))",
                  transition: "filter .2s",
                  "&:hover, &:focus-visible": { filter: "drop-shadow(0 0 8px rgba(255, 255, 255, 0.9)) drop-shadow(0 0 20px rgba(255, 90, 95, 0.7))", outline: "none" },
                  "& img, & svg": { width: "100%", height: "100%", m: 0, borderRadius: 0 },
               }}
            >
               <LinkIcon icon={p.icon} size={22} />
            </Box>
         ))}
      </Box>
   );
}

// Обычный день ленты: цифра пиксельным шрифтом и подпись (время по расписанию, сколько записей). Без рамки
function StripDay({ item, isToday, todayKey, streamer, tz, onCalendar }) {
   const { streams, plan, date } = item;
   const weekday = (date.getDay() + 6) % 7; // 0 — понедельник
   const weekend = weekday > 4;
   const has = streams.length > 0;
   const single = streams.length === 1 ? streams[0] : null;
   const hours = streams.reduce((sum, s) => sum + (s.duration || 0), 0) / 3600;
   const note = plan ? formatClock(plan.start, tz) : streams.length > 1 ? `${streams.length} записи` : has ? (hours >= 1 ? `${Math.round(hours)} ч` : "запись") : isToday ? "сегодня" : "";
   const linkProps = single && !plan ? { component: "a", href: streamHref(streamer.id, single.id), title: single.shortTitle || single.title } : { component: "button", type: "button", onClick: () => onCalendar(item.key), title: "Открыть в календаре" };

   return (
      <Box
         role="listitem"
         data-strip-day
         data-key={item.key}
         data-today={isToday || undefined}
         {...linkProps}
         sx={{
            ...dayShape,
            width: { xs: 72, md: 104 },
            p: { xs: 0.75, md: 1 },
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "flex-start",
            background: has ? `linear-gradient(180deg, #a3131c 0%, ${PAPER.red} 55%, #5c0a10 100%)` : weekend ? PAPER.weekend : PAPER.cell,
            // Прошлые дни без стрима — тише
            color: has ? "#fff" : weekend ? PAPER.hot : PAPER.ink,
            opacity: !has && !plan && !isToday && item.key < todayKey ? 0.55 : 1,
            border: 0,
            font: "inherit",
            textAlign: "left",
            textDecoration: "none",
            cursor: "pointer",
            transition: "background-color .15s, opacity .15s, transform .15s",
            "&:hover": { bgcolor: has ? undefined : "#1c1c20", opacity: 1 },
            "&:active": { transform: "scale(0.97)" },
         }}
      >
         {/* Цифра — пиксельным шрифтом; у дней со стримом лёгкое свечение */}
         <Box component="span" sx={{ fontFamily: font.mono, fontSize: { xs: 30, md: 42 }, lineHeight: 0.9, textShadow: has ? "0 0 14px rgba(255,90,95,.55)" : "none" }}>
            {date.getDate()}
         </Box>
         {note && (
            <Box component="span" sx={{ fontSize: { xs: 10, md: 12 }, fontWeight: 700, whiteSpace: "nowrap", color: plan ? PAPER.plan : "inherit", opacity: has || plan ? 0.95 : 0.6 }}>
               {note}
            </Box>
         )}
      </Box>
   );
}

/*
 * Календарь стримов сразу на весь год: двенадцать месяцев сеткой, дни со стримами — тёмно-красные,
 * по расписанию — красная рамка, сегодня — белая. Стрелки — соседний год. Нажал на день — ниже записи этого дня.
 */
// Тёмный «печатный» календарь: клетки тёмные, светлые — только цифры. Стримы — глубокий красный,
// выходные — красноватые цифры, по расписанию — красная рамка, сегодня — белая рамка
const PAPER = { cell: "#121215", line: "#232327", weekend: "#160f10", red: "#8e0f17", ink: "#f2f2f2", grey: "#55555c", hot: "#ff4d55", plan: "#e0313b" };
const WEEK_LETTERS = ["П", "В", "С", "Ч", "П", "С", "В"];

function StreamCalendar({ open, onClose, initialDay, schedule, streamer, streams, now, tz }) {
   const days = useStreamDays(streams);
   const today = dayKey(now, tz);
   const [selected, setSelected] = useState(initialDay || today);
   const [year, setYear] = useState(() => keyToDate(initialDay || today).getFullYear());
   const [editSchedule, setEditSchedule] = useState(false);
   const planned = useMemo(() => new Set(upcomingStreams(schedule, now, 40).map((p) => dayKey(p.start, tz))), [schedule, today]); // eslint-disable-line react-hooks/exhaustive-deps
   const years = useMemo(() => {
      const set = new Set([...days.keys()].map((k) => Number(k.slice(0, 4))));
      set.add(new Date().getFullYear());
      return [...set].sort((a, b) => a - b);
   }, [days]);
   const yearCount = [...days.keys()].filter((k) => k.startsWith(String(year))).length;
   const list = days.get(selected) || [];
   const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

   return (
      <>
      {DEV && editSchedule && <ScheduleEditor schedule={schedule} onClose={() => setEditSchedule(false)} />}
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" slotProps={{ paper: { sx: { bgcolor: "#09090B", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: 0 } } }}>
         <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 2 }}>
               <IconBtn size="sm" tone="ghost" aria-label="Прошлый год" disabled={year <= years[0]} onClick={() => setYear((y) => y - 1)}>
                  <RiArrowLeftSLine size={22} />
               </IconBtn>
               <Typography sx={{ ...pixelPlate, bgcolor: "transparent", px: 0.5, fontSize: { xs: 28, sm: 38 } }}>{year}</Typography>
               <IconBtn size="sm" tone="ghost" aria-label="Следующий год" disabled={year >= Math.max(years[years.length - 1], new Date().getFullYear())} onClick={() => setYear((y) => y + 1)}>
                  <RiArrowRightSLine size={22} />
               </IconBtn>
               <Typography sx={{ ml: 1, fontSize: 13, color: color.muted }}>{yearCount ? `дней со стримами: ${yearCount}` : "в этом году записей нет"}</Typography>
               <Box sx={{ flex: 1 }} />
               {DEV && (
                  <IconBtn size="sm" tone="ghost" aria-label="Изменить график стримов" title="График стримов (только npm start)" onClick={() => setEditSchedule(true)}>
                     <RiPencilLine size={18} />
                  </IconBtn>
               )}
               <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconBtn>
            </Stack>

            {/* Двенадцать месяцев сеткой */}
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }, gap: { xs: 1.5, md: 2 } }}>
               {MONTHS.map((name, month) => {
                  const first = new Date(year, month, 1);
                  const offset = (first.getDay() + 6) % 7;
                  const total = new Date(year, month + 1, 0).getDate();
                  return (
                     <Box key={name} sx={{ p: 1.25, borderRadius: 0, bgcolor: "#121215", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
                        <Typography sx={{ fontFamily: font.mono, fontSize: 15, textTransform: "uppercase", mb: 0.75, color: "#fff" }}>{name}</Typography>
                        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px" }}>
                           {WEEK_LETTERS.map((w, i) => (
                              <Box key={i} sx={{ fontSize: 9, fontWeight: 700, textAlign: "center", color: i > 4 ? alpha(PAPER.hot, 0.7) : alpha("#fff", 0.35) }}>
                                 {w}
                              </Box>
                           ))}
                           {Array.from({ length: offset }, (_, i) => (
                              <span key={"e" + i} />
                           ))}
                           {Array.from({ length: total }, (_, i) => {
                              const d = new Date(year, month, i + 1);
                              const key = keyOf(d);
                              const weekend = (offset + i) % 7 > 4;
                              const has = days.has(key);
                              const plan = planned.has(key);
                              const isSelected = key === selected;
                              return (
                                 <Box
                                    key={key}
                                    component="button"
                                    type="button"
                                    onClick={() => setSelected(key)}
                                    aria-pressed={isSelected}
                                    aria-label={`${slashDate(key)}${has ? ", есть записи" : plan ? ", стрим по расписанию" : ""}`}
                                    sx={{
                                       aspectRatio: "1",
                                       p: 0,
                                       display: "grid",
                                       placeItems: "center",
                                       border: 0,
                                       borderRadius: "2px",
                                       bgcolor: has ? PAPER.red : "transparent",
                                       color: has ? "#fff" : weekend ? PAPER.hot : alpha("#fff", 0.8),
                                       boxShadow: isSelected ? `inset 0 0 0 2px ${PAPER.ink}` : plan ? `inset 0 0 0 1.5px ${PAPER.plan}` : key === today ? `inset 0 0 0 1.5px ${alpha(PAPER.ink, 0.7)}` : "none",
                                       fontFamily: font.mono,
                                       fontSize: { xs: 11, sm: 12 },
                                       lineHeight: 1,
                                       cursor: "pointer",
                                       transition: "transform .15s",
                                       "&:hover": { filter: "brightness(1.35)", bgcolor: has ? PAPER.red : alpha("#fff", 0.08) },
                                       "&:active": { transform: "scale(0.94)" },
                                    }}
                                 >
                                    {i + 1}
                                 </Box>
                              );
                           })}
                        </Box>
                     </Box>
                  );
               })}
            </Box>
            <Stack direction="row" sx={{ gap: 2, mt: 1.25, fontSize: 12, color: color.muted, flexWrap: "wrap" }}>
               <span>
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, borderRadius: "2px", bgcolor: PAPER.red, mr: 0.5, verticalAlign: "-1px" }} />
                  записи
               </span>
               <span>
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, borderRadius: "2px", boxShadow: `inset 0 0 0 2px ${PAPER.plan}`, mr: 0.5, verticalAlign: "-1px" }} />
                  по расписанию
               </span>
            </Stack>

            <Box sx={{ mt: 2, minHeight: 72 }}>
               <Typography sx={{ fontSize: 13, color: "text.secondary", mb: 1, fontVariantNumeric: "tabular-nums" }}>
                  {formatDate(selected)}, {keyToDate(selected).toLocaleDateString("ru-RU", { weekday: "long" })}
                  {planned.has(selected) && !list.length && " · стрим по расписанию"}
               </Typography>
               {!list.length && !planned.has(selected) && <Typography sx={{ fontSize: 14, color: "text.disabled" }}>В этот день записей нет</Typography>}
               <Stack sx={{ gap: 0.75 }}>
                  {list.map((s) => (
                     <Stack
                        key={s.id}
                        direction="row"
                        component="a"
                        href={streamHref(streamer.id, s.id)}
                        onClick={onClose}
                        sx={{ gap: 1.25, alignItems: "center", p: 0.75, borderRadius: "2px", bgcolor: "#121215", border: "1px solid rgba(255, 255, 255, 0.08)", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: "#18181C" } }}
                     >
                        {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 96, aspectRatio: "16 / 9", objectFit: "cover", borderRadius: "2px", flex: "none" }} />}
                        <Box sx={{ minWidth: 0 }}>
                           <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3 }}>
                              {s.shortTitle || s.title}
                           </Typography>
                           {s.duration > 0 && <Typography sx={{ fontSize: 12, color: "text.secondary" }}>{Math.round(s.duration / 360) / 10} ч</Typography>}
                        </Box>
                     </Stack>
                  ))}
               </Stack>
            </Box>
         </Box>
      </Dialog>
      </>
   );
}

/*
 * График стримов — только в разработке (npm start): дни недели и время, «Сохранить» пишет в lite/data/config.js
 * (через /api/schedule на локальном сервере) и пересобирает данные сайта. На Vercel этой кнопки нет.
 */
const WEEK = [
   [1, "Пн"],
   [2, "Вт"],
   [3, "Ср"],
   [4, "Чт"],
   [5, "Пт"],
   [6, "Сб"],
   [0, "Вс"],
];
const pad2 = (n) => String(n || 0).padStart(2, "0");

function ScheduleEditor({ schedule, onClose }) {
   const s = schedule || {};
   const [days, setDays] = useState(() => new Set(s.weekdays || [1, 3, 5]));
   const [start, setStart] = useState(`${pad2(s.startHour ?? 19)}:${pad2(s.startMinute)}`);
   const [end, setEnd] = useState(`${pad2(s.endHour ?? 23)}:${pad2(s.endMinute)}`);
   const [status, setStatus] = useState(null);
   const toggle = (d) =>
      setDays((prev) => {
         const next = new Set(prev);
         if (next.has(d)) next.delete(d);
         else next.add(d);
         return next;
      });
   const save = async () => {
      const [startHour, startMinute] = start.split(":").map(Number);
      const [endHour, endMinute] = end.split(":").map(Number);
      setStatus({ busy: true, text: "Сохраняю…" });
      try {
         const response = await fetch("/api/schedule", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ startHour, startMinute, endHour, endMinute, weekdays: WEEK.map(([d]) => d).filter((d) => days.has(d)), timezone: s.timezone || "Europe/Moscow" }),
         });
         const result = await response.json().catch(() => ({ ok: false, error: "Сервер ответил не JSON — перезапусти npm start" }));
         if (!result.ok) throw new Error(result.error || "Не сохранилось");
         setStatus({ ok: true, text: "Сохранено — обновляю страницу…" });
         setTimeout(() => window.location.reload(), 600);
      } catch (error) {
         setStatus({ ok: false, text: error.message });
      }
   };
   const field = { font: "inherit", fontSize: 16, color: "#fff", bgcolor: "#121215", border: "1px solid rgba(255, 255, 255, 0.12)", px: 1, height: 40, colorScheme: "dark" };
   return (
      <Dialog open onClose={onClose} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { bgcolor: "#09090B", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: 0, p: 2.5 } } }}>
         <Typography sx={{ fontWeight: 700, fontSize: 18 }}>График стримов</Typography>
         <Typography sx={{ mt: 0.5, fontSize: 13, color: color.muted }}>Время — МСК. Сохранится в lite/data/config.js</Typography>
         <Stack direction="row" sx={{ mt: 2, gap: 0.5 }}>
            {WEEK.map(([d, label]) => {
               const on = days.has(d);
               return (
                  <Box
                     key={d}
                     component="button"
                     type="button"
                     aria-pressed={on}
                     onClick={() => toggle(d)}
                     sx={{ flex: 1, height: 40, border: 0, font: "inherit", fontWeight: 700, cursor: "pointer", color: on ? "#fff" : alpha("#fff", 0.5), bgcolor: on ? PAPER.red : "#121215", outline: on ? "1px solid #ff5a5f" : "1px solid rgba(255,255,255,.08)", outlineOffset: -1 }}
                  >
                     {label}
                  </Box>
               );
            })}
         </Stack>
         <Stack direction="row" sx={{ mt: 2, gap: 1.5, alignItems: "center" }}>
            <Box component="label" sx={{ display: "grid", gap: 0.5, fontSize: 13, color: color.muted, flex: 1 }}>
               Начало
               <Box component="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} sx={field} />
            </Box>
            <Box component="label" sx={{ display: "grid", gap: 0.5, fontSize: 13, color: color.muted, flex: 1 }}>
               Конец
               <Box component="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} sx={field} />
            </Box>
         </Stack>
         {status && <Typography sx={{ mt: 1.5, fontSize: 14, color: status.busy ? color.muted : status.ok ? "#6fdc6f" : "#ff8080" }}>{status.text}</Typography>}
         <Stack direction="row" sx={{ mt: 2.5, gap: 1, justifyContent: "flex-end" }}>
            <Box component="button" type="button" onClick={onClose} sx={{ height: 40, px: 2, border: 0, font: "inherit", fontWeight: 600, color: "#fff", bgcolor: "transparent", cursor: "pointer" }}>
               Отмена
            </Box>
            <Box component="button" type="button" disabled={!days.size || (status && status.busy)} onClick={save} sx={{ height: 40, px: 2.5, border: 0, font: "inherit", fontWeight: 700, color: "#fff", bgcolor: PAPER.red, cursor: "pointer", "&:disabled": { opacity: 0.5, cursor: "default" } }}>
               Сохранить
            </Box>
         </Stack>
      </Dialog>
   );
}
