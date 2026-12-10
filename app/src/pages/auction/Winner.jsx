/*
 * Конец аукциона.
 *   Winner — экран победителя (без перебора слотов: сразу победа и салют): постер лота, название, сумма и доля,
 *   место среди лотов, сколько занял аук; отметка «уже смотрели», источник сведений; «Посмотреть» и «Закрыть».
 *   «Посмотреть» — своя ссылка лота или сайт из настроек (по номеру Кинопоиска, если он известен).
 *   Нет постера или ссылки — экран просто без них.
 *   LateDonation — донат пришёл, когда таймер уже кончился: «ПРАВИЛ НЕ ЗНАЛ».
 */
import { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { Btn, color, radius } from "../../kit";
import { gsap, reducedMotion } from "../../lib/gsap.js";
import { formatDate, count } from "../../lib/format.js";
import { titleHref } from "../../lib/router.js";
import { isMono } from "../../lib/mono.js";
import { formatSum, formatMinutes, lotLink, lotSource, watchedLabel, fitFont } from "./model.js";
import { RiExternalLinkLine, RiCheckboxCircleFill, RiTrophyLine, RiPlayFill, RiAuctionLine } from "../../lib/icons.js";

const NUMBERS = { fontVariantNumeric: "tabular-nums" };

export function Winner({ lot, title, total, took, lots, buyout = false, settings, streamer, onClose }) {
   const ref = useRef(null);
   const poster = lot.poster || (title && title.poster) || null;
   const link = lotLink(lot, title, settings);
   const source = lotSource(lot, title);
   const share = total > 0 ? Math.round((lot.sum / total) * 100) : 0;
   const watchDates = title ? Array.from(new Set(title.watch.map((w) => w.stream.date).filter(Boolean))).sort() : [];

   useEffect(() => {
      const el = ref.current;
      if (!el) return;
      const stop = confetti(el);
      if (reducedMotion()) return stop;
      const tl = gsap.timeline();
      tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 })
         .fromTo(el.querySelector("[data-card]"), { y: 30, scale: 0.94, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.6, ease: "back.out(1.6)" }, "-=0.1")
         .fromTo(el.querySelector("[data-name]"), { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.7, ease: "back.out(1.8)", clearProps: "transform" }, "-=0.35")
         .fromTo(el.querySelectorAll("[data-pop]"), { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.4, clearProps: "transform" }, "-=0.35");
      return () => {
         tl.kill();
         stop();
      };
   }, []);

   useEffect(() => {
      const onKey = (e) => e.key === "Escape" && onClose();
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [onClose]);

   return (
      <Box ref={ref} role="dialog" aria-modal="true" aria-label={`Победитель: ${lot.name}`} sx={{ position: "fixed", inset: 0, zIndex: 1300, display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.82), backdropFilter: "blur(10px)", p: { xs: 1.5, md: 3 }, overflow: "auto" }}>
         <Box
            data-card
            sx={{
               position: "relative",
               zIndex: 1,
               width: "min(860px, 100%)",
               display: "grid",
               gridTemplateColumns: poster ? { xs: "1fr", sm: "minmax(150px, 240px) minmax(0, 1fr)" } : "1fr",
               gap: { xs: 2, md: 3.5 },
               alignItems: "center",
               p: { xs: 2, md: 3.5 },
               borderRadius: `${radius.xl}`,
               bgcolor: alpha("#141416", 0.92),
               border: `1px solid ${alpha(color.gold, 0.35)}`,
               boxShadow: `0 30px 80px rgba(0,0,0,.6), 0 0 0 1px ${alpha("#fff", 0.04)} inset`,
               overflow: "hidden",
            }}
         >
            {/* Свет от постера за карточкой */}
            {poster && <Box aria-hidden component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", filter: "blur(40px) brightness(.35) saturate(1.3)", transform: "scale(1.3)", zIndex: -1 }} />}
            {poster && (
               <Box sx={{ width: { xs: 150, sm: 1 }, mx: { xs: "auto", sm: 0 }, aspectRatio: "2 / 3", borderRadius: `${radius.lg}`, overflow: "hidden", bgcolor: color.cover, boxShadow: `0 0 0 1px ${alpha("#fff", 0.2)}, 0 20px 50px rgba(0,0,0,.6)` }}>
                  <Box component="img" src={poster} alt={lot.name} referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", display: "block" }} />
               </Box>
            )}
            <Stack sx={{ minWidth: 0, gap: 1.25, textAlign: poster ? { xs: "center", sm: "left" } : "center", alignItems: poster ? { xs: "center", sm: "flex-start" } : "center" }}>
               <Stack data-pop direction="row" sx={{ alignItems: "center", gap: 0.75, color: color.gold, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", fontSize: 14 }}>
                  {buyout ? <RiAuctionLine size={18} /> : <RiTrophyLine size={18} />} {buyout ? "Выкуп — победитель" : "Победитель"}
               </Stack>
               <Typography data-name sx={{ fontWeight: 700, fontSize: { xs: 34, md: poster ? 52 : 72 }, lineHeight: 1.05, color: "#fff", wordBreak: "break-word", textShadow: `0 0 36px ${alpha(color.gold, 0.35)}` }}>
                  {lot.name}
               </Typography>
               {(title || lot.year) && (title ? title.title !== lot.name || title.year : lot.year) && (
                  <Typography data-pop sx={{ color: alpha("#fff", 0.7), fontSize: 16 }}>
                     {[title && title.title !== lot.name ? title.title : null, (title && title.year) || lot.year].filter(Boolean).join(", ")}
                  </Typography>
               )}

               {/* О победе — ровными блоками: сумма, доля, сколько было лотов, сколько шёл аук (без секунд) */}
               <Box data-pop sx={{ width: 1, display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" }, gap: 1, mt: 0.5 }}>
                  <Stat value={`${formatSum(lot.sum)} ₽`} label="сумма" gold />
                  <Stat value={`${share}%`} label="от всех донатов" />
                  <Stat value={count(Math.max(1, lots), "лот", "лота", "лотов")} label="было на ауке" />
                  <Stat value={took > 0 ? formatMinutes(took) : "—"} label="длился аук" />
               </Box>

               {/* Уже смотрели: отметка и когда */}
               {title && (
                  <Stack data-pop direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", justifyContent: "inherit", px: 1.25, py: 0.75, borderRadius: `${radius.md}`, bgcolor: alpha("#22c55e", 0.12), border: `1px solid ${alpha("#22c55e", 0.35)}` }}>
                     <Box component="span" sx={{ display: "inline-flex", color: "#4ade80" }}>
                        <RiCheckboxCircleFill size={18} />
                     </Box>
                     <Typography sx={{ fontSize: 14, fontWeight: 600, color: "#86efac", "&::first-letter": { textTransform: "uppercase" } }}>{watchedLabel(title)}</Typography>
                     <Typography sx={{ fontSize: 14, color: alpha("#fff", 0.75) }}>
                        {watchDates.length ? `последний раз ${formatDate(watchDates[watchDates.length - 1])}` : ""}
                        {title.watch.length > 1 ? ` · ${count(title.watch.length, "запись", "записи", "записей")}` : ""}
                     </Typography>
                     <Box component="a" href={titleHref(streamer ? streamer.id : "", title)} target="_blank" rel="noopener" sx={{ fontSize: 14, color: "#fff", fontWeight: 600 }}>
                        в каталоге ↗
                     </Box>
                  </Stack>
               )}

               <Stack data-pop direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap", justifyContent: "inherit" }}>
                  {link && (
                     <Btn tone="accent" size="lg" href={link} target="_blank" rel="noopener" startIcon={<RiPlayFill size={20} />}>
                        Посмотреть
                     </Btn>
                  )}
                  <Btn tone="soft" size="lg" onClick={onClose} autoFocus={!link}>
                     Закрыть
                  </Btn>
               </Stack>

               {source && (
                  <Typography data-pop sx={{ fontSize: 12.5, color: alpha("#fff", 0.5) }}>
                     Сведения о лоте:{" "}
                     <Box component="a" href={source.url || titleHref(streamer ? streamer.id : "", title)} target="_blank" rel="noopener" sx={{ color: alpha("#fff", 0.75), display: "inline-flex", alignItems: "center", gap: 0.25 }}>
                        {source.label} <RiExternalLinkLine size={12} />
                     </Box>
                     {link && !lot.url && (
                        <>
                           {" · «Посмотреть» — "}
                           {settings.openSite}
                        </>
                     )}
                  </Typography>
               )}
            </Stack>
         </Box>
      </Box>
   );
}

// Блок статистики: значение (влезает в ширину — длинная сумма мельче) и подпись под ним, все одной высоты
function Stat({ value, label, gold = false }) {
   return (
      <Box sx={{ minWidth: 0, px: 1.25, py: 1, borderRadius: `${radius.md}`, bgcolor: alpha("#fff", 0.05), border: `1px solid ${alpha("#fff", 0.08)}`, display: "flex", flexDirection: "column", justifyContent: "space-between", textAlign: "left" }}>
         <Typography sx={{ fontSize: { xs: `${fitFont(value, 120, 24)}px`, md: `${fitFont(value, 120, 26)}px` }, fontWeight: 700, color: gold ? color.gold : "#fff", lineHeight: 1.15, whiteSpace: "nowrap", ...NUMBERS }}>{value}</Typography>
         <Typography sx={{ fontSize: 12.5, color: alpha("#fff", 0.55), mt: 0.25 }}>{label}</Typography>
      </Box>
   );
}

// Донат после конца таймера
export function LateDonation({ info, rules, onKeep, onUndo }) {
   const ref = useRef(null);
   useEffect(() => {
      if (!ref.current || reducedMotion()) return;
      const stamp = ref.current.querySelector("[data-stamp]");
      const tl = gsap.timeline();
      tl.fromTo(ref.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }).fromTo(stamp, { scale: 2.4, rotation: -14, autoAlpha: 0 }, { scale: 1, rotation: -6, autoAlpha: 1, duration: 0.45, ease: "back.out(2.2)" });
      return () => tl.kill();
   }, []);
   useEffect(() => {
      const onKey = (e) => e.key === "Escape" && onKeep();
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [onKeep]);
   return (
      <Box ref={ref} role="alertdialog" aria-modal="true" aria-label="ПРАВИЛ НЕ ЗНАЛ" sx={{ position: "fixed", inset: 0, zIndex: 1400, display: "grid", placeItems: "center", bgcolor: alpha("#000", 0.8), backdropFilter: "blur(6px)", p: 2 }}>
         <Stack sx={{ width: "min(640px, 100%)", alignItems: "center", textAlign: "center", gap: 2, p: { xs: 2.5, md: 4 }, borderRadius: `${radius.xl}`, bgcolor: alpha("#141416", 0.95), border: `1px solid ${alpha(color.red, 0.5)}` }}>
            <Typography
               data-stamp
               sx={{ fontWeight: 900, fontSize: { xs: 30, sm: 44, md: 52 }, lineHeight: 1, whiteSpace: "nowrap", color: color.red, letterSpacing: "0.02em", px: 2, py: 1, my: 1, border: `5px solid ${color.red}`, borderRadius: "8px", transform: "rotate(-6deg)", textShadow: `0 0 30px ${alpha(color.red, 0.5)}` }}
            >
               ПРАВИЛ НЕ ЗНАЛ
            </Typography>
            <Typography sx={{ fontSize: 17, color: alpha("#fff", 0.85), mt: 1 }}>
               Донат{" "}
               <b style={{ color: "#fff", fontVariantNumeric: "tabular-nums" }}>+{formatSum(info.amount)} ₽</b> в «{info.name}» пришёл, когда таймер уже кончился.
            </Typography>
            {rules && (
               <Box sx={{ width: 1, textAlign: "left", p: 1.5, borderRadius: `${radius.md}`, bgcolor: alpha("#fff", 0.05), border: `1px solid ${color.border}` }}>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted, mb: 0.5 }}>Правила</Typography>
                  <Typography sx={{ fontSize: 15, whiteSpace: "pre-wrap", color: alpha("#fff", 0.85) }}>{rules}</Typography>
               </Box>
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
               <Btn tone="accent" size="lg" onClick={onUndo} autoFocus>
                  Не засчитывать
               </Btn>
               <Btn tone="soft" size="lg" onClick={onKeep}>
                  Засчитать
               </Btn>
            </Stack>
         </Stack>
      </Box>
   );
}

/*
 * Салют: из двух нижних углов вылетают конфетти и падают вниз. Без библиотек — кусочки и GSAP.
 * Возвращает функцию «убрать».
 */
function confetti(container, pieces = 160) {
   const colors = isMono() ? ["#ffffff", "#d9d9d9", "#a6a6a6", "#737373", "#f2f2f2"] : [color.gold, "#ff3b30", "#22c55e", "#3b82f6", "#a855f7", "#ffffff", "#ff922b"];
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
