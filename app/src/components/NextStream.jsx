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
import { streamHref } from "../lib/router.js";
import { IconBtn } from "../kit/base.jsx";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiBroadcastLine, RiCalendarLine, RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from "../lib/icons.js";
import { color, radius } from "../kit/tokens.js";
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
 * Кнопка «Календарь» открывает месяц как на печатном календаре: дни соседних месяцев, выходные, дни стримов красным.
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
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const MONTHS_OF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const WEEKDAYS_FULL = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
const PAST_DAYS = 45; // сколько последних дней со стримами в ленте (остальные — в календаре)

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

function StreamStrip({ schedule, streamer, streams, now, next, tz, onCalendar }) {
   const scroller = useRef(null);
   const days = useStreamDays(streams);
   const today = dayKey(now, tz);
   const upcoming = useMemo(() => upcomingStreams(schedule, now, 14), [schedule, today]); // eslint-disable-line react-hooks/exhaustive-deps

   const items = useMemo(() => {
      const map = new Map();
      const past = [...days.keys()].filter((k) => k <= today).sort().slice(-PAST_DAYS);
      for (const key of past) map.set(key, { key, streams: days.get(key), plan: null });
      upcoming.forEach((plan, i) => {
         const key = dayKey(plan.start, tz);
         const item = map.get(key) || { key, streams: [], plan: null };
         item.plan = { ...plan, first: i === 0 };
         map.set(key, item);
      });
      if (!map.has(today)) map.set(today, { key: today, streams: [], plan: null });
      return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
   }, [days, upcoming, today, tz]);

   // Ближайший стрим — по центру ленты
   useLayoutEffect(() => {
      const el = scroller.current;
      const mark = el && el.querySelector("[data-next]");
      if (mark) el.scrollLeft = mark.offsetLeft + mark.offsetWidth / 2 - el.clientWidth / 2;
   }, [items.length]);

   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-strip-day]", { autoAlpha: 0, y: 12, stagger: { each: 0.012, from: "center" }, duration: 0.45, delay: 0.1 });
      },
      { scope: scroller }
   );

   const scrollBy = (dir) => {
      const el = scroller.current;
      if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: reducedMotion() ? "auto" : "smooth" });
   };

   let month = null;
   return (
      <Box sx={{ position: "relative", "&:hover [data-strip-arrow]": { opacity: 1 } }}>
         <Stack
            ref={scroller}
            direction="row"
            role="list"
            aria-label="Стримы по дням"
            sx={{
               gap: 0.75,
               alignItems: "stretch",
               overflowX: "auto",
               px: "var(--page-pad)",
               py: 1,
               scrollbarWidth: "none",
               "&::-webkit-scrollbar": { display: "none" },
               maskImage: "linear-gradient(to right, transparent, #000 48px, #000 calc(100% - 48px), transparent)",
            }}
         >
            <Box
               component="button"
               type="button"
               onClick={() => onCalendar(today)}
               aria-label="Открыть календарь стримов"
               title="Календарь стримов"
               sx={{ flex: "none", width: 72, display: "grid", placeItems: "center", alignContent: "center", gap: 0.5, border: `1px solid ${color.border}`, borderRadius: `${radius.md}px`, bgcolor: "transparent", color: "text.primary", font: "inherit", fontSize: 11, fontWeight: 600, cursor: "pointer", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}
            >
               <RiCalendarLine size={22} />
               Календарь
            </Box>
            {items.map((item) => {
               const date = keyToDate(item.key);
               const newMonth = month !== date.getMonth();
               month = date.getMonth();
               if (item.plan && item.plan.first) return <NextDay key={item.key} next={next} now={now} tz={tz} date={date} streamer={streamer} />;
               return <StripDay key={item.key} item={item} date={date} showMonth={newMonth} isToday={item.key === today} streamer={streamer} tz={tz} onCalendar={onCalendar} />;
            })}
         </Stack>
         {[-1, 1].map((dir) => (
            <IconBtn
               key={dir}
               data-strip-arrow
               tone="soft"
               size="sm"
               aria-label={dir < 0 ? "Раньше" : "Позже"}
               onClick={() => scrollBy(dir)}
               sx={{ display: { xs: "none", md: "inline-flex" }, position: "absolute", top: "50%", [dir < 0 ? "left" : "right"]: 8, transform: "translateY(-50%)", opacity: 0, transition: "opacity .2s", zIndex: 1 }}
            >
               {dir < 0 ? <RiArrowLeftSLine size={20} /> : <RiArrowRightSLine size={20} />}
            </IconBtn>
         ))}
      </Box>
   );
}

// Ближайший стрим: широкий блок цвета стримера с отсчётом внутри (или «в эфире»)
function NextDay({ next, now, tz, date, streamer }) {
   const clock = useRef(null);
   const roller = useRef(null);
   const parts = splitDuration(next.start - now);
   const text = (parts.days > 0 ? parts.days + "д " : "") + [parts.hours, parts.minutes, parts.seconds].map((n) => String(n).padStart(2, "0")).join(":");

   useLayoutEffect(() => {
      if (!clock.current) return;
      if (!roller.current || roller.current.root !== clock.current) roller.current = createRoller(clock.current);
      roller.current.set(text);
   }, [text]);

   const live = streamer.links && streamer.links.find((g) => g.title === "Стрим");
   return (
      <Box
         role="listitem"
         data-strip-day
         data-next
         component={next.live && live ? "a" : "div"}
         href={next.live && live ? live.items[0].url : undefined}
         target="_blank"
         rel="noopener"
         sx={{
            flex: "none",
            width: { xs: 236, md: 280 },
            px: 2,
            py: 1.25,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 0.5,
            borderRadius: `${radius.md}px`,
            bgcolor: "primary.main",
            color: "#fff",
            textDecoration: "none",
            boxShadow: (t) => `0 10px 30px ${alpha(t.palette.primary.main, 0.35)}`,
         }}
      >
         <Typography component="span" sx={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", opacity: 0.9 }}>
            {next.live ? "Сейчас в эфире" : `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS_OF[date.getMonth()]} · ${formatClock(next.start, tz)} МСК`}
         </Typography>
         {next.live ? (
            <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
               <span className="live-dot" style={{ width: 12, height: 12 }} />
               <Typography component="span" sx={{ fontSize: 30, fontWeight: 600, lineHeight: 1 }}>
                  {streamer.name} в эфире
               </Typography>
            </Stack>
         ) : (
            <Box ref={clock} aria-label={`До стрима ${formatIn(next.start, now)}`} sx={{ fontSize: { xs: 34, md: 40 }, fontWeight: 600, lineHeight: 1, "--roll-w": "0.6em", "--roll-sep-w": "0.28em" }} />
         )}
      </Box>
   );
}

function StripDay({ item, date, showMonth, isToday, streamer, tz, onCalendar }) {
   const { streams, plan } = item;
   const past = streams.length > 0 && !plan;
   const single = streams.length === 1 ? streams[0] : null;
   const hours = streams.reduce((sum, s) => sum + (s.duration || 0), 0) / 3600;
   const note = plan ? formatClock(plan.start, tz) : streams.length > 1 ? `${streams.length} записи` : streams.length ? (hours >= 1 ? `${Math.round(hours)} ч` : "запись") : isToday ? "сегодня" : "";
   const linkProps = single && !plan ? { component: "a", href: streamHref(streamer.id, single.id), title: single.shortTitle || single.title } : { component: "button", type: "button", onClick: () => onCalendar(item.key), title: "Открыть в календаре" };

   return (
      <Box
         role="listitem"
         data-strip-day
         {...linkProps}
         sx={{
            flex: "none",
            width: 64,
            py: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 0.25,
            border: plan ? `1px dashed ${alpha("#fff", 0.3)}` : "1px solid transparent",
            borderRadius: `${radius.md}px`,
            // Что было — темнее
            bgcolor: past ? alpha("#fff", 0.045) : "transparent",
            color: plan ? "text.primary" : past ? alpha("#fff", 0.55) : "text.disabled",
            outline: isToday ? `2px solid ${alpha("#fff", 0.5)}` : "none",
            outlineOffset: -2,
            font: "inherit",
            textDecoration: "none",
            cursor: "pointer",
            transition: "background-color .15s, color .15s, transform .15s",
            "&:hover": { bgcolor: alpha("#fff", 0.14), color: "#fff", transform: "translateY(-2px)" },
         }}
      >
         <Typography component="span" sx={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", opacity: 0.8 }}>
            {WEEKDAYS[date.getDay()]}
         </Typography>
         <Typography component="span" sx={{ fontSize: 22, fontWeight: 600, lineHeight: 1 }}>
            {date.getDate()}
         </Typography>
         <Typography component="span" sx={{ fontSize: 11, fontWeight: 500, opacity: showMonth ? 0.95 : 0.6 }}>
            {MONTHS_SHORT[date.getMonth()]}
         </Typography>
         {note && (
            <Typography component="span" sx={{ fontSize: 10, fontWeight: 600, opacity: 0.85, whiteSpace: "nowrap", mt: 0.25 }}>
               {note}
            </Typography>
         )}
      </Box>
   );
}

/*
 * Календарь стримов как печатный: шесть недель сеткой, дни прошлого и следующего месяца — серые,
 * выходные — розовые с красными числами, дни со стримами — тёмно-красные, по расписанию — красная рамка.
 * Нажал на день — внизу записи этого дня (ссылки на страницы записей).
 */
const PAPER = { cell: "#f4f2ee", line: "#d9d5ce", weekend: "#f4d6d8", red: "#b3131b", ink: "#141414", grey: "#a7a39c" };

function StreamCalendar({ open, onClose, initialDay, schedule, streamer, streams, now, tz }) {
   const days = useStreamDays(streams);
   const today = dayKey(now, tz);
   const [selected, setSelected] = useState(initialDay || today);
   const [view, setView] = useState(() => {
      const d = keyToDate(initialDay || today);
      return { year: d.getFullYear(), month: d.getMonth() };
   });
   const planned = useMemo(() => new Set(upcomingStreams(schedule, now, 40).map((p) => dayKey(p.start, tz))), [schedule, today]); // eslint-disable-line react-hooks/exhaustive-deps
   const years = useMemo(() => {
      const set = new Set([...days.keys()].map((k) => Number(k.slice(0, 4))));
      set.add(new Date().getFullYear());
      return [...set].sort((a, b) => a - b);
   }, [days]);

   // 42 клетки: с понедельника недели, где 1-е число, — как на настенном календаре
   const first = new Date(view.year, view.month, 1);
   const start = new Date(view.year, view.month, 1 - ((first.getDay() + 6) % 7));
   const cells = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
   const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
   const monthPrefix = `${view.year}-${String(view.month + 1).padStart(2, "0")}`;
   const monthCount = [...days.keys()].filter((k) => k.startsWith(monthPrefix)).length;
   const move = (delta) =>
      setView((v) => {
         const d = new Date(v.year, v.month + delta, 1);
         return { year: d.getFullYear(), month: d.getMonth() };
      });
   const list = days.get(selected) || [];

   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { bgcolor: "#101012", border: `1px solid ${color.border}`, borderRadius: `${radius.xl}px` } } }}>
         <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
            <Stack direction="row" sx={{ alignItems: "flex-end", gap: 1, mb: 1.5 }}>
               <Typography sx={{ fontSize: { xs: 30, sm: 40 }, fontWeight: 600, lineHeight: 1, textTransform: "uppercase" }}>{MONTHS[view.month]}</Typography>
               <Box component="select" value={view.year} onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))} aria-label="Год" sx={{ font: "inherit", fontSize: 20, fontWeight: 500, color: color.muted, bgcolor: "transparent", border: 0, cursor: "pointer", mb: "2px", "& option": { color: "#000" } }}>
                  {years.map((y) => (
                     <option key={y} value={y}>
                        {y}
                     </option>
                  ))}
               </Box>
               <Box sx={{ flex: 1 }} />
               <IconBtn size="sm" tone="ghost" aria-label="Прошлый месяц" onClick={() => move(-1)}>
                  <RiArrowLeftSLine size={22} />
               </IconBtn>
               <IconBtn size="sm" tone="ghost" aria-label="Следующий месяц" onClick={() => move(1)}>
                  <RiArrowRightSLine size={22} />
               </IconBtn>
               <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconBtn>
            </Stack>

            {/* «Бумажный» календарь */}
            <Box sx={{ borderRadius: `${radius.sm}px`, overflow: "hidden", bgcolor: PAPER.line, display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "1px", border: `1px solid ${PAPER.line}` }}>
               {WEEKDAYS_FULL.map((w, i) => (
                  <Typography key={w} sx={{ bgcolor: PAPER.cell, color: i > 4 ? PAPER.red : PAPER.ink, fontSize: { xs: 8, sm: 10 }, fontWeight: 600, textTransform: "uppercase", px: 0.5, py: 0.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "clip" }}>
                     {w}
                  </Typography>
               ))}
               {cells.map((d, i) => {
                  const key = keyOf(d);
                  const inMonth = d.getMonth() === view.month;
                  const weekend = i % 7 > 4;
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
                        aria-label={`${d.getDate()} ${MONTHS_OF[d.getMonth()]}${has ? ", есть записи" : plan ? ", стрим по расписанию" : ""}`}
                        sx={{
                           position: "relative",
                           aspectRatio: { xs: "1", sm: "1.15" },
                           p: { xs: 0.5, sm: 0.75 },
                           display: "flex",
                           alignItems: "flex-start",
                           justifyContent: "flex-start",
                           border: 0,
                           bgcolor: has && inMonth ? PAPER.red : weekend ? PAPER.weekend : PAPER.cell,
                           color: has && inMonth ? "#fff" : !inMonth ? PAPER.grey : weekend ? PAPER.red : PAPER.ink,
                           boxShadow: isSelected ? `inset 0 0 0 3px ${PAPER.ink}` : plan ? `inset 0 0 0 2px ${PAPER.red}` : key === today ? `inset 0 0 0 2px ${PAPER.ink}` : "none",
                           font: "inherit",
                           fontSize: { xs: 15, sm: 22 },
                           fontWeight: 500,
                           lineHeight: 1,
                           cursor: "pointer",
                           "&:hover": { filter: "brightness(0.93)" },
                        }}
                     >
                        {d.getDate()}
                        {has && days.get(key).length > 1 && (
                           <Box component="span" sx={{ position: "absolute", right: 5, bottom: 4, fontSize: 10, fontWeight: 600, opacity: 0.85 }}>
                              ×{days.get(key).length}
                           </Box>
                        )}
                     </Box>
                  );
               })}
            </Box>
            <Stack direction="row" sx={{ gap: 2, mt: 1, fontSize: 12, color: color.muted, flexWrap: "wrap" }}>
               <span>{monthCount ? `дней со стримами: ${monthCount}` : "в этом месяце записей нет"}</span>
               <span>
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, bgcolor: PAPER.red, mr: 0.5, verticalAlign: "-1px" }} />
                  записи
               </span>
               <span>
                  <Box component="span" sx={{ display: "inline-block", width: 10, height: 10, boxShadow: `inset 0 0 0 2px ${PAPER.red}`, bgcolor: PAPER.cell, mr: 0.5, verticalAlign: "-1px" }} />
                  по расписанию
               </span>
            </Stack>

            <Box sx={{ mt: 2, minHeight: 72 }}>
               <Typography sx={{ fontSize: 13, color: "text.secondary", mb: 1 }}>
                  {keyToDate(selected).toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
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
                        sx={{ gap: 1.25, alignItems: "center", p: 0.75, borderRadius: `${radius.md}px`, bgcolor: alpha("#fff", 0.05), color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.1) } }}
                     >
                        {s.image && <Box component="img" src={s.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 96, aspectRatio: "16 / 9", objectFit: "cover", borderRadius: `${radius.sm}px`, flex: "none" }} />}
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
