/*
 * Оформление из Telegram (lib/decor.js): лого и узор вокруг него, как фон профиля в Telegram.
 *
 *   TgMedia      — одна штука из библиотеки: видео-стикер или гифка играют, пока видны; .tgs — картинкой-превью
 *   DecorPattern — узор: кольца маленьких копий фона (2–5 штук по очереди) вокруг лого, к краям мельче и прозрачнее.
 *                  ЧБ (по умолчанию): эмодзи и стикеры — белые силуэты, гифки и картинки — серые. tint: "color" — как есть.
 *                  Центр — x/y (доли) или anchor (ref на место лого в разметке: узор встаёт вокруг него).
 *   DecorCover   — квадратная обложка: лого по центру и узор (плитка плейлиста, шапка плейлиста)
 *   DecorHead    — шапка страницы жанра или раздела: узор, лого слева, надпись, название, подпись
 *   DecorTitle   — заголовок ряда каталога: лого перед названием и узор-ореол вокруг него
 *   AuctionBackdrop — фон аукциона: узор во весь экран
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { useTgEmoji } from "../lib/watching.js";
import { useDecor, decorLoaded } from "../lib/decor.js";
import { color, radius, cx } from "./tokens.js";
import { DisplayTitle } from "./base.jsx";

const isVideo = (type) => type === "webm" || type === "mp4";
const opaque = (item) => item.kind === "gif" || item.kind === "image";
// Неподвижная картинка штуки (для узора и выбора): превью, а если его нет — сам файл, когда он картинка
export const stillOf = (item) => (item ? item.thumb || (!isVideo(item.type) && item.type !== "tgs" ? item.src : "") : "");
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * "tg:<id>" → штука. ids — какие нужны: если все есть в decor.json (items), библиотеку public/tg/emoji.json не грузим
 * (каталог открывается без лишнего мегабайта). Без ids — вся библиотека (менеджер, выбор).
 */
export function useTgMap(ids) {
   const all = useDecor();
   const site = all.items;
   // Библиотека нужна, только если штуки нет в decor.json и это не оформление сайта (своя подборка, свой фон аукциона)
   const need = !ids || (decorLoaded(all) && ids.some((id) => id && !(site && site[id]) && !(all.listed && all.listed.has(id))));
   const tg = useTgEmoji(need);
   return useMemo(() => {
      const map = new Map(site ? Object.entries(site) : []);
      for (const item of tg || []) map.set("tg:" + item.id, item);
      return map;
   }, [tg, site]);
}

/*
 * Одна штука: size — px (или sx сам задаёт размер), still — только неподвижная картинка.
 * Видео играет только на экране (IntersectionObserver), иначе стоит.
 */
export function TgMedia({ item, size, still = false, fit = "contain", sx, className, ...props }) {
   const video = useRef(null);
   const play = Boolean(item && !still && item.src && isVideo(item.type) && !reducedMotion());
   useEffect(() => {
      const el = video.current;
      if (!play || !el || typeof IntersectionObserver === "undefined") return;
      const observer = new IntersectionObserver(([entry]) => {
         if (entry.isIntersecting) el.play().catch(() => {});
         else el.pause();
      });
      observer.observe(el);
      return () => observer.disconnect();
   }, [play, item && item.src]);
   const box = { width: size || 1, height: size || 1, flex: "none", display: "block", objectFit: item && opaque(item) && fit === "cover" ? "cover" : "contain", borderRadius: item && opaque(item) ? "2px" : 0, ...sx };
   const cls = cx("z-tg-media", item && `z-tg-media--${item.kind}`, className);
   if (!item) return <Box aria-hidden className={cx(cls, "z-tg-media--empty")} sx={{ ...box, border: `1px dashed ${alpha("#fff", 0.25)}`, borderRadius: "2px" }} {...props} />;
   if (play) return <Box component="video" ref={video} className={cls} src={item.src} poster={item.thumb || undefined} muted loop playsInline preload="metadata" aria-hidden sx={box} {...props} />;
   const src = !still && item.src && !isVideo(item.type) && item.type !== "tgs" ? item.src : stillOf(item);
   return src ? <Box component="img" className={cls} src={src} alt={item.emoji || ""} draggable={false} decoding="async" sx={box} {...props} /> : <Box aria-hidden className={cls} sx={{ ...box, bgcolor: alpha("#fff", 0.06) }} {...props} />;
}

const same = (a, b) => a && b && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1 && Math.abs(a.cx - b.cx) < 1 && Math.abs(a.cy - b.cy) < 1 && Math.abs(a.L - b.L) < 1;

/*
 * Узор. decor — { logo, bg, tint }; без фона — только лого (и лёгкое свечение).
 *   x, y     — центр в долях ширины и высоты; anchor — ref элемента-места лого (тогда центр и размер — его)
 *   logo     — размер лого в долях меньшей стороны (logoMin…logoMax px); item — размер первого кольца от лого
 *   shrink   — во сколько раз мельче каждое следующее кольцо; rings, max — сколько колец и штук не больше
 *   showLogo — рисовать лого самому (без anchor); layerSx — стили слоя узора (например, маска)
 *   halo     — узор плотный только вокруг лого, дальше тает до этой прозрачности (под текстом шапки)
 *   oval     — [rx, ry] px: узор виден только в овале вокруг лого и тает к его краю (заголовок ряда)
 */
export function DecorPattern({ decor, x = 0.5, y = 0.5, anchor, logo = 0.36, logoMin = 24, logoMax = 220, item = 0.36, shrink = 0.88, rings = 12, max = 260, showLogo = true, glow = true, halo, oval, sx, layerSx, className, children, ...props }) {
   const box = useRef(null);
   const [geo, setGeo] = useState(null);
   const map = useTgMap(decor ? [decor.logo, ...(decor.bg || [])] : []);
   const mono = !decor || decor.tint !== "color";

   useLayoutEffect(() => {
      const el = box.current;
      if (!el) return;
      const measure = () => {
         const w = el.clientWidth;
         const h = el.clientHeight;
         if (!w || !h) return;
         let next;
         const a = anchor && anchor.current;
         if (a) {
            const r = el.getBoundingClientRect();
            const ar = a.getBoundingClientRect();
            const k = r.width / w || 1;
            next = { w, h, cx: (ar.left + ar.width / 2 - r.left) / k, cy: (ar.top + ar.height / 2 - r.top) / k, L: ar.width / k || logoMin };
         } else {
            next = { w, h, cx: x * w, cy: y * h, L: Math.max(logoMin, Math.min(logoMax, Math.min(w, h) * logo)) };
         }
         setGeo((prev) => (same(prev, next) ? prev : next));
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      if (anchor && anchor.current) observer.observe(anchor.current);
      return () => observer.disconnect();
   }, [anchor, x, y, logo, logoMin, logoMax]);

   const bgKey = decor && decor.bg ? decor.bg.join(",") : "";
   const dots = useMemo(() => {
      if (!geo || !bgKey) return [];
      const pics = bgKey
         .split(",")
         .map((id) => map.get(id))
         .filter((it) => it && stillOf(it));
      if (!pics.length) return [];
      const { w, h, cx, cy, L } = geo;
      const far = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
      const out = [];
      let s = Math.max(12, L * item);
      let r = L * 0.5 + s * 0.95;
      for (let k = 0; k < rings && out.length < max; k++) {
         if (r - s > far) break;
         const n = Math.max(6, Math.floor((2 * Math.PI * r) / (s * 1.85)));
         const shift = ((k % 2) * Math.PI) / n - Math.PI / 2;
         const op = mono ? Math.max(0.07, 0.42 * Math.pow(0.8, k)) : Math.max(0.12, 0.78 * Math.pow(0.84, k));
         for (let j = 0; j < n && out.length < max; j++) {
            const angle = shift + (j * 2 * Math.PI) / n;
            const px = cx + r * Math.cos(angle);
            const py = cy + r * Math.sin(angle);
            if (px < -s / 2 || py < -s / 2 || px > w + s / 2 || py > h + s / 2) continue;
            out.push({ key: k + ":" + j, ring: k + 1, item: pics[(j + k) % pics.length], x: Math.round(px - s / 2), y: Math.round(py - s / 2), s: Math.round(s), op });
         }
         const next = Math.max(12, s * shrink);
         r += (s + next) * 0.75;
         s = next;
      }
      return out;
   }, [geo, bgKey, map, mono, item, shrink, rings, max]);

   const logoItem = decor && decor.logo ? map.get(decor.logo) : null;
   const filter = (it) => (!mono ? "none" : opaque(it) ? "grayscale(1)" : "brightness(0) invert(1)");
   const at = geo ? `${Math.round(geo.cx)}px ${Math.round(geo.cy)}px` : "";
   const mask = !geo
      ? null
      : oval
        ? `radial-gradient(ellipse ${Math.round(Math.min(oval[0], geo.w * 0.7))}px ${oval[1]}px at ${at}, #000 30%, transparent 100%)`
        : halo != null
          ? `radial-gradient(circle at ${at}, #000 ${Math.round(geo.L * 1.1)}px, rgba(0,0,0,${halo}) ${Math.round(geo.L * 2.5)}px)`
          : null;

   return (
      <Box ref={box} data-decor className={cx("z-decor", mono ? "z-decor--mono" : "z-decor--color", className)} sx={{ position: "relative", overflow: "hidden", ...sx }} {...props}>
         {/* Прозрачность всего узора — переменная --z-decor-pattern-opacity (src/custom.css) */}
         <Box aria-hidden className="z-decor__pattern" sx={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: "var(--z-decor-pattern-opacity, 1)", ...(mask ? { maskImage: mask, WebkitMaskImage: mask } : {}), ...layerSx }}>
            {glow && geo && (decor && (decor.logo || bgKey)) && (
               <Box className="z-decor__glow" sx={{ position: "absolute", inset: 0, background: `radial-gradient(circle ${Math.round(geo.L * 1.7)}px at ${Math.round(geo.cx)}px ${Math.round(geo.cy)}px, ${alpha("#fff", 0.09)}, transparent)` }} />
            )}
            {dots.map((d) => (
               <img
                  key={d.key}
                  className={cx("z-decor__dot", `z-decor__dot--ring${d.ring}`)}
                  src={stillOf(d.item)}
                  alt=""
                  draggable={false}
                  decoding="async"
                  loading="lazy"
                  style={{ position: "absolute", left: d.x, top: d.y, width: d.s, height: d.s, opacity: d.op, objectFit: opaque(d.item) ? "cover" : "contain", borderRadius: opaque(d.item) ? 2 : 0, filter: filter(d.item) }}
               />
            ))}
         </Box>
         {showLogo && !anchor && geo && logoItem && (
            <TgMedia item={logoItem} size={Math.round(geo.L)} fit="cover" className="z-decor__logo" sx={{ position: "absolute", left: Math.round(geo.cx - geo.L / 2), top: Math.round(geo.cy - geo.L / 2) }} />
         )}
         {typeof children === "function" ? children(geo) : children}
      </Box>
   );
}

// Квадрат: лого по центру и узор
export function DecorCover({ decor, logo = 0.46, sx, children }) {
   return (
      <DecorPattern decor={decor} logo={logo} rings={6} className="z-decor-cover" sx={{ bgcolor: color.surface, ...sx }}>
         {children}
      </DecorPattern>
   );
}

/*
 * Шапка страницы жанра или раздела: kicker («Жанр»), title, sub — подпись, actions — кнопки справа.
 */
export function DecorHead({ decor, kicker, title, sub, actions, sx }) {
   const slot = useRef(null);
   const map = useTgMap([decor.logo]);
   const logoItem = decor.logo ? map.get(decor.logo) : null;
   return (
      <Box data-reveal className="z-decor-head" sx={{ position: "relative", mx: "var(--page-pad)", mb: 3, borderRadius: `${radius.md}`, overflow: "hidden", border: `1px solid ${color.border}`, bgcolor: alpha("#fff", 0.02), ...sx }}>
         <DecorPattern decor={decor} anchor={slot} showLogo={false} item={0.34} shrink={0.9} halo={0.28} sx={{ position: "absolute", inset: 0 }} />
         <Stack direction="row" className="z-decor-head__inner" sx={{ position: "relative", alignItems: "center", gap: { xs: 2, md: 3 }, textShadow: "0 1px 16px #000", px: { xs: 2, md: 3.5 }, py: { xs: 2.5, md: 3.5 }, minHeight: { xs: 150, md: 210 }, flexWrap: { xs: "wrap", sm: "nowrap" } }}>
            {/* Размер лого — переменные --z-decor-head-logo и --z-decor-head-logo-phone (src/custom.css) */}
            <Box ref={slot} className="z-decor-head__logo" sx={{ width: { xs: "var(--z-decor-head-logo-phone, 72px)", md: "var(--z-decor-head-logo, 112px)" }, aspectRatio: "1 / 1", flex: "none", display: "grid", placeItems: "center" }}>
               {logoItem && <TgMedia item={logoItem} fit="cover" sx={{ width: 1, height: 1 }} />}
            </Box>
            <Box className="z-decor-head__text" sx={{ flex: 1, minWidth: 0 }}>
               {kicker && <Typography className="z-decor-head__kicker" sx={{ color: color.muted, fontSize: 13, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" }}>{kicker}</Typography>}
               <DisplayTitle component="h2" size={{ xs: 36, md: 48 }} className="z-decor-head__title">
                  {title}
               </DisplayTitle>
               {sub && <Typography className="z-decor-head__sub" sx={{ color: color.muted, mt: 0.75 }}>{sub}</Typography>}
            </Box>
            {actions && <Stack direction="row" className="z-decor-head__actions" sx={{ gap: 1, alignSelf: { xs: "flex-start", sm: "flex-end" }, flexWrap: "wrap" }}>{actions}</Stack>}
         </Stack>
      </Box>
   );
}

/*
 * Заголовок ряда с оформлением: лого перед названием, узор — овалом вокруг лого, к краям тает.
 * children — сам заголовок (h2, число, ›), href — ссылка всего заголовка.
 */
export function DecorTitle({ decor, href, children }) {
   const slot = useRef(null);
   const map = useTgMap([decor.logo]);
   const logoItem = decor.logo ? map.get(decor.logo) : null;
   return (
      <Box className="z-decor-title" sx={{ position: "relative", mb: 1.5 }}>
         <DecorPattern
            decor={decor}
            anchor={slot}
            showLogo={false}
            glow={false}
            item={0.62}
            shrink={0.9}
            rings={5}
            max={90}
            oval={[520, 44]}
            sx={{ position: "absolute", left: 0, right: 0, top: -40, bottom: -24, pointerEvents: "none" }}
         />
         <Stack direction="row" component={href ? "a" : "div"} href={href} className="z-decor-title__inner" sx={{ position: "relative", alignItems: "center", gap: 1.25, px: "var(--page-pad)", color: "inherit", textDecoration: "none", width: "fit-content" }}>
            {/* Размер лого в заголовке ряда — --z-decor-row-logo и --z-decor-row-logo-phone (src/custom.css) */}
            <Box ref={slot} className="z-decor-title__logo" sx={{ width: { xs: "var(--z-decor-row-logo-phone, 30px)", md: "var(--z-decor-row-logo, 36px)" }, height: { xs: "var(--z-decor-row-logo-phone, 30px)", md: "var(--z-decor-row-logo, 36px)" }, flex: "none", display: "grid", placeItems: "center" }}>
               {logoItem && <TgMedia item={logoItem} fit="cover" sx={{ width: 1, height: 1 }} />}
            </Box>
            {children}
         </Stack>
      </Box>
   );
}

// Фон аукциона: узор во весь экран вокруг лого в центре (pages/Auction.jsx, превью в менеджере)
export function AuctionBackdrop({ decor, sx, children }) {
   return (
      <DecorPattern decor={decor} logo={0.22} logoMax={200} item={0.4} shrink={0.94} rings={14} max={420} className="z-auction-backdrop" sx={{ bgcolor: "#000", ...sx }}>
         {children}
      </DecorPattern>
   );
}
