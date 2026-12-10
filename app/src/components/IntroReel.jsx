/*
 * Заставка перед просмотром — как в кино перед фильмом:
 *   1. «ЖМИЛЕВСКИЙ.РФ представляет»
 *   2. реакция Жмиля на фильм «Казино» — где лежит (VK Видео · ник · дата), серии и время куска
 *   3. предупреждения: возраст, мат, курение, эротика…; плашка иностранного агента, если источник в списке
 * Нажатие, Esc, Enter или «Пропустить» — сразу к видео. «Не показывать» — выключает заставку совсем.
 * Данные — lib/intro.js, список предупреждений и иноагентов — src/data/warnings.js.
 */
import { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { gsap, useGSAP } from "../lib/gsap.js";
import { setPref } from "../lib/store.js";
import { font, LinkIcon, Grain } from "../kit";
import { RiSkipForwardLine } from "../lib/icons.js";

export default function IntroReel({ info, onDone }) {
   const root = useRef(null);
   const timeline = useRef(null);
   const done = useRef(false);
   const finish = () => {
      if (done.current) return;
      done.current = true;
      if (timeline.current) timeline.current.kill();
      gsap.to(root.current, { autoAlpha: 0, duration: 0.35, onComplete: onDone });
   };

   useGSAP(
      () => {
         const hasWarnings = info.age != null || info.warnings.length > 0 || info.agent;
         const tl = gsap.timeline({ onComplete: finish });
         timeline.current = tl;
         gsap.set("[data-slide]", { autoAlpha: 0 });
         tl.set('[data-slide="1"]', { autoAlpha: 1 })
            .from('[data-slide="1"] [data-brand]', { autoAlpha: 0, letterSpacing: "0.5em", duration: 1.1, ease: "power3.out" })
            .from('[data-slide="1"] [data-line]', { scaleX: 0, duration: 0.8, ease: "power2.inOut" }, "<0.25")
            .from('[data-slide="1"] [data-sub]', { autoAlpha: 0, y: 10, duration: 0.6 }, "<0.35")
            .to('[data-slide="1"]', { autoAlpha: 0, duration: 0.45 }, "+=0.7")
            .to('[data-slide="2"]', { autoAlpha: 1, duration: 0.3 })
            .from('[data-slide="2"] [data-i]', { autoAlpha: 0, y: 16, stagger: 0.12, duration: 0.55, ease: "power2.out" }, "<")
            .to('[data-slide="2"]', { autoAlpha: 0, duration: 0.4 }, "+=1.4");
         if (hasWarnings) {
            tl.to('[data-slide="3"]', { autoAlpha: 1, duration: 0.3 })
               .from('[data-slide="3"] [data-i]', { autoAlpha: 0, x: -16, stagger: 0.1, duration: 0.5, ease: "power2.out" }, "<")
               .to('[data-slide="3"]', { autoAlpha: 0, duration: 0.4 }, info.agent ? "+=3.2" : "+=2.2");
         }
         tl.eventCallback("onUpdate", () => {
            const bar = root.current && root.current.querySelector("[data-progress]");
            if (bar) bar.style.transform = `scaleX(${tl.progress()})`;
         });
      },
      { scope: root }
   );

   useEffect(() => {
      const onKey = (e) => {
         if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            finish();
         }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);

   const slide = { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", px: 4 };

   return (
      <Box
         ref={root}
         role="dialog"
         aria-label="Заставка перед просмотром"
         onClick={finish}
         sx={{ position: "absolute", inset: 0, zIndex: 6, bgcolor: "#050505", color: "#fff", overflow: "hidden", cursor: "pointer", containerType: "size" }}
      >
         <Grain opacity={0.08} />
         {/* Виньетка как у проектора */}
         <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "radial-gradient(80% 70% at 50% 50%, rgba(255,255,255,.05), rgba(0,0,0,.85))" }} />

         {/* 1 — бренд */}
         <Box data-slide="1" sx={slide}>
            <Typography data-brand sx={{ fontFamily: font.display, fontSize: "clamp(34px, 9cqw, 112px)", lineHeight: 0.9, letterSpacing: "0.06em", textTransform: "uppercase" }}>
               Жмилевский.РФ
            </Typography>
            <Box data-line sx={{ width: "min(46cqw, 520px)", height: "1px", bgcolor: alpha("#fff", 0.5), my: "2.4cqh" }} />
            <Typography data-sub sx={{ fontSize: "clamp(13px, 1.6cqw, 20px)", letterSpacing: "0.5em", textTransform: "uppercase", color: alpha("#fff", 0.75), pl: "0.5em" }}>
               представляет
            </Typography>
         </Box>

         {/* 2 — что и откуда */}
         <Box data-slide="2" sx={slide}>
            <Typography data-i sx={{ fontSize: "clamp(12px, 1.3cqw, 16px)", letterSpacing: "0.4em", textTransform: "uppercase", color: alpha("#fff", 0.6) }}>
               Реакция
            </Typography>
            <Typography data-i sx={{ mt: "1.6cqh", fontFamily: font.display, textTransform: "uppercase", fontSize: "clamp(30px, 6.4cqw, 88px)", lineHeight: 0.95, letterSpacing: "0.03em" }}>
               {info.streamer}
            </Typography>
            {info.kind && (
               <Typography data-i sx={{ mt: "1.4cqh", fontSize: "clamp(16px, 2.4cqw, 32px)", fontWeight: 600, maxWidth: "80cqw" }} className="clamp-2">
                  {info.kind} «{info.title}»
               </Typography>
            )}
            <Stack data-i direction="row" sx={{ mt: "4cqh", gap: 1.25, alignItems: "center", px: 1.5, py: 0.75, border: `1px solid ${alpha("#fff", 0.25)}`, borderRadius: "var(--r-xs)" }}>
               <LinkIcon icon={info.source.icon} size={22} />
               <Typography sx={{ fontSize: "clamp(13px, 1.4cqw, 17px)", fontWeight: 600 }}>
                  {[info.source.name, info.source.who, info.date].filter(Boolean).join(" · ")}
               </Typography>
            </Stack>
            {info.extra && (
               <Typography data-i sx={{ mt: 1.25, fontSize: "clamp(12px, 1.3cqw, 15px)", color: alpha("#fff", 0.6), fontVariantNumeric: "tabular-nums" }}>
                  {info.extra}
               </Typography>
            )}
         </Box>

         {/* 3 — предупреждения */}
         <Box data-slide="3" sx={{ ...slide, alignItems: "stretch", textAlign: "left", px: "8cqw" }}>
            <Stack direction="row" sx={{ gap: "4cqw", alignItems: "center", justifyContent: "center" }}>
               {info.age != null && (
                  <Box data-i sx={{ flex: "none", display: "grid", placeItems: "center", width: "clamp(72px, 13cqw, 160px)", aspectRatio: "1", border: "3px solid #fff", borderRadius: "var(--r-sm)", fontFamily: font.display, fontSize: "clamp(32px, 6cqw, 76px)", lineHeight: 1 }}>
                     {info.age}+
                  </Box>
               )}
               <Stack sx={{ gap: "1.6cqh", minWidth: 0 }}>
                  {info.warnings.map((w) => (
                     <Box key={w.id} data-i>
                        <Typography sx={{ fontSize: "clamp(15px, 2cqw, 26px)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", lineHeight: 1.1 }}>{w.label}</Typography>
                        {w.note && <Typography sx={{ fontSize: "clamp(12px, 1.3cqw, 16px)", color: alpha("#fff", 0.65), mt: 0.25 }}>{w.note}</Typography>}
                     </Box>
                  ))}
                  {!info.warnings.length && info.age != null && (
                     <Typography data-i sx={{ fontSize: "clamp(15px, 2cqw, 26px)", fontWeight: 700, textTransform: "uppercase" }}>
                        Возрастное ограничение
                     </Typography>
                  )}
               </Stack>
            </Stack>
            {info.agent && (
               <Box data-i sx={{ mt: "5cqh", mx: "auto", maxWidth: 900, p: "1.6cqh 2cqw", border: `2px solid ${alpha("#fff", 0.85)}`, borderRadius: "2px" }}>
                  <Typography sx={{ fontSize: "clamp(11px, 1.35cqw, 16px)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.03em", lineHeight: 1.35 }}>{info.agent.text}</Typography>
               </Box>
            )}
         </Box>

         {/* Низ: прогресс, «не показывать», «пропустить» */}
         <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2, bgcolor: alpha("#fff", 0.1) }}>
            <Box data-progress sx={{ height: 1, bgcolor: "primary.main", transformOrigin: "left", transform: "scaleX(0)" }} />
         </Box>
         <Stack direction="row" sx={{ position: "absolute", left: 0, right: 0, bottom: 12, px: 2, alignItems: "center", gap: 2, zIndex: 2 }}>
            <ButtonBase
               onClick={(e) => {
                  e.stopPropagation();
                  setPref("intro", false);
                  finish();
               }}
               sx={{ fontSize: 13, color: alpha("#fff", 0.5), px: 1, py: 0.5, borderRadius: "var(--r-xs)", "&:hover": { color: "#fff" } }}
            >
               Не показывать заставку
            </ButtonBase>
            <ButtonBase
               onClick={(e) => {
                  e.stopPropagation();
                  finish();
               }}
               sx={{ ml: "auto", gap: 0.75, fontSize: 15, fontWeight: 600, px: 1.75, height: 40, borderRadius: "var(--r-sm)", bgcolor: alpha("#fff", 0.12), "&:hover": { bgcolor: alpha("#fff", 0.2) } }}
            >
               Пропустить <RiSkipForwardLine size={18} />
            </ButtonBase>
         </Stack>
      </Box>
   );
}
