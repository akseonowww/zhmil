/*
 * Главный слайдер каталога. На компьютере он собран ровно как карточка фильма (MediaCard.jsx): та же высота,
 * кадр справа на 70% с тем же затемнением, колонка текста слева на том же месте. Поэтому «О фильме» и «Смотреть»
 * не перемещают ничего — на месте слайда проявляется карточка (Catalog.jsx → HeroSwap), а кадр остаётся где был.
 *
 *   СЕРИАЛ · СМОТРЕЛИ 17 НОЯБРЯ                     ┌──────────── кадр ────────────┐
 *   Логотип / название                              │                              │
 *   [КП 8,1] [Ж 9] 2019 · драма · 18+                │                              │
 *   описание в две строки                           │                      ● ━━ ●  │
 *   [▶ Смотреть] [ⓘ О фильме] [≡+]                  └──────────────────────────────┘
 *
 * Слайды сменяются затуханием, кадр медленно приближается. Таймер — полоска в точке: дошла — следующий слайд
 * (выключается в настройках: «Листать слайдер сам»). Навёл мышь — пауза. ← → и свайп — листать.
 * Телефон: кадр на всю ширину, текст снизу по центру.
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { alpha } from "@mui/material/styles";
import { ScoreBadge, color, font } from "../kit";
import { useJson, heroImage } from "../lib/data.js";
import { useHeroMode } from "../lib/ui.js";
import { useStore, KEYS } from "../lib/store.js";
import { navigate, watchHref, titleHref } from "../lib/router.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { count, formatDate, TYPE_LABELS } from "../lib/format.js";
import { CARD_H, aboutColumn, Kicker } from "./MediaCard.jsx";
import { squareButton } from "./InlineShell.jsx";
import SaveToList from "./SaveToList.jsx";
import { RiPlayFill, RiInformationLine, RiArrowLeftSLine, RiArrowRightSLine } from "../lib/icons.js";

const SLIDE_SECONDS = 9;
let lastSlide = 0; // вернулись из карточки — тот же слайд, а не первый

// Первый кусок тайтла (самый ранний просмотр) и последний (когда смотрели в последний раз)
const byDate = (title) => title.watch.slice().sort((a, b) => String(a.stream.date || "").localeCompare(String(b.stream.date || "")));
export const firstPiece = (title) => byDate(title)[0] || null;
const lastPiece = (title) => byDate(title).pop() || null;

// onAbout / onWatch — карточка раскрывается прямо на месте слайдера (Catalog.jsx, HeroSwap)
export default function Hero({ titles, streamer, scope, onAbout, onWatch, mobile }) {
   useHeroMode(true);
   const root = useRef(null);
   const [index, setIndex] = useState(() => (lastSlide < titles.length ? lastSlide : 0));
   const [paused, setPaused] = useState(false);
   const swipe = useRef(null);
   const prefs = useStore(KEYS.prefs);
   const title = titles[index] || titles[0];
   const auto = !reducedMotion() && titles.length > 1 && prefs.slides !== false;

   const go = (next) => {
      const i = (next + titles.length) % titles.length;
      lastSlide = i;
      setIndex(i);
   };

   // Текст слайда выезжает заново
   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-anim]", { autoAlpha: 0, y: 18, stagger: 0.05, duration: 0.55, ease: "power2.out", clearProps: "opacity,visibility,transform" });
      },
      { scope: root, dependencies: [index] }
   );

   // Вкладка спрятана — пауза
   useEffect(() => {
      const onVisibility = () => setPaused(document.visibilityState !== "visible");
      document.addEventListener("visibilitychange", onVisibility);
      return () => document.removeEventListener("visibilitychange", onVisibility);
   }, []);

   if (!title) return null;

   const onKeyDown = (e) => {
      if (e.key === "ArrowLeft") go(index - 1);
      if (e.key === "ArrowRight") go(index + 1);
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
            // Компьютер — ровно высота карточки (+ шапка над ней), телефон — почти весь экран
            height: mobile ? "min(78svh, 640px)" : `calc(${CARD_H} + var(--header-h))`,
            minHeight: mobile ? 480 : 0,
            overflow: "hidden",
            bgcolor: color.bg,
            outline: "none",
            touchAction: "pan-y",
            userSelect: "none",
         }}
      >
         {/* Кадры: друг на друге, видимый — активный. Компьютер — справа на 70%, как в карточке */}
         <Box sx={mobile ? { position: "absolute", inset: 0, overflow: "hidden" } : { position: "absolute", top: 0, right: 0, bottom: 0, width: "70%", overflow: "hidden" }}>
            {titles.map((t, i) => (
               <Frame key={t.key} title={t} on={i === index} eager={i < 2} mobile={mobile} />
            ))}
            {mobile ? (
               <Box aria-hidden sx={{ position: "absolute", inset: 0, zIndex: 2, background: "linear-gradient(0deg, var(--md-sys-color-background) 0%, color-mix(in srgb, var(--md-sys-color-background) 80%, transparent) 30%, transparent 62%), linear-gradient(180deg, rgba(0,0,0,.5) 0%, transparent 25%)" }} />
            ) : (
               <>
                  <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "42%", zIndex: 2, background: "linear-gradient(90deg, var(--md-sys-color-background) 0%, color-mix(in srgb, var(--md-sys-color-background) 86%, transparent) 22%, transparent 100%)" }} />
                  <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120, zIndex: 2, background: "linear-gradient(0deg, rgba(0,0,0,.7), rgba(0,0,0,0))" }} />
                  <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: 110, zIndex: 2, background: "linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,0))" }} />
               </>
            )}
         </Box>

         {/* Текст — там же, где в карточке */}
         <Box
            sx={
               mobile
                  ? { position: "absolute", zIndex: 3, left: "var(--page-pad)", right: "var(--page-pad)", bottom: 44, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }
                  : aboutColumn("var(--header-h)")
            }
         >
            <Slide key={title.key} title={title} streamer={streamer} scope={scope} mobile={mobile} onAbout={onAbout} onWatch={onWatch} />
         </Box>

         {/* Точки: в активной бежит полоска таймера. Компьютер — справа внизу (в карточке там звук и весь экран) */}
         {titles.length > 1 && (
            <Stack direction="row" sx={{ position: "absolute", zIndex: 4, bottom: mobile ? 16 : 40, right: mobile ? 0 : "var(--page-pad)", left: mobile ? 0 : "auto", justifyContent: "center", gap: 0.75 }}>
               {titles.map((t, i) => (
                  <ButtonBase
                     key={t.key}
                     aria-label={`Слайд ${i + 1}: ${t.title}`}
                     aria-current={i === index ? "true" : undefined}
                     onClick={() => go(i)}
                     sx={{ width: i === index ? 40 : 8, height: 8, borderRadius: 4, overflow: "hidden", bgcolor: alpha("#fff", 0.32), transition: "width 500ms var(--md-sys-motion-spring-default)", "&:hover": { bgcolor: alpha("#fff", 0.55) } }}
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
                              transform: auto ? undefined : "none",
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

// Кадр слайда: проявляется и медленно приближается
function Frame({ title, on, eager, mobile }) {
   const image = heroImage(title);
   return (
      <Box aria-hidden={!on} sx={{ position: "absolute", inset: 0, opacity: on ? 1 : 0, transition: "opacity 1s ease", zIndex: on ? 1 : 0 }}>
         {image ? (
            <Box
               component="img"
               src={image}
               alt=""
               loading={eager ? "eager" : "lazy"}
               referrerPolicy="no-referrer"
               sx={{
                  position: "absolute",
                  inset: 0,
                  width: 1,
                  height: 1,
                  objectFit: "cover",
                  objectPosition: mobile ? "62% 30%" : "center 30%",
                  transform: on ? "scale(1.06)" : "scale(1)",
                  transition: on ? `transform ${SLIDE_SECONDS + 2}s cubic-bezier(.2,.6,.3,1)` : "transform 1s",
               }}
            />
         ) : (
            <Box sx={{ position: "absolute", inset: 0, background: "radial-gradient(80% 80% at 70% 30%, var(--md-sys-color-primary-container), var(--md-sys-color-background) 70%)" }} />
         )}
      </Box>
   );
}

// Текст слайда — как «Обзор» в карточке, только короче: строка-подпись, логотип, оценки, описание, кнопки
function Slide({ title, streamer, scope, mobile, onAbout, onWatch }) {
   const { data: kp } = useJson(title.kp ? `kp/${title.kp}.json` : null);
   const [logoFailed, setLogoFailed] = useState(false);
   const piece = firstPiece(title);
   const last = lastPiece(title);
   const logo = !logoFailed && ((kp && kp.logo) || title.logo);
   const description = (kp && (kp.shortDescription || kp.slogan)) || title.slogan || "";
   const genres = ((kp && kp.genres) || title.genres || []).slice(0, 2);
   const age = (kp && kp.ageRating) ?? title.age;
   const dates = new Set(title.watch.map((w) => w.stream.date).filter(Boolean));
   const kicker = [TYPE_LABELS[title.type], last && last.stream.date ? `Смотрели ${formatDate(last.stream.date)}` + (dates.size > 1 ? ` · ещё ${count(dates.size - 1, "раз", "раза", "раз")}` : "") : null].filter(Boolean).join(" · ");
   const meta = [title.year, genres.join(", ") || null, age != null && age !== "" ? `${age}+` : null].filter(Boolean);
   const big = title.title.length > 22;

   const aboutLabel = title.type === "game" ? "Об игре" : title.type === "film" ? "О фильме" : "Подробнее";
   const about = (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      onAbout(title.key);
   };
   const watch = () => {
      if (onWatch) onWatch(title.key);
      else if (piece) navigate(watchHref(scope, piece.stream.id, { time: piece.start || null }));
   };

   return (
      <Stack sx={{ gap: mobile ? 1.25 : 1.75, alignItems: mobile ? "center" : "flex-start", minWidth: 0, maxWidth: 1 }}>
         {kicker && <Kicker>{kicker}</Kicker>}
         <Box data-anim sx={{ minWidth: 0, maxWidth: 1 }}>
            {logo ? (
               <Box
                  component="img"
                  src={logo}
                  alt={title.title}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  sx={{ display: "block", maxWidth: mobile ? "78vw" : "88%", maxHeight: mobile ? 84 : 104, objectFit: "contain", objectPosition: mobile ? "center bottom" : "left bottom", filter: "drop-shadow(0 4px 24px rgba(0,0,0,.5))" }}
               />
            ) : (
               <Typography component="h2" className="clamp-2" sx={{ fontFamily: font.body, fontSize: mobile ? 34 : big ? 40 : 54, fontWeight: 700, lineHeight: 1.02, letterSpacing: "-0.02em", wordBreak: "break-word", textShadow: "0 4px 30px rgba(0,0,0,.5)" }}>
                  {title.title}
               </Typography>
            )}
         </Box>

         <Stack data-anim direction="row" sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: mobile ? "center" : "flex-start", gap: 1, color: alpha("#fff", 0.78), fontSize: mobile ? 14 : 16 }}>
            <ScoreBadge kind={kp && kp.rating ? "kp" : title.ratingFrom || "kp"} value={(kp && kp.rating) || title.rating} size="sm" />
            {title.zhmilRating != null && <ScoreBadge kind="streamer" value={title.zhmilRating} letter={streamer.ratingLetter} size="sm" />}
            {meta.length > 0 && <span>{meta.join(" · ")}</span>}
         </Stack>

         {description && !mobile && (
            <Typography data-anim className="clamp-2" sx={{ fontSize: 17, fontWeight: 500, lineHeight: 1.35, color: alpha("#fff", 0.88), maxWidth: 560, textShadow: "0 1px 12px rgba(0,0,0,.5)" }}>
               {description}
            </Typography>
         )}

         <Stack data-anim direction="row" sx={{ gap: 1, pt: mobile ? 0.5 : 1, alignItems: "center" }}>
            <Button variant="contained" size="large" onClick={watch} disabled={!piece} startIcon={<RiPlayFill />} sx={{ height: 52, minWidth: mobile ? 150 : 168, fontSize: 17, fontWeight: 700 }}>
               Смотреть
            </Button>
            {mobile ? (
               <IconButton component="a" href={titleHref(scope, title)} onClick={about} aria-label={aboutLabel} sx={squareButton}>
                  <RiInformationLine size={22} />
               </IconButton>
            ) : (
               <Button
                  component="a"
                  href={titleHref(scope, title)}
                  onClick={about}
                  startIcon={<RiInformationLine size={20} />}
                  sx={{ height: 52, px: 2.5, fontSize: 15, whiteSpace: "nowrap", color: "#fff", bgcolor: alpha("#fff", 0.12), backdropFilter: "blur(8px)", "&:hover": { bgcolor: alpha("#fff", 0.2) } }}
               >
                  {aboutLabel}
               </Button>
            )}
            {/* Одна кнопка: «Буду смотреть», статусы и свои плейлисты */}
            <SaveToList item={"t:" + title.key} statusKey={"title:" + title.key} sx={squareButton} />
         </Stack>
      </Stack>
   );
}

// Под слайдером — одна тихая строка: сколько всего видео, тайтлов, часов и откуда
export function CatalogStats({ stats, sx }) {
   if (!stats) return null;
   const items = [
      [stats.videos, "видео", "видео", "видео"],
      [stats.titles, "тайтл", "тайтла", "тайтлов"],
      [stats.sources, "источник", "источника", "источников"],
      [stats.hours, "час", "часа", "часов"],
   ]
      .filter(([n]) => n > 0)
      .map(([n, ...words]) => count(n, ...words));
   const platforms = stats.platforms.map((p) => p.name).join(", ");
   return (
      <Typography sx={{ px: "var(--page-pad)", color: color.muted, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", ...sx }}>
         {items.join(" · ")}
         {platforms && ` · ${platforms}`}
      </Typography>
   );
}

/*
 * Смена одного блока другим без рывка: новое лежит под старым, старое полсекунды тает сверху.
 * Высота берётся у нового. toTop — после смены подняться к началу страницы (открыли карточку по ссылке).
 */
export function Crossfade({ swapKey, children, toTop = false, sx }) {
   const [swap, setSwap] = useState({ key: swapKey, node: children, gone: null });
   if (swap.key !== swapKey) setSwap({ key: swapKey, node: children, gone: reducedMotion() ? null : { key: swap.key, node: swap.node } });

   useEffect(() => {
      if (!swap.gone) return;
      if (toTop && window.scrollY > 4) window.scrollTo({ top: 0, behavior: "smooth" });
      const timer = setTimeout(() => setSwap((current) => ({ ...current, gone: null })), 620);
      return () => clearTimeout(timer);
   }, [swap.gone, toTop]);

   const layers = swap.gone ? [{ ...swap.gone, old: true }, { key: swapKey, node: children }] : [{ key: swapKey, node: children }];
   return (
      <Box sx={{ position: "relative", overflow: "hidden", "& > * > *": { mt: "0 !important" }, ...sx }}>
         {layers.map((layer) => (
            <Box
               key={layer.key}
               aria-hidden={layer.old || undefined}
               inert={layer.old || undefined}
               sx={layer.old ? { position: "absolute", inset: 0, zIndex: 6, pointerEvents: "none", animation: "swap-out .6s var(--md-sys-motion-effects) forwards", "@keyframes swap-out": { to: { opacity: 0 } } } : { position: "relative" }}
            >
               {layer.node}
            </Box>
         ))}
      </Box>
   );
}

/*
 * Главный слайдер на компьютере — сразу из карточек: каждый слайд это открытая карточка фильма (TitlePanel),
 * с вкладками, превью-видео и кнопками. Переключатель слайдов — в правом верхнем углу карточки:
 * ‹ ● ━━ ● ● › (в активной точке бежит полоска). Сам листается каждые 14 секунд, пока не трогали:
 * навёл мышь — пауза, нажал что-то в карточке (звук, «Смотреть», вкладку) — больше не листается.
 */
const CARD_SLIDE_SECONDS = 14;

export function HeroCards({ titles, renderCard }) {
   const [index, setIndex] = useState(() => (lastSlide < titles.length ? lastSlide : 0));
   const [hover, setHover] = useState(false);
   const [stopped, setStopped] = useState(false);
   const prefs = useStore(KEYS.prefs);
   const auto = !reducedMotion() && titles.length > 1 && prefs.slides !== false && !stopped;
   const title = titles[index] || titles[0];
   if (!title) return null;

   const go = (next) => {
      const i = (next + titles.length) % titles.length;
      lastSlide = i;
      setIndex(i);
   };
   const nav = titles.length > 1 && <SlideNav index={index} count={titles.length} titles={titles} go={go} auto={auto} paused={hover} />;

   return (
      <Box
         onMouseEnter={() => setHover(true)}
         onMouseLeave={() => setHover(false)}
         onPointerDownCapture={(e) => {
            if (!e.target.closest("[data-slide-nav]")) setStopped(true);
         }}
      >
         <Crossfade swapKey={title.key}>{renderCard(title, nav)}</Crossfade>
      </Box>
   );
}

function SlideNav({ index, count, titles, go, auto, paused }) {
   const arrow = (dir) => (
      <ButtonBase
         aria-label={dir < 0 ? "Предыдущий слайд" : "Следующий слайд"}
         onClick={() => go(index + dir)}
         sx={{ width: 32, height: 32, borderRadius: "var(--r-btn)", color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.14) } }}
      >
         {dir < 0 ? <RiArrowLeftSLine size={22} /> : <RiArrowRightSLine size={22} />}
      </ButtonBase>
   );
   return (
      <Stack data-slide-nav direction="row" sx={{ alignItems: "center", gap: 0.5, height: 40, px: 0.5, borderRadius: "var(--r-btn)", bgcolor: alpha("#000", 0.5), backdropFilter: "blur(10px)" }}>
         {arrow(-1)}
         <Stack direction="row" sx={{ gap: 0.625, alignItems: "center" }}>
            {Array.from({ length: count }, (_, i) => (
               <ButtonBase
                  key={titles[i].key}
                  aria-label={`Слайд ${i + 1}: ${titles[i].title}`}
                  aria-current={i === index ? "true" : undefined}
                  onClick={() => go(i)}
                  sx={{ width: i === index ? 28 : 6, height: 6, borderRadius: 3, overflow: "hidden", bgcolor: alpha("#fff", 0.35), transition: "width 400ms var(--md-sys-motion-spring-default)", "&:hover": { bgcolor: alpha("#fff", 0.6) } }}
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
                           animation: auto ? `slide-timer ${CARD_SLIDE_SECONDS}s linear both` : "none",
                           animationPlayState: paused ? "paused" : "running",
                           "@keyframes slide-timer": { from: { transform: "scaleX(0)" }, to: { transform: "scaleX(1)" } },
                        }}
                     />
                  )}
               </ButtonBase>
            ))}
         </Stack>
         {arrow(1)}
      </Stack>
   );
}
