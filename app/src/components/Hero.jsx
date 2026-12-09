/*
 * Главный слайдер каталога как на Кинопоиске: кадр на весь экран, шапка лежит прямо поверх него
 * (слайдер заезжает под шапку — margin-top: -header). Слева логотип фильма (или название),
 * оценка, год, жанры, «▶ 3 видео · 2 источника», описание и кнопки «Смотреть», «О фильме», закладка.
 *
 * Слайды сменяются плавным затуханием, кадр медленно приближается (Ken Burns). Таймер — полоска
 * в точке-индикаторе: дошла до конца — следующий слайд. Навёл мышь или коснулся — пауза.
 * На телефоне — свайп влево/вправо.
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { DisplayTitle, MediaCounts, Grain, color, font, typeLabel } from "../kit";
import { useJson, heroImage } from "../lib/data.js";
import { useHeroMode } from "../lib/ui.js";
import { navigate, watchHref, titleHref } from "../lib/router.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { ratingColor, count, formatDate } from "../lib/format.js";
import SaveToList from "./SaveToList.jsx";
import { RiPlayFill, RiInformationLine, RiArrowLeftSLine, RiArrowRightSLine } from "../lib/icons.js";

const SLIDE_SECONDS = 9;

// Первый кусок тайтла (самый ранний просмотр) и последний (когда смотрели в последний раз)
const byDate = (title) => title.watch.slice().sort((a, b) => String(a.stream.date || "").localeCompare(String(b.stream.date || "")));
export const firstPiece = (title) => byDate(title)[0] || null;
const lastPiece = (title) => byDate(title).pop() || null;

// onAbout / onWatch — карточка раскрывается прямо на месте слайдера (Catalog.jsx, HeroSwap)
export default function Hero({ titles, cat, streamer, scope, onAbout, onWatch }) {
   useHeroMode(true);
   const root = useRef(null);
   const [index, setIndex] = useState(0);
   const [paused, setPaused] = useState(false);
   const swipe = useRef(null);
   const title = titles[index] || titles[0];
   const { data: kp } = useJson(title && title.kp ? `kp/${title.kp}.json` : null);
   const auto = !reducedMotion() && titles.length > 1;

   const go = (next) => setIndex((next + titles.length) % titles.length);

   // Текст слайда выезжает заново
   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-copy]", { autoAlpha: 0, y: 22, stagger: 0.07, duration: 0.7, delay: 0.1, clearProps: "opacity,visibility,transform" });
      },
      { scope: root, dependencies: [index] }
   );

   // ← → на клавиатуре, когда слайдер в фокусе
   const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === "ArrowRight") go(index + 1);
   };

   // Вкладка спрятана — пауза
   useEffect(() => {
      const onVisibility = () => setPaused(document.visibilityState !== "visible");
      document.addEventListener("visibilitychange", onVisibility);
      return () => document.removeEventListener("visibilitychange", onVisibility);
   }, []);

   if (!title) return null;

   const info = cat ? cat.titleInfo(title) : null;
   const piece = firstPiece(title);
   const logo = (kp && kp.logo) || title.logo;
   const description = (kp && (kp.shortDescription || kp.description)) || title.slogan || "";
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const rating = (kp && kp.rating) || title.rating;
   const age = (kp && kp.ageRating) ?? title.age;

   const watch = () => {
      if (onWatch) onWatch(title.key);
      else if (piece) navigate(watchHref(scope, piece.stream.id, { time: piece.start || null }));
   };

   return (
      <Box
         ref={root}
         component="section"
         aria-roledescription="карусель"
         aria-label="Главное"
         tabIndex={0}
         onKeyDown={onKeyDown}
         onMouseEnter={() => setPaused(true)}
         onMouseLeave={() => setPaused(false)}
         onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
         onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s) return;
            const dx = e.clientX - s.x;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - s.y)) go(index + (dx < 0 ? 1 : -1));
         }}
         sx={{
            position: "relative",
            mt: "calc(-1 * var(--header-h))",
            height: { xs: "min(82svh, 700px)", md: "min(90vh, 880px)" },
            minHeight: { xs: 520, md: 560 },
            overflow: "hidden",
            bgcolor: "#000",
            outline: "none",
            touchAction: "pan-y",
            userSelect: "none",
         }}
      >
         {/* Кадры: все друг на друге, видимый — активный */}
         {titles.map((t, i) => {
            const image = heroImage(t);
            const on = i === index;
            return (
               <Box key={t.key} aria-hidden={!on} sx={{ position: "absolute", inset: 0, opacity: on ? 1 : 0, transition: "opacity 1s ease", zIndex: on ? 1 : 0 }}>
                  {image ? (
                     <Box
                        component="img"
                        src={image}
                        alt=""
                        loading={i < 2 ? "eager" : "lazy"}
                        referrerPolicy="no-referrer"
                        sx={{
                           position: "absolute",
                           inset: 0,
                           width: 1,
                           height: 1,
                           objectFit: "cover",
                           objectPosition: { xs: "62% 30%", md: "center 30%" },
                           transform: on ? "scale(1)" : "scale(1.08)",
                           transition: on ? `transform ${SLIDE_SECONDS + 2}s cubic-bezier(.2,.6,.3,1)` : "transform 1s",
                        }}
                     />
                  ) : (
                     <Box sx={{ position: "absolute", inset: 0, background: (th) => `radial-gradient(80% 80% at 70% 30%, ${alpha(th.palette.primary.main, 0.5)}, #000 70%)` }} />
                  )}
               </Box>
            );
         })}

         {/* Затемнение: слева под текст, снизу под ряды, сверху под шапку */}
         <Box
            aria-hidden
            sx={{
               position: "absolute",
               inset: 0,
               zIndex: 2,
               pointerEvents: "none",
               background: {
                  xs: "linear-gradient(0deg, #000 0%, rgba(0,0,0,.86) 26%, rgba(0,0,0,.25) 58%, rgba(0,0,0,.45) 100%)",
                  md: "linear-gradient(90deg, rgba(0,0,0,.9) 0%, rgba(0,0,0,.62) 32%, rgba(0,0,0,0) 62%), linear-gradient(0deg, #000 0%, rgba(0,0,0,0) 32%), linear-gradient(180deg, rgba(0,0,0,.5) 0%, rgba(0,0,0,0) 22%)",
               },
            }}
         />

         {/* Плёночное зерно — как на экране кинотеатра */}
         <Grain />

         {/* Текст и кнопки */}
         <Stack
            key={title.key}
            sx={{
               position: "absolute",
               zIndex: 3,
               left: "var(--page-pad)",
               right: "var(--page-pad)",
               bottom: { xs: 56, md: 112 },
               maxWidth: 640,
               gap: { xs: 1.25, md: 1.75 },
               alignItems: { xs: "center", md: "flex-start" },
               textAlign: { xs: "center", md: "left" },
               mx: { xs: "auto", md: 0 },
            }}
         >
            {piece && piece.stream.date && (
               <Stack data-copy direction="row" sx={{ alignItems: "center", gap: 1, fontSize: 13, fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: alpha("#fff", 0.85) }}>
                  <Box component="span" sx={{ width: 8, height: 8, bgcolor: "primary.main", transform: "rotate(45deg)", flex: "none" }} />
                  На стриме {formatDate(lastPiece(title).stream.date, { year: false })}
               </Stack>
            )}
            <Box data-copy sx={{ minHeight: { md: 120 }, display: "flex", alignItems: "flex-end" }}>
               {logo ? (
                  <Box
                     component="img"
                     src={logo}
                     alt={title.title}
                     referrerPolicy="no-referrer"
                     onError={(e) => {
                        e.currentTarget.style.display = "none";
                        if (e.currentTarget.nextSibling) e.currentTarget.nextSibling.style.display = "block";
                     }}
                     sx={{ maxWidth: { xs: "78vw", md: 460 }, maxHeight: { xs: 92, md: 150 }, objectFit: "contain", objectPosition: { xs: "center bottom", md: "left bottom" }, filter: "drop-shadow(0 4px 24px rgba(0,0,0,.5))" }}
                  />
               ) : null}
               <DisplayTitle component="h2" size={{ xs: title.title.length > 18 ? 40 : 52, md: title.title.length > 22 ? 64 : 88 }} sx={{ display: logo ? "none" : "block", textShadow: "0 4px 30px rgba(0,0,0,.6)", overflowWrap: "anywhere" }}>
                  {title.title}
               </DisplayTitle>
            </Box>

            <Stack data-copy direction="row" sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, columnGap: 1.25, rowGap: 0.5, fontSize: { xs: 14, md: 16 }, color: alpha("#fff", 0.78) }}>
               {rating ? (
                  <Box component="span" sx={{ fontWeight: 800, color: ratingColor(rating), fontSize: "1.1em" }}>
                     {Number(rating).toFixed(1)}
                  </Box>
               ) : null}
               {title.zhmilRating != null && (
                  <Box component="span" sx={{ fontWeight: 800, color: "primary.main" }}>
                     {streamer.ratingLetter || "Ж"} {title.zhmilRating}
                  </Box>
               )}
               <span>{[title.year, typeLabel[title.type], genres.join(", ")].filter(Boolean).join(", ")}</span>
               {age != null && age !== "" && (
                  <Box component="span" sx={{ px: 0.75, border: `1px solid ${alpha("#fff", 0.5)}`, borderRadius: "4px", fontSize: "0.8em", fontWeight: 700 }}>
                     {age}+
                  </Box>
               )}
            </Stack>

            {info && <MediaCounts data-copy videos={info.videos} sources={info.sources.length} sx={{ justifyContent: { xs: "center", md: "flex-start" } }} />}

            {description && (
               <Typography data-copy sx={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: { xs: 2, md: 3 }, overflow: "hidden", fontSize: { xs: 15, md: 18 }, lineHeight: 1.45, color: alpha("#fff", 0.9), maxWidth: 560, textShadow: "0 1px 12px rgba(0,0,0,.5)" }}>
                  {description}
               </Typography>
            )}

            <Stack data-copy direction="row" sx={{ gap: 1, mt: { xs: 0.5, md: 1 }, alignItems: "center" }}>
               <ButtonBase
                  onClick={watch}
                  disabled={!piece}
                  sx={{
                     height: { xs: 48, md: 56 },
                     px: { xs: 3, md: 4 },
                     gap: 1,
                     borderRadius: "6px",
                     font: "inherit",
                     fontSize: { xs: 16, md: 18 },
                     fontWeight: 700,
                     color: "#fff",
                     background: (t) => `linear-gradient(135deg, ${t.palette.primary.light || t.palette.primary.main} 0%, ${t.palette.primary.main} 45%, ${t.palette.primary.dark} 100%)`,
                     boxShadow: (t) => `0 8px 28px ${alpha(t.palette.primary.main, 0.45)}`,
                     transition: "transform .2s, box-shadow .2s",
                     "&:hover": { transform: "scale(1.03)", boxShadow: (t) => `0 10px 34px ${alpha(t.palette.primary.main, 0.6)}` },
                     "&.Mui-disabled": { opacity: 0.5 },
                  }}
               >
                  <RiPlayFill size={24} /> Смотреть
               </ButtonBase>
               <ButtonBase
                  component="a"
                  href={titleHref(scope, title)}
                  onClick={(e) => {
                     if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                     e.preventDefault();
                     onAbout(title.key);
                  }}
                  sx={glassPill}
               >
                  <RiInformationLine size={22} />
                  <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                     {title.type === "game" ? "Об игре" : title.type === "film" ? "О фильме" : "Подробнее"}
                  </Box>
               </ButtonBase>
               {/* Один плейлист-кнопка: «Буду смотреть», статусы и свои плейлисты */}
               <SaveToList item={"t:" + title.key} statusKey={"title:" + title.key} sx={{ ...glassPill, width: { xs: 48, md: 56 }, px: 0 }} />
            </Stack>
         </Stack>

         {/* Стрелки (компьютер) */}
         {titles.length > 1 &&
            [-1, 1].map((d) => (
               <ButtonBase
                  key={d}
                  aria-label={d < 0 ? "Предыдущий" : "Следующий"}
                  onClick={() => go(index + d)}
                  sx={{
                     display: { xs: "none", md: "grid" },
                     placeItems: "center",
                     position: "absolute",
                     zIndex: 4,
                     top: "50%",
                     [d < 0 ? "left" : "right"]: 16,
                     width: 48,
                     height: 48,
                     mt: "-24px",
                     borderRadius: "6px",
                     color: "#fff",
                     bgcolor: alpha("#000", 0.35),
                     backdropFilter: "blur(8px)",
                     opacity: 0,
                     transition: "opacity .25s, background-color .2s",
                     "section:hover > &": { opacity: 1 },
                     "&:hover": { bgcolor: alpha("#000", 0.6) },
                  }}
               >
                  {d < 0 ? <RiArrowLeftSLine size={28} /> : <RiArrowRightSLine size={28} />}
               </ButtonBase>
            ))}

         {/* Точки-индикатор: в активной бежит полоска таймера */}
         {titles.length > 1 && (
            <Stack direction="row" sx={{ position: "absolute", zIndex: 4, bottom: { xs: 22, md: 48 }, left: { xs: 0, md: "auto" }, right: { xs: 0, md: "var(--page-pad)" }, justifyContent: "center", gap: 0.75 }}>
               {titles.map((t, i) => (
                  <ButtonBase
                     key={t.key}
                     aria-label={`Слайд ${i + 1}: ${t.title}`}
                     aria-current={i === index ? "true" : undefined}
                     onClick={() => go(i)}
                     sx={{ width: i === index ? 44 : 16, height: 3, my: 1, borderRadius: "1px", overflow: "hidden", bgcolor: alpha("#fff", 0.3), transition: "width .4s cubic-bezier(.2,.8,.2,1)" }}
                  >
                     {i === index && (
                        <Box
                           key={index}
                           onAnimationEnd={() => auto && go(index + 1)}
                           sx={{
                              width: 1,
                              height: 1,
                              bgcolor: "#fff",
                              transformOrigin: "left",
                              animation: auto ? `hero-timer ${SLIDE_SECONDS}s linear both` : "none",
                              animationPlayState: paused ? "paused" : "running",
                              "@keyframes hero-timer": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
                           }}
                        />
                     )}
                  </ButtonBase>
               ))}
            </Stack>
         )}
      </Box>
   );
}

const glassPill = {
   height: { xs: 48, md: 56 },
   px: { xs: 1.75, md: 3 },
   gap: 1,
   borderRadius: "6px",
   font: "inherit",
   fontSize: { xs: 16, md: 17 },
   fontWeight: 600,
   color: "#fff",
   bgcolor: alpha("#fff", 0.16),
   backdropFilter: "blur(12px)",
   transition: "background-color .2s",
   "&:hover": { bgcolor: alpha("#fff", 0.26) },
};

// Счётчики под слайдером: сколько всего видео, кусков, тайтлов, источников, часов
export function CatalogStats({ stats, sx }) {
   if (!stats) return null;
   const items = [
      [stats.videos, "видео", "видео", "видео"],
      [stats.titles, "тайтл", "тайтла", "тайтлов"],
      [stats.pieces, "кусок", "куска", "кусков"],
      [stats.sources, "источник", "источника", "источников"],
      [stats.hours, "час", "часа", "часов"],
   ].filter(([n]) => n > 0);
   return (
      <Stack direction="row" sx={{ px: "var(--page-pad)", gap: 1, flexWrap: { xs: "nowrap", md: "wrap" }, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" }, alignItems: "center", ...sx }}>
         {items.map(([n, ...words]) => (
            <Box key={words[0]} sx={{ flex: "none", px: 1.5, height: 32, display: "inline-flex", alignItems: "center", gap: 0.75, borderRadius: "6px", bgcolor: alpha("#fff", 0.06), border: `1px solid ${color.border}`, fontSize: 14 }}>
               <Box component="b" sx={{ fontWeight: 800, fontFamily: font.body }}>
                  {n.toLocaleString("ru-RU")}
               </Box>
               <Box component="span" sx={{ color: color.muted }}>
                  {count(n, ...words).replace(/^[\d\s ]+/, "")}
               </Box>
            </Box>
         ))}
         {stats.platforms.length > 0 && (
            <Box sx={{ flex: "none", color: color.muted, fontSize: 13, ml: 0.5 }}>{stats.platforms.map((p) => p.name).join(" · ")}</Box>
         )}
      </Stack>
   );
}
