/*
 * Заставка перед просмотром — как в кино перед фильмом, по шагам (≈ 8–11 с, «Пропустить» — сразу к видео):
 *   1. Логотип ЖМИЛЕВСКИЙ.РФ в духе заставки «Фонда кино» (2014): на чёрном щит с вырезанной «Ж» близко и медленно
 *      поворачивается, отъезжает и делает оборот, буквы названия прилетают из глубины и встают на места, весь логотип
 *      плавно поворачивается, чуть отъезжает и по нему проходит блик; снизу — «представляет».
 *      Звук — свой «та-дам» (lib/sound.js, синтез в браузере, без файлов и лицензий), отключается тут же кнопкой 🔊.
 *   1½. «Вы смотрите это на ЖМИЛЕВСКИЙ.РФ» и блоки с цифрами сайта (записи, кино, аниме, игры…) — свой слайд,
 *      настраивается в /app/settings → «Заставка» (components/WatchingSlide.jsx, lib/watching.js); цифры отсчитываются
 *   2. реакция Жмиля на фильм «Казино» — где лежит (VK Видео · ник · дата), серии и время куска
 *   3. предупреждения: возраст, мат, курение, эротика…; плашка иностранного агента, если источник в списке
 * Дальше видео во весь экран, сверху по центру логотип фильма (InlineShell.FullInfo).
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
import { setPref, useStore, KEYS } from "../lib/store.js";
import { playTadum } from "../lib/sound.js";
import { font, LinkIcon, Grain } from "../kit";
import { RiSkipForwardLine, RiVolumeUpLine, RiVolumeMuteLine } from "../lib/icons.js";
import { watchingConfig, useSiteNumbers, useTgEmoji } from "../lib/watching.js";
import WatchingSlide from "./WatchingSlide.jsx";

const BRAND = "ЖМИЛЕВСКИЙ.РФ";

// Щит с вырезанной «Ж» — цвет сайта (по умолчанию фиолетовый, как у «Фонда кино»), фаска и тень «выреза»
function Shield() {
   return (
      <Box component="svg" viewBox="0 0 100 120" aria-hidden sx={{ display: "block", width: 1, height: 1, overflow: "visible", filter: "drop-shadow(0 18px 40px rgba(0,0,0,.65))" }}>
         <defs>
            <linearGradient id="intro-shield" x1="0" y1="0" x2="1" y2="1">
               <stop offset="0" style={{ stopColor: "color-mix(in srgb, var(--md-sys-color-primary) 70%, #fff)" }} />
               <stop offset="0.45" style={{ stopColor: "var(--md-sys-color-primary)" }} />
               <stop offset="1" style={{ stopColor: "color-mix(in srgb, var(--md-sys-color-primary) 45%, #000)" }} />
            </linearGradient>
            <linearGradient id="intro-rim" x1="0" y1="0" x2="0" y2="1">
               <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
               <stop offset="1" stopColor="#fff" stopOpacity="0.08" />
            </linearGradient>
            <clipPath id="intro-shield-clip">
               <path d="M50 2 L94 14 V58 C94 86 74 106 50 118 C26 106 6 86 6 58 V14 Z" />
            </clipPath>
         </defs>
         <path d="M50 2 L94 14 V58 C94 86 74 106 50 118 C26 106 6 86 6 58 V14 Z" fill="url(#intro-shield)" />
         {/* Фаска: светлый край сверху, внутренний контур */}
         <path d="M50 2 L94 14 V58 C94 86 74 106 50 118 C26 106 6 86 6 58 V14 Z" fill="none" stroke="url(#intro-rim)" strokeWidth="2.2" />
         <path d="M50 9 L88 19 V58 C88 82 71 99 50 110 C29 99 12 82 12 58 V19 Z" fill="none" stroke="rgba(0,0,0,.28)" strokeWidth="1.2" />
         {/* «Ж» вырезана: светлая кромка снизу и тёмная выемка */}
         <g transform="translate(21.5 41) scale(2.2)">
            <path transform="translate(0 0.7)" fill="rgba(255,255,255,.28)" d="M15.2163 0V17H10.7837V0H15.2163ZM0 17L5.19338 7.96875L0.0661578 0H5.75572L9.16285 6.64062H16.9695L20.2112 0H25.8677L20.972 7.90234L26 17H20.4427L17.5318 10.8906H8.56743L5.52417 17H0Z" />
            <path fill="rgba(0,0,0,.5)" d="M15.2163 0V17H10.7837V0H15.2163ZM0 17L5.19338 7.96875L0.0661578 0H5.75572L9.16285 6.64062H16.9695L20.2112 0H25.8677L20.972 7.90234L26 17H20.4427L17.5318 10.8906H8.56743L5.52417 17H0Z" />
         </g>
         {/* Блик по щиту */}
         <g clipPath="url(#intro-shield-clip)">
            <rect data-shield-shine x="-60" y="-10" width="34" height="150" fill="rgba(255,255,255,.55)" transform="skewX(-18)" style={{ mixBlendMode: "overlay" }} />
         </g>
      </Box>
   );
}

export default function IntroReel({ info, onDone }) {
   const root = useRef(null);
   const prefs = useStore(KEYS.prefs);
   const soundOn = prefs.introSound !== false;
   const watching = watchingConfig(prefs);
   const numbers = useSiteNumbers();
   const tg = useTgEmoji();
   const sounded = useRef(false);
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
         // «Та» — на обороте щита, «дам» и аккорд — когда буквы прилетают (один раз: в разработке React запускает дважды)
         if (!sounded.current) {
            sounded.current = true;
            playTadum({ delay: 0.95 });
         }

         // 1 — логотип в духе «Фонда кино»
         const letters = gsap.utils.toArray('[data-slide="1"] [data-letter]');
         tl.set('[data-slide="1"]', { autoAlpha: 1 })
            .fromTo('[data-slide="1"] [data-glow]', { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 1.4, ease: "power2.out" }, 0)
            // щит близко, медленно поворачивается…
            .fromTo("[data-shield]", { autoAlpha: 0, rotationY: 62, scale: 2.5, xPercent: 60 }, { autoAlpha: 1, rotationY: -14, scale: 1.65, xPercent: 30, duration: 1.15, ease: "power2.out" }, 0.05)
            // …отъезжает на место и делает оборот
            .to("[data-shield]", { rotationY: 360, scale: 1, xPercent: 0, duration: 1.15, ease: "power3.inOut" }, 1.1)
            // буквы прилетают из глубины и встают на места
            .from(
               letters,
               {
                  autoAlpha: 0,
                  z: 520,
                  y: () => gsap.utils.random(-90, 90),
                  rotationX: () => gsap.utils.random(-100, 100),
                  rotationY: () => gsap.utils.random(-70, 70),
                  duration: 0.95,
                  ease: "power3.out",
                  stagger: 0.045,
               },
               1.25
            )
            // весь логотип плавно поворачивается и чуть отъезжает
            .fromTo("[data-lockup]", { rotationY: -11, scale: 1.08 }, { rotationY: 6, scale: 1, duration: 2.9, ease: "sine.inOut" }, 1.15)
            // блик по щиту и по буквам
            .fromTo("[data-shield-shine]", { attr: { x: -60 } }, { attr: { x: 140 }, duration: 0.9, ease: "power2.inOut" }, 2.55)
            .fromTo('[data-slide="1"] [data-shine]', { xPercent: -130 }, { xPercent: 230, duration: 1.1, ease: "power2.inOut" }, 2.6)
            .from('[data-slide="1"] [data-sub]', { autoAlpha: 0, y: 10, letterSpacing: "0.9em", duration: 0.7, ease: "power2.out" }, 2.75)
            .to('[data-slide="1"]', { autoAlpha: 0, duration: 0.5 }, 4.2);

         // 1½ — «Вы смотрите это на…»: надпись, название, блоки по очереди, цифры отсчитываются от нуля
         if (watching.on) {
            // fromTo, а не from: конечное состояние задано явно и не зависит от того, что сейчас на экране
            tl.to('[data-slide="w"]', { autoAlpha: 1, duration: 0.3 })
               .fromTo('[data-slide="w"] [data-w-lead]', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: "power2.out" }, "<")
               .fromTo('[data-slide="w"] [data-w-brand]', { autoAlpha: 0, y: 18, scale: 0.96 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: "power3.out" }, "<0.1")
               .fromTo('[data-slide="w"] [data-w-block]', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, stagger: 0.08, duration: 0.5, ease: "power2.out" }, "<0.25");
            gsap.utils.toArray('[data-slide="w"] [data-w-num][data-value]').forEach((el) => {
               const counter = { value: 0 };
               const target = Number(el.dataset.value);
               tl.to(counter, { value: target, duration: 1.1, ease: "power2.out", onUpdate: () => (el.textContent = Math.round(counter.value).toLocaleString("ru-RU")) }, "<");
            });
            tl.to('[data-slide="w"]', { autoAlpha: 0, duration: 0.4 }, "+=1.6");
         }

         // 2 — что и откуда
         tl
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
            // Esc на полном экране — только выйти из него, заставку не пропускать (иначе видео само включается)
            if (e.key === "Escape" && document.fullscreenElement) return;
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

         {/* 1 — логотип ЖМИЛЕВСКИЙ.РФ: щит слева, название справа (узко — друг под другом) */}
         <Box data-slide="1" sx={{ ...slide, perspective: "1100px" }}>
            <Box data-glow aria-hidden sx={{ position: "absolute", inset: 0, background: "radial-gradient(42% 46% at 50% 50%, color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent), transparent 70%)" }} />
            <Stack
               data-lockup
               sx={{
                  position: "relative",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: "3cqw",
                  transformStyle: "preserve-3d",
                  "@container (max-width: 700px)": { flexDirection: "column", gap: "3cqh" },
               }}
            >
               <Box data-shield sx={{ flex: "none", width: "clamp(84px, 13cqw, 210px)", aspectRatio: "100 / 120", transformStyle: "preserve-3d" }}>
                  <Shield />
               </Box>
               <Box sx={{ position: "relative", textAlign: "left", "@container (max-width: 700px)": { textAlign: "center" } }}>
                  <Box sx={{ position: "relative", overflow: "hidden", py: "0.08em" }}>
                     <Typography
                        component="div"
                        aria-label={BRAND}
                        sx={{ fontFamily: font.display, fontSize: "clamp(34px, 7.6cqw, 112px)", lineHeight: 0.92, letterSpacing: "0.05em", whiteSpace: "nowrap", transformStyle: "preserve-3d", perspective: "900px" }}
                     >
                        {Array.from(BRAND).map((ch, i) => (
                           <Box
                              key={i}
                              component="span"
                              data-letter
                              aria-hidden
                              sx={{
                                 display: "inline-block",
                                 // Серебро, как у «Фонда кино» на чёрном: светлый верх, тёмная полоса, светлый низ
                                 background: "linear-gradient(180deg, #ffffff 0%, #d9dce2 40%, #7c818b 52%, #c9ccd3 64%, #f4f5f7 100%)",
                                 WebkitBackgroundClip: "text",
                                 backgroundClip: "text",
                                 color: "transparent",
                                 textShadow: "none",
                                 filter: "drop-shadow(0 6px 18px rgba(0,0,0,.6))",
                              }}
                           >
                              {ch}
                           </Box>
                        ))}
                     </Typography>
                     {/* Блик по буквам */}
                     <Box data-shine aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "30%", background: "linear-gradient(100deg, transparent, rgba(255,255,255,.75), transparent)", mixBlendMode: "overlay", transform: "translateX(-130%) skewX(-18deg)", pointerEvents: "none" }} />
                  </Box>
                  <Typography data-sub sx={{ mt: "1.6cqh", fontSize: "clamp(12px, 1.5cqw, 19px)", letterSpacing: "0.55em", textTransform: "uppercase", color: alpha("#fff", 0.72), pl: "0.3em" }}>
                     представляет
                  </Typography>
               </Box>
            </Stack>
         </Box>

         {/* 1½ — «Вы смотрите это на ЖМИЛЕВСКИЙ.РФ» */}
         {watching.on && (
            <Box data-slide="w" sx={{ position: "absolute", inset: 0 }}>
               <WatchingSlide config={watching} brand={BRAND} numbers={numbers} tg={tg} />
            </Box>
         )}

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
               aria-label={soundOn ? "Выключить звук заставки" : "Включить звук заставки"}
               title={soundOn ? "Звук заставки: вкл." : "Звук заставки: выкл."}
               onClick={(e) => {
                  e.stopPropagation();
                  setPref("introSound", !soundOn);
               }}
               sx={{ width: 40, height: 40, borderRadius: "var(--r-sm)", color: alpha("#fff", soundOn ? 0.85 : 0.5), "&:hover": { color: "#fff", bgcolor: alpha("#fff", 0.1) } }}
            >
               {soundOn ? <RiVolumeUpLine size={20} /> : <RiVolumeMuteLine size={20} />}
            </ButtonBase>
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
