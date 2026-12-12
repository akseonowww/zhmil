/*
 * Карточка — одна на всё: фильм, сериал, игра и запись стрима выглядят и ведут себя одинаково.
 *
 *   ┌──────────────────────────────────────────────────────────────────────────────┐
 *   │ [О фильме]  Серии  Детали                                    ✎ Править   ✕ │
 *   │ СЕРИАЛ · СМОТРЕЛИ 17 НОЯБРЯ 2026                ┌───── видео без кнопок ─────┐│
 *   │ Пацаны                                          │ (нажал — звук)              ││
 *   │ [КП 8,1] [Ж 9] 2019 · драма · 18+                │                             ││
 *   │ описание в две строки                           │                             ││
 *   │ Сезон 1 2 3   [1][2][3][4]…                     │                             ││
 *   │ [VK @karelian_balsam 2026-11-17] [▶ @kb_kek 2026-11-17 · чистая]           ││
 *   │ (👤👤👤 Тоха и ещё 5 реакций)                                                ││
 *   │ [▶ Смотреть] [🔖] [≡+]                             [🔇] [⛶] └───────────────┘│
 *   └──────────────────────────────────────────────────────────────────────────────┘
 *
 * Высота одна (компактно, как экран в зале); вкладки «Серии» и «Детали» открываются в этом же блоке.
 * «Смотреть» — описание остаётся слева, видео целиком справа, высота кадра та же. Навёл на видео и нажал —
 * видео на всю ширину карточки, описание уходит под него, остаётся только логотип (нажал на него — описание вернулось).
 * hero — карточка вместо главного слайдера: заезжает под шапку, как сам слайдер. Слайдер (Hero.jsx) собран в той же
 * геометрии (высота, колонка текста, кадр справа) — открыл «О фильме» или «Смотреть», и ничего не сдвигается.
 * На телефоне: вкладки и закрыть сверху, видео 16:9, ниже текст.
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { MediaFrame, FullInfo, TOP_BAR, squareButton } from "./InlineShell.jsx";
import { ZhLogo } from "../kit/media.jsx";
import IntroReel from "./IntroReel.jsx";
import SaveToList from "./SaveToList.jsx";
import { LinkIcon, StreamerAvatar, color } from "../kit";
import { useStore, KEYS, setStatus, toggleInList, LATER, listsOf } from "../lib/store.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { primeSound } from "../lib/sound.js";
import { useHeroMode } from "../lib/ui.js";
import { formatDate, plural, count } from "../lib/format.js";
import { RiCloseLine, RiPencilLine, RiPlayFill, RiBookmarkLine, RiBookmarkFill, RiExternalLinkLine, RiArrowRightLine, RiArrowLeftLine, RiInformationLine, RiMovie2Line, RiEyeLine, RiEyeFill } from "../lib/icons.js";

// Высота карточки на компьютере: компактно, без пустоты (≈ 580 на 1556 — как экран в зале)
export const CARD_H = "clamp(520px, 38vw, 660px)";

// Колонка текста слева — одна у карточки и у слайдера (top — откуда начинается карточка: под шапкой или 0)
export const aboutColumn = (top) => ({
   position: "absolute",
   top: `calc(${top} + ${TOP_BAR}px)`,
   bottom: 0,
   left: 0,
   width: "44%",
   minWidth: 440,
   maxWidth: 680,
   pl: "var(--page-pad)",
   pr: 3,
   pb: 4,
   display: "flex",
   flexDirection: "column",
   justifyContent: "flex-end",
   zIndex: 2,
});

// otherScroll={false} — вкладка листает себя сама (у «Деталей» свои прокрутки у описания и у таблицы)
// full — что показать на весь экран: { poster, logo, title, label, rating, onRate, letter, name } (InlineShell.FullInfo)
// endCard — экран «что дальше», когда кусок дошёл до конца (поверх видео, и на весь экран тоже)
export default function MediaCard({ root, v, mobile, hero = false, image, tabs, tab, onTab, onClose, onEdit, page, full, about, other, otherScroll = true, endCard = null, slider = null, children }) {
   const box = useRef(null);
   const showAbout = tab === "about" || v.full;
   useHeroMode(hero); // на месте слайдера шапка остаётся прозрачной поверх кадра

   // Появление: сначала строки слева по очереди (и при смене вкладки)
   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from(`[data-tab="${tab}"] [data-anim]`, { autoAlpha: 0, y: 18, stagger: 0.05, duration: 0.55, ease: "power2.out", clearProps: "opacity,visibility,transform" });
      },
      { scope: root, dependencies: [tab] }
   );


   // Смотрят со звуком — описание остаётся, видео справа целиком. Навёл на видео и нажал (фокус уходит в плеер) —
   // focus: видео на всю ширину, описание уходит под него, виден только логотип. Нажали вкладку — звук выкл., всё как было
   const theater = v.theater && !mobile;
   const [focus, setFocus] = useState(false);
   const [hoverVideo, setHoverVideo] = useState(false);
   const hoverRef = useRef(false);
   const onHover = (on) => {
      hoverRef.current = on;
      setHoverVideo(on);
   };
   useEffect(() => {
      if (!theater) setFocus(false);
   }, [theater]);
   // Нажатие внутри плеера (VK / YouTube — чужой iframe) само до нас не доходит: окно теряет фокус, а фокус у iframe
   useEffect(() => {
      if (!theater || focus || !showAbout) return;
      const onBlur = () =>
         setTimeout(() => {
            const el = document.activeElement;
            if (hoverRef.current && el && el.tagName === "IFRAME" && root.current && root.current.contains(el)) setFocus(true);
         }, 0);
      window.addEventListener("blur", onBlur);
      return () => window.removeEventListener("blur", onBlur);
   }, [theater, focus, showAbout, root]);
   useEffect(() => {
      if (!focus) return;
      const onKey = (e) => e.key === "Escape" && setFocus(false);
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, [focus]);

   const tabsBar = (
      <CardTabs
         tabs={tabs}
         tab={tab}
         onTab={(id) => {
            if (theater) v.toggleSound();
            onTab(id);
         }}
      />
   );
   const tools = (
      <Stack direction="row" sx={{ gap: 1, alignItems: "center", flex: "none" }}>
         {theater && showAbout && (
            <Tooltip title={focus ? "Вернуть описание (Esc)" : "Видео на всю карточку — или просто нажми на видео"}>
               <Button onClick={() => setFocus(!focus)} startIcon={focus ? <RiInformationLine size={18} /> : <RiMovie2Line size={18} />} sx={{ ...glass, height: 40, px: 1.75, fontSize: 14 }}>
                  {focus ? "Описание" : "Только видео"}
               </Button>
            </Tooltip>
         )}
         {slider}
         {onEdit && (
            <Tooltip title="Править: время, серии, источники → Google Таблица">
               <IconButton aria-label="Править" onClick={onEdit} sx={{ ...glass, width: 40, height: 40 }}>
                  <RiPencilLine size={20} />
               </IconButton>
            </Tooltip>
         )}
         {page && (
            <Tooltip title="Открыть страницей">
               <IconButton aria-label="Открыть страницей" href={page.href} onClick={page.onClick} sx={{ ...glass, width: 40, height: 40 }}>
                  <RiArrowRightLine size={22} />
               </IconButton>
            </Tooltip>
         )}
         {onClose && !mobile && (
            <IconButton aria-label="Закрыть" onClick={onClose} sx={{ ...glass, width: 40, height: 40 }}>
               <RiCloseLine size={26} />
            </IconButton>
         )}
      </Stack>
   );
   const intro = v.intro && <IntroReel info={v.intro} onDone={v.finishIntro} />;
   const fullInfo = v.full && !v.intro && <FullInfo {...full} onExit={v.toggleFullscreen} />;

   // ---------- телефон: как отдельная страница — слева «назад», дальше вкладки ----------
   if (mobile) {
      return (
         <Box ref={root} sx={{ position: "relative", bgcolor: color.bg }}>
            <Stack direction="row" sx={{ position: "sticky", top: 0, zIndex: 5, alignItems: "center", gap: 0.5, px: 1, py: 1, bgcolor: color.bg }}>
               {onClose && (
                  <IconButton aria-label="Назад" onClick={onClose} sx={{ width: 40, height: 40, color: "#fff", flex: "none" }}>
                     <RiArrowLeftLine size={24} />
                  </IconButton>
               )}
               <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
               {tools}
            </Stack>
            <MediaFrame v={v} image={image} mobile controls />
            {fullInfo}
            <Box data-tab={tab} sx={{ px: 2, pt: 1.5, pb: 3 }}>
               {tab === "about" ? about : other}
            </Box>
            {intro}
            {endCard}
            {children}
         </Box>
      );
   }

   // ---------- компьютер ----------
   const top = hero ? "var(--header-h)" : "0px";
   return (
      <Box
         ref={root}
         sx={{
            position: "relative",
            bgcolor: color.bg,
            overflow: "hidden",
            mt: hero ? "calc(-1 * var(--header-h))" : 0,
            // Высота одна на все вкладки: «Детали» и «Серии» не растягивают карточку — листаются внутри
            height: hero ? `calc(${CARD_H} + var(--header-h))` : CARD_H,
         }}
      >
         {showAbout ? (
            <MediaFrame v={v} image={image} controls theaterTop={`calc(${top} + ${TOP_BAR}px)`} focus={focus} onHover={theater ? onHover : undefined} />
         ) : (
            <Box aria-hidden sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
               {image && <Box component="img" src={image} alt="" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", filter: "blur(36px) brightness(.32)", transform: "scale(1.15)" }} />}
            </Box>
         )}
         {fullInfo}
         {!v.full && (
            <>
               <Stack ref={box} direction="row" sx={{ position: "absolute", top, left: 0, right: 0, height: TOP_BAR, alignItems: "center", gap: 2, px: "var(--page-pad)", zIndex: 3 }}>
                  <Stack direction="row" sx={{ flex: 1, minWidth: 0, alignItems: "center", gap: 2 }}>
                     {tabsBar}
                  </Stack>
                  {tools}
               </Stack>
               {showAbout ? (
                  <Box
                     data-tab="about"
                     onClick={focus ? () => setFocus(false) : undefined}
                     title={focus ? "Вернуть описание" : undefined}
                     sx={{
                        ...aboutColumn(top),
                        // Навёл на видео — описание чуть гаснет (нажмёшь — уйдёт под видео); focus — виден только логотип
                        opacity: theater && hoverVideo && !focus ? 0.55 : 1,
                        transition: "opacity .35s",
                        pointerEvents: focus ? "none" : "auto",
                        ...(theater && { "& [data-anim]": { transition: "opacity .35s, transform .45s cubic-bezier(.2,.8,.2,1)" } }),
                        ...(focus && {
                           "& [data-anim]:not([data-keep])": { opacity: 0, transform: "translateY(24px)", pointerEvents: "none" },
                           "& [data-keep]": { pointerEvents: "auto", cursor: "pointer" },
                        }),
                     }}
                  >
                     {about}
                  </Box>
               ) : (
                  // Остальные вкладки — в той же высоте; что не влезло, листается внутри (низ плавно гаснет)
                  <Box
                     data-tab={tab}
                     sx={{
                        position: "absolute",
                        zIndex: 2,
                        top: `calc(${top} + ${TOP_BAR}px)`,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        px: "var(--page-pad)",
                        pt: 1,
                        ...(otherScroll
                           ? {
                                overflowY: "auto",
                                overscrollBehavior: "contain",
                                pb: 5,
                                scrollbarWidth: "thin",
                                scrollbarColor: `${alpha("#fff", 0.25)} transparent`,
                                maskImage: "linear-gradient(180deg, #000 calc(100% - 48px), transparent)",
                             }
                           : { overflow: "hidden", pb: 3, display: "flex", flexDirection: "column" }),
                     }}
                  >
                     {other}
                  </Box>
               )}
            </>
         )}
         {intro}
         {endCard}
         {children}
      </Box>
   );
}

export const glass = { borderRadius: "var(--r-btn)", color: "#fff", bgcolor: alpha("#000", 0.5), backdropFilter: "blur(10px)", "&:hover": { bgcolor: alpha("#000", 0.75) } };

// Вкладки карточки: плашками без подчёркивания — выбранная на тёмно-серой подложке, остальные серым текстом
export function CardTabs({ tabs, tab, onTab }) {
   if (tabs.length < 2) return null;
   return (
      <Stack direction="row" role="tablist" sx={{ gap: 0.5, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
         {tabs.map((t) => {
            const on = tab === t.id;
            return (
               <ButtonBase
                  key={t.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => onTab(t.id)}
                  sx={{
                     flex: "none",
                     height: 36,
                     px: 1.75,
                     borderRadius: "8px",
                     fontSize: { xs: 14, md: 15 },
                     fontWeight: 700,
                     color: on ? "#fff" : alpha("#fff", 0.5),
                     bgcolor: on ? alpha("#2a2a2e", 0.92) : "transparent",
                     backdropFilter: on ? "blur(10px)" : "none",
                     transition: "color .2s, background-color .2s, transform .15s",
                     "&:hover": { color: "#fff", bgcolor: on ? alpha("#2a2a2e", 0.92) : alpha("#fff", 0.06) },
                     "&:active": { transform: "scale(0.97)" },
                  }}
               >
                  {t.label}
                  {t.badge != null && (
                     <Box component="span" sx={{ ml: 0.75, fontSize: 12, color: alpha("#fff", on ? 0.6 : 0.45), fontWeight: 600 }}>
                        {t.badge}
                     </Box>
                  )}
               </ButtonBase>
            );
         })}
      </Stack>
   );
}

// Строка над названием: «СЕРИАЛ · СМОТРЕЛИ 17 НОЯБРЯ 2026»
export function Kicker({ children, edited }) {
   return (
      <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 1, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.72), minWidth: 0 }}>
         <Box sx={{ width: 7, height: 7, borderRadius: "1px", bgcolor: "primary.main", transform: "rotate(45deg)", flex: "none" }} />
         <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {children}
         </Box>
         {edited && (
            <Tooltip title="Есть правка, ещё не отправленная в Google Таблицу">
               <Box component="span" sx={{ flex: "none", fontSize: 11, px: 0.75, py: 0.25, borderRadius: "3px", bgcolor: alpha("#ffb020", 0.18), color: "#ffc24d", letterSpacing: "0.04em" }}>
                  правка
               </Box>
            </Tooltip>
         )}
      </Stack>
   );
}

// Когда смотрели: «Смотрели 17 ноября 2026» (+ «и ещё 2 раза»)
export function watchedLabel(dates) {
   const list = Array.from(new Set(dates.filter(Boolean))).sort().reverse();
   if (!list.length) return "";
   return `Смотрели ${formatDate(list[0])}` + (list.length > 1 ? ` · и ещё ${count(list.length - 1, "раз", "раза", "раз")}` : "");
}

/*
 * Где лежит кусок: площадка записи с датой и ещё ссылки из таблицы (ник, метка «чистая»), справа — кто ещё реагировал.
 * sources: [{ url, icon, name, who, label, date, main }]
 */
// «Реакции» свёрнуты в мини-блок: стопка аватаров и «Тоха и ещё 5 реакций»; нажал — весь список.
// Примеры из разработки помечены звёздочкой
export function ReactionsLine({ reactions, onAll, hrefOf, max = 3 }) {
   if (!reactions.length) return null;
   const [first] = reactions;
   const rest = reactions.length - 1;
   const sample = reactions.some((r) => r.sample);
   const single = !onAll && hrefOf ? hrefOf(first) : null;
   const external = single && /^https?:/.test(single);
   return (
      <Box data-anim sx={{ minWidth: 0 }}>
         <ButtonBase
            {...(onAll ? { onClick: onAll } : single ? { component: "a", href: single, target: external ? "_blank" : undefined, rel: external ? "noopener" : undefined } : {})}
            aria-label={`Реакции: ${reactions.map((r) => r.streamer.name).join(", ")}`}
            title={(sample ? "Пример (при npm start): " : "Реакции: ") + reactions.map((r) => r.streamer.name).join(", ")}
            sx={{
               // Без фона и рамки — просто аватарки и текст; наведи — текст ярче
               maxWidth: 1,
               height: 34,
               pr: 0.5,
               gap: 1,
               borderRadius: "var(--r-xs)",
               color: "inherit",
               textDecoration: "none",
               transition: "transform .15s",
               "&:hover .reactions-rest": { color: "#fff" },
               "&:active": { transform: "scale(0.97)" },
            }}
         >
            <Stack direction="row" sx={{ flex: "none" }}>
               {reactions.slice(0, max).map((r, i) => (
                  <StreamerAvatar key={r.streamer.id} streamer={r.streamer} size={24} sx={{ ml: i ? "-8px" : 0, borderRadius: "50%", border: `2px solid ${color.bg}`, boxSizing: "content-box", fontSize: 10, zIndex: max - i }} />
               ))}
            </Stack>
            <Box component="span" sx={{ fontSize: 14, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
               <Box component="span" sx={{ color: "primary.main", fontWeight: 700 }}>
                  {first.streamer.name}
               </Box>
               <Box component="span" className="reactions-rest" sx={{ color: alpha("#fff", 0.6), fontWeight: 500, transition: "color .2s" }}>
                  {rest > 0 ? ` и ещё ${rest} ${plural(rest, "реакция", "реакции", "реакций")}` : " тоже смотрел"}
                  {sample ? "*" : ""}
               </Box>
            </Box>
         </ButtonBase>
      </Box>
   );
}

// Где лежит кусок — плашка на источник: «LOGO @ник 2022-12-23» (+ метка «чистая»). Справа — мини-блок реакций
export function SourceLine({ sources, reactions = [], onReactions, max = 4 }) {
   if (!sources.length && !reactions.length) return null;
   return (
      <Stack data-anim direction="row" sx={{ alignItems: "center", gap: 0.75, flexWrap: "wrap", minWidth: 0 }}>
         {sources.slice(0, max).map((s) => (
            <Box
               key={s.url}
               component="a"
               href={s.url}
               target="_blank"
               rel="noopener"
               title={s.url}
               sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.75,
                  height: 32,
                  pl: 0.75,
                  pr: 1.25,
                  borderRadius: "8px",
                  bgcolor: alpha("#fff", 0.05),
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  color: "inherit",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  transition: "background-color .2s, border-color .2s, transform .15s",
                  "&:hover": { bgcolor: alpha("#fff", 0.1), borderColor: "rgba(255, 255, 255, 0.16)" },
                  "&:active": { transform: "scale(0.97)" },
               }}
            >
               {s.icon ? <LinkIcon icon={s.icon} size={20} mono /> : <RiExternalLinkLine size={16} />}
               <span>{nickOf(s)}</span>
               {s.date && (
                  <Box component="span" sx={{ color: alpha("#fff", 0.5), fontWeight: 500, fontVariantNumeric: "tabular-nums" }}>
                     {formatDate(s.date)}
                  </Box>
               )}
               {s.label && (
                  <Box component="span" sx={{ fontSize: 11, px: 0.6, py: 0.1, borderRadius: "3px", bgcolor: alpha("#3BB33B", 0.2), color: "#6fdc6f", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                     {s.label}
                  </Box>
               )}
            </Box>
         ))}
         {sources.length > max && <Box sx={{ color: alpha("#fff", 0.5), fontSize: 13, px: 0.5 }}>+{sources.length - max}</Box>}
         {reactions.length > 0 && <ReactionsLine reactions={reactions} onAll={onReactions} />}
      </Stack>
   );
}

// Ник источника с «@»: «karelian_balsam» → «@karelian_balsam»; имени с пробелами «@» не нужна; ника нет — название площадки
function nickOf(s) {
   const who = String(s.who || "").trim();
   if (!who) return s.name;
   return who.startsWith("@") || /\s/.test(who) ? who : "@" + who;
}

// «Буду смотреть» — кнопкой-значком без подписи: фильм — статус в библиотеке, запись — плейлист «Смотреть позже»
export function WatchLater({ statusKey, item }) {
   const statuses = useStore(KEYS.status);
   const lists = listsOf(useStore(KEYS.lists));
   const later = lists.find((l) => l.id === LATER);
   const on = statusKey ? statuses[statusKey] === "watchlist" : Boolean(later && later.items.includes(item));
   const toggle = () => (statusKey ? setStatus(statusKey, on ? null : "watchlist") : toggleInList(LATER, item));
   const label = statusKey ? (on ? "В «Буду смотреть»" : "Буду смотреть") : on ? "В «Смотреть позже»" : "Смотреть позже";
   return (
      <Tooltip title={label}>
         <IconButton
            onClick={toggle}
            aria-pressed={on}
            aria-label={label}
            sx={{
               ...squareButton,
               color: on ? "var(--md-sys-color-on-secondary-container)" : "#fff",
               bgcolor: on ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.08),
               "&:hover": { bgcolor: on ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.14) },
            }}
         >
            {on ? <RiBookmarkFill size={22} /> : <RiBookmarkLine size={22} />}
         </IconButton>
      </Tooltip>
   );
}

/*
 * Два плейлиста тайтла — «Буду смотреть» и «Смотреть сейчас» (статус в библиотеке, во «Моё» — двумя рядами).
 * Одна кнопка на плейлист; нажал ещё раз — убрал. На телефоне с подписями, на компьютере значки с подсказкой.
 */
export function StatusButtons({ statusKey, mobile }) {
   const statuses = useStore(KEYS.status);
   const status = statuses[statusKey] || "";
   const items = [
      { id: "watchlist", label: "Буду смотреть", on: RiBookmarkFill, off: RiBookmarkLine },
      { id: "watching", label: "Смотреть сейчас", on: RiEyeFill, off: RiEyeLine },
   ];
   return items.map((it) => {
      const on = status === it.id;
      const Icon = on ? it.on : it.off;
      const button = (
         <Button
            key={it.id}
            onClick={() => setStatus(statusKey, on ? null : it.id)}
            aria-pressed={on}
            aria-label={it.label}
            sx={{
               ...squareButton,
               width: mobile ? "auto" : 52,
               minWidth: 52,
               px: mobile ? 1.5 : 0,
               gap: 0.75,
               fontSize: 14,
               fontWeight: 600,
               color: on ? "var(--md-sys-color-on-secondary-container)" : "#fff",
               bgcolor: on ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.08),
               "&:hover": { bgcolor: on ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.14) },
            }}
         >
            <Icon size={22} />
            {mobile && it.label}
         </Button>
      );
      return mobile ? (
         button
      ) : (
         <Tooltip key={it.id} title={on ? `В «${it.label}» — убрать` : it.label}>
            {button}
         </Tooltip>
      );
   });
}

// Оценка стримера — плиткой рядом с плейлистами: «Ж 8». Нет оценки — пунктир «Ж +» (поставить в «Править»)
export function ScoreTile({ value, letter = "Ж", name = "стримера", onEdit }) {
   if (value == null && !onEdit) return null;
   const n = Number(String(value).replace(",", "."));
   const empty = value == null;
   const logo = letter === "Ж" ? <ZhLogo size={12} /> : <Box component="span" sx={{ fontSize: 16, fontWeight: 800 }}>{letter}</Box>;
   return (
      <Tooltip title={empty ? `Оценки ${name} ещё нет — поставить` : `Оценка ${name}`}>
         <ButtonBase
            onClick={empty ? onEdit : undefined}
            component={empty ? "button" : "span"}
            disableRipple={!empty}
            aria-label={empty ? `Поставить оценку ${name}` : `Оценка ${name}: ${value}`}
            sx={{
               ...squareButton,
               width: "auto",
               px: 1.5,
               gap: 0.75,
               fontSize: 18,
               fontWeight: 700,
               fontVariantNumeric: "tabular-nums",
               cursor: empty ? "pointer" : "default",
               ...(empty
                  ? { bgcolor: "transparent", border: "2px dashed", borderColor: (t) => alpha(t.palette.primary.main, 0.55), color: alpha("#fff", 0.6), "&:hover": { color: "#fff", borderColor: "primary.main" } }
                  : { "&:hover": { bgcolor: alpha("#fff", 0.08) }, "&:active": { transform: "none", borderRadius: "var(--r-btn)" } }),
            }}
         >
            <Box component="span" sx={{ display: "flex", color: "primary.main" }}>
               {logo}
            </Box>
            {empty ? "+" : <Box component="span" sx={{ color: Number.isFinite(n) ? (n >= 7 ? "#3BB33B" : n >= 5 ? "#cfcfcf" : "#FF5500") : "#fff" }}>{String(value).replace(".", ",")}</Box>}
         </ButtonBase>
      </Tooltip>
   );
}

// Кнопки: ▶ Смотреть · у тайтла — «Буду смотреть», «Смотреть сейчас» и оценка стримера;
// у записи — «Смотреть позже» и «в плейлист» (звук и весь экран — на самом кадре)
export function CardActions({ v, canPlay = true, mobile, statusKey, item, chrono, extra, score }) {
   return (
      <Stack data-anim direction="row" sx={{ gap: 1, flexWrap: mobile ? "wrap" : "nowrap", alignItems: "center" }}>
         <Button
            variant="contained"
            size="large"
            // «Смотреть» — сразу на весь экран: заставка со звуком, потом видео (звук будим здесь, пока это нажатие)
            onClick={() => {
               primeSound();
               v.watch({ fullscreen: true });
            }}
            disabled={!canPlay}
            startIcon={<RiPlayFill />}
            sx={{ minWidth: mobile ? 0 : 168, flex: mobile ? "1 1 100%" : "none", height: 52, fontSize: 17, fontWeight: 700 }}
         >
            {canPlay ? "Смотреть" : "Скоро"}
         </Button>
         {statusKey ? (
            <StatusButtons statusKey={statusKey} mobile={mobile} />
         ) : (
            <>
               <WatchLater statusKey={statusKey} item={item} />
               <SaveToList item={item} chrono={chrono} sx={squareButton} />
            </>
         )}
         {score}
         {extra}
      </Stack>
   );
}
