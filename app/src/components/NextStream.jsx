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
import { RiBroadcastLine, RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from "../lib/icons.js";
import { color, radius, font } from "../kit/tokens.js";
import { createRoller } from "../lib/roll.js";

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
 * Лента дней одной полосой: сверху месяц пиксельным шрифтом и год (нажал — календарь на весь год),
 * ниже — дни подряд, разделённые промежутком, без названий дней недели. День со стримом — тёмно-красный,
 * по расписанию — со временем. Рамкой выделен только активный день — ближайший стрим: он шире остальных,
 * в нём отсчёт до стрима и дата «2026/12/13». Листается мышью, свайпом и стрелками; месяц сверху меняется с лентой.
 */
const STRIP_BEFORE = 35; // дней назад
const STRIP_AFTER = 21; // дней вперёд
const STRIP_GAP = { xs: "4px", md: "6px" };

function StreamStrip({ schedule, streamer, streams, now, next, tz, onCalendar }) {
   const scroller = useRef(null);
   const frame = useRef(0);
   const days = useStreamDays(streams);
   const today = dayKey(now, tz);
   const upcoming = useMemo(() => upcomingStreams(schedule, now, 14), [schedule, today]); // eslint-disable-line react-hooks/exhaustive-deps
   const [shown, setShown] = useState(null); // месяц и год у левого края ленты
   // Активный день — ближайший стрим (идёт сейчас — сегодня)
   const activeKey = next ? (next.live ? today : dayKey(next.start, tz)) : null;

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

   // Какой месяц у левого края — его название сверху
   const updateMonth = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
         const el = scroller.current;
         if (!el) return;
         const left = el.getBoundingClientRect().left + 48;
         const cell = [...el.querySelectorAll("[data-strip-day]")].find((c) => c.getBoundingClientRect().right > left);
         const date = keyToDate(cell ? cell.dataset.key : today);
         setShown((old) => (old && old.month === date.getMonth() && old.year === date.getFullYear() ? old : { month: date.getMonth(), year: date.getFullYear() }));
      });
   };

   // Сегодня — в левой трети ленты: видно и прошлое, и ближайшие стримы
   useLayoutEffect(() => {
      const el = scroller.current;
      const mark = el && el.querySelector("[data-today]");
      if (mark) el.scrollLeft = Math.max(0, mark.offsetLeft - el.clientWidth / 3);
      updateMonth();
   }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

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

   const head = shown || { month: keyToDate(today).getMonth(), year: keyToDate(today).getFullYear() };
   return (
      <Box sx={{ position: "relative", "&:hover [data-strip-arrow]": { opacity: 1 } }}>
         {/* Шапка: месяц и год — пиксельным шрифтом на чёрных плашках; год открывает календарь на весь год */}
         <Stack direction="row" sx={{ alignItems: "flex-end", gap: 1, px: "var(--page-pad)", mb: 1 }}>
            <Typography component="h2" sx={{ ...pixelPlate, fontSize: { xs: 24, md: 36 } }}>
               {MONTHS[head.month]}
            </Typography>
            <Box sx={{ flex: 1 }} />
            <Box component="button" type="button" onClick={() => onCalendar(today)} title="Календарь стримов на весь год" sx={{ ...pixelPlate, fontSize: { xs: 20, md: 28 }, cursor: "pointer", border: 0, "&:hover": { color: "#ff5a5f" } }}>
               {head.year}
            </Box>
         </Stack>

         <Box
            ref={scroller}
            role="list"
            aria-label="Стримы по дням"
            onScroll={updateMonth}
            sx={{
               display: "flex",
               gap: STRIP_GAP,
               alignItems: "stretch",
               overflowX: "auto",
               overscrollBehaviorX: "contain",
               scrollSnapType: "x proximity",
               scrollPaddingInline: "var(--page-pad)",
               px: "var(--page-pad)",
               py: "3px",
               scrollbarWidth: "none",
               "&::-webkit-scrollbar": { display: "none" },
            }}
         >
            {items.map((item) =>
               item.key === activeKey ? (
                  <ActiveDay key={item.key} item={item} next={next} now={now} tz={tz} streamer={streamer} isToday={item.key === today} />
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
               sx={{ display: { xs: "none", md: "inline-flex" }, position: "absolute", bottom: 32, [dir < 0 ? "left" : "right"]: 8, opacity: 0, transition: "opacity .2s", zIndex: 1 }}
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
const dayShape = { flex: "none", height: DAY_H, borderRadius: "10px", scrollSnapAlign: "start" };

// «2026-12-13» → «2026/12/13»
const slashDate = (key) => String(key).replace(/-/g, "/");

/*
 * Активный день — ближайший стрим: шире остальных, в рамке. Внутри — отсчёт до стрима (цифры прокручиваются)
 * или «В эфире», ниже — дата «2026/12/13»
 */
function ActiveDay({ item, next, now, tz, streamer, isToday }) {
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
         component={liveUrl ? "a" : "div"}
         href={liveUrl || undefined}
         target={liveUrl ? "_blank" : undefined}
         rel={liveUrl ? "noopener" : undefined}
         title={`Стрим ${slashDate(item.key)} в ${formatClock(next.start, tz)} МСК`}
         sx={{
            ...dayShape,
            width: { xs: 176, md: 248 },
            p: { xs: 1, md: 1.25 },
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            background: next.live ? `linear-gradient(180deg, #a3131c 0%, ${PAPER.red} 55%, #5c0a10 100%)` : "#121215",
            outline: `2px solid ${next.live ? "#ff5a5f" : PAPER.ink}`,
            outlineOffset: -2,
            color: "#fff",
            textDecoration: "none",
         }}
      >
         {next.live ? (
            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontFamily: font.mono, fontSize: { xs: 22, md: 30 }, lineHeight: 1, textTransform: "uppercase" }}>
               <span className="live-dot" /> В эфире
            </Box>
         ) : (
            <Box ref={clock} aria-label={`До стрима ${formatIn(next.start - now)}`} sx={{ fontFamily: font.mono, fontSize: { xs: 24, md: 34 }, lineHeight: 1.05, color: "#fff", overflow: "hidden", "--roll-w": "0.62em", "--roll-sep-w": "0.34em" }} />
         )}
         <Box component="span" sx={{ fontFamily: font.mono, fontSize: { xs: 14, md: 18 }, lineHeight: 1, color: alpha("#fff", 0.75), letterSpacing: "0.02em" }}>
            {slashDate(item.key)}
         </Box>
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
            width: { xs: 64, md: 88 },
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
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" slotProps={{ paper: { sx: { bgcolor: "#09090B", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: "20px" } } }}>
         <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 2 }}>
               <IconBtn size="sm" tone="ghost" aria-label="Прошлый год" disabled={year <= years[0]} onClick={() => setYear((y) => y - 1)}>
                  <RiArrowLeftSLine size={22} />
               </IconBtn>
               <Typography sx={{ ...pixelPlate, fontSize: { xs: 28, sm: 38 } }}>{year}</Typography>
               <IconBtn size="sm" tone="ghost" aria-label="Следующий год" disabled={year >= Math.max(years[years.length - 1], new Date().getFullYear())} onClick={() => setYear((y) => y + 1)}>
                  <RiArrowRightSLine size={22} />
               </IconBtn>
               <Typography sx={{ ml: 1, fontSize: 13, color: color.muted }}>{yearCount ? `дней со стримами: ${yearCount}` : "в этом году записей нет"}</Typography>
               <Box sx={{ flex: 1 }} />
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
                     <Box key={name} sx={{ p: 1.25, borderRadius: "16px", bgcolor: "#121215", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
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
                                       borderRadius: "5px",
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
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, borderRadius: "3px", bgcolor: PAPER.red, mr: 0.5, verticalAlign: "-1px" }} />
                  записи
               </span>
               <span>
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, borderRadius: "3px", boxShadow: `inset 0 0 0 2px ${PAPER.plan}`, mr: 0.5, verticalAlign: "-1px" }} />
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
                        sx={{ gap: 1.25, alignItems: "center", p: 0.75, borderRadius: "12px", bgcolor: "#121215", border: "1px solid rgba(255, 255, 255, 0.08)", color: "inherit", textDecoration: "none", "&:hover": { bgcolor: "#18181C" } }}
                     >
                        {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 96, aspectRatio: "16 / 9", objectFit: "cover", borderRadius: "8px", flex: "none" }} />}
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
   );
}
