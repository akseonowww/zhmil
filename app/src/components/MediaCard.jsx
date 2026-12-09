/*
 * Карточка — одна на всё: фильм, сериал, игра и запись стрима выглядят и ведут себя одинаково.
 *
 *   ┌──────────────────────────────────────────────────────────────────────────────┐
 *   │ Обзор  Серии  Детали                                         ✎ Править   ✕ │
 *   │ СЕРИАЛ · СМОТРЕЛИ 17 НОЯБРЯ 2026                ┌───── видео без кнопок ─────┐│
 *   │ Пацаны                                          │ (нажал — звук)              ││
 *   │ [КП 8,1] [Ж 9] 2019 · драма · 18+                │                             ││
 *   │ описание в две строки                           │                             ││
 *   │ Сезон 1 2 3   [1][2][3][4]…                     │                             ││
 *   │ [VK Видео · 17.11.26] [▶ @kb_kek · чистая]  👤👤 ещё реагировали            ││
 *   │ [▶ СМОТРЕТЬ] [+ Буду смотреть] [≡+] [🔇] [⛶]   └─────────────────────────────┘│
 *   └──────────────────────────────────────────────────────────────────────────────┘
 *
 * Высота одна (компактно, как экран в зале); вкладки «Серии» и «Детали» открываются в этом же блоке.
 * hero — карточка вместо главного слайдера: заезжает под шапку, как сам слайдер.
 * На телефоне: вкладки и закрыть сверху, видео 16:9, ниже текст.
 */
import { useLayoutEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import AvatarGroup from "@mui/material/AvatarGroup";
import { alpha } from "@mui/material/styles";
import { MediaFrame, FullInfo, TOP_BAR, squareButton } from "./InlineShell.jsx";
import IntroReel from "./IntroReel.jsx";
import SaveToList from "./SaveToList.jsx";
import { LinkIcon, StreamerAvatar } from "../kit";
import { useStore, KEYS, setStatus, toggleInList, LATER, listsOf } from "../lib/store.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { useHeroMode } from "../lib/ui.js";
import { formatDate, count } from "../lib/format.js";
import { RiCloseLine, RiPencilLine, RiPlayFill, RiVolumeMuteLine, RiVolumeUpLine, RiFullscreenLine, RiBookmarkLine, RiBookmarkFill, RiExternalLinkLine, RiArrowRightLine } from "../lib/icons.js";

// Высота карточки на компьютере: компактно, без пустоты (≈ 580 на 1556 — как экран в зале)
export const CARD_H = "clamp(520px, 38vw, 660px)";

export default function MediaCard({ root, v, mobile, hero = false, image, tabs, tab, onTab, onClose, onEdit, page, full, about, other, children }) {
   const box = useRef(null);
   const height = useRef(0);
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

   // Смена вкладки — высота блока плавно перетекает (без скачка страницы)
   useLayoutEffect(() => {
      const el = root.current;
      if (!el) return;
      const to = el.offsetHeight;
      const from = height.current;
      height.current = to;
      if (!from || from === to || reducedMotion() || mobile) return;
      gsap.fromTo(el, { height: from }, { height: to, duration: 0.45, ease: "power2.out", clearProps: "height" });
   }, [tab, root, mobile]);

   const tabsBar = <CardTabs tabs={tabs} tab={tab} onTab={onTab} />;
   const tools = (
      <Stack direction="row" sx={{ gap: 1, alignItems: "center", flex: "none" }}>
         {onEdit && (
            <Tooltip title="Поправить время, серии, источники — и отправить в Google Таблицу">
               <Button onClick={onEdit} startIcon={<RiPencilLine size={18} />} sx={{ ...glass, height: 40, px: 1.5, fontSize: 14, color: "#fff", minWidth: 0, "& .MuiButton-startIcon": { mr: mobile ? 0 : 0.75 } }}>
                  {mobile ? "" : "Править"}
               </Button>
            </Tooltip>
         )}
         {page && (
            <Tooltip title="Открыть страницей">
               <IconButton aria-label="Открыть страницей" href={page.href} onClick={page.onClick} sx={{ ...glass, width: 40, height: 40 }}>
                  <RiArrowRightLine size={22} />
               </IconButton>
            </Tooltip>
         )}
         <IconButton aria-label="Закрыть" onClick={onClose} sx={{ ...glass, width: 40, height: 40 }}>
            <RiCloseLine size={26} />
         </IconButton>
      </Stack>
   );
   const intro = v.intro && <IntroReel info={v.intro} onDone={v.finishIntro} />;
   const fullInfo = v.full && <FullInfo poster={full.poster} title={full.title} label={full.label} onExit={v.toggleFullscreen} />;

   // ---------- телефон ----------
   if (mobile) {
      return (
         <Box ref={root} sx={{ position: "relative", bgcolor: "#000" }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 1.5, py: 1 }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
               {tools}
            </Stack>
            <MediaFrame v={v} image={image} mobile />
            {fullInfo}
            <Box data-tab={tab} sx={{ px: 2, pt: 1.5, pb: 3 }}>
               {tab === "about" ? about : other}
            </Box>
            {intro}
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
            bgcolor: "#000",
            overflow: "hidden",
            mt: hero ? "calc(-1 * var(--header-h))" : 0,
            ...(showAbout ? { height: hero ? `calc(${CARD_H} + var(--header-h))` : CARD_H } : { minHeight: hero ? `calc(${CARD_H} + var(--header-h))` : CARD_H }),
         }}
      >
         {showAbout ? (
            <MediaFrame v={v} image={image} />
         ) : (
            <Box aria-hidden sx={{ position: "absolute", inset: 0, overflow: "hidden" }}>
               {image && <Box component="img" src={image} alt="" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover", filter: "blur(36px) brightness(.32)", transform: "scale(1.15)" }} />}
            </Box>
         )}
         {fullInfo}
         {!v.full && (
            <>
               <Stack ref={box} direction="row" sx={{ position: "absolute", top, left: 0, right: 0, height: TOP_BAR, alignItems: "center", gap: 2, px: "var(--page-pad)", zIndex: 3 }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
                  {tools}
               </Stack>
               {showAbout ? (
                  <Box
                     data-tab="about"
                     sx={{ position: "absolute", top: `calc(${top} + ${TOP_BAR}px)`, bottom: 0, left: 0, width: "44%", minWidth: 440, maxWidth: 680, pl: "var(--page-pad)", pr: 3, pb: 4, display: "flex", flexDirection: "column", justifyContent: "flex-end", zIndex: 2 }}
                  >
                     {about}
                  </Box>
               ) : (
                  <Box data-tab={tab} sx={{ position: "relative", zIndex: 2, px: "var(--page-pad)", pt: `calc(${top} + ${TOP_BAR + 8}px)`, pb: 5 }}>
                     {other}
                  </Box>
               )}
            </>
         )}
         {intro}
         {children}
      </Box>
   );
}

const glass = { borderRadius: "6px", bgcolor: alpha("#000", 0.55), backdropFilter: "blur(10px)", "&:hover": { bgcolor: alpha("#000", 0.8) } };

// Вкладки карточки: текст и тонкая черта снизу, как в шапке
export function CardTabs({ tabs, tab, onTab }) {
   if (tabs.length < 2) return null;
   return (
      <Stack direction="row" role="tablist" sx={{ gap: { xs: 2, md: 3 }, overflowX: "auto", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
         {tabs.map((t) => {
            const on = tab === t.id;
            return (
               <ButtonBase
                  key={t.id}
                  role="tab"
                  aria-selected={on}
                  onClick={() => onTab(t.id)}
                  sx={{
                     position: "relative",
                     flex: "none",
                     height: 40,
                     fontSize: { xs: 15, md: 16 },
                     fontWeight: 600,
                     color: on ? "#fff" : alpha("#fff", 0.6),
                     textShadow: "0 1px 8px rgba(0,0,0,.6)",
                     transition: "color .2s",
                     "&:hover": { color: "#fff" },
                     "&::after": { content: '""', position: "absolute", left: 0, right: 0, bottom: 4, height: 2, borderRadius: "1px", bgcolor: "primary.main", transform: on ? "scaleX(1)" : "scaleX(0)", transformOrigin: "left", transition: "transform .3s cubic-bezier(.2,.7,.2,1)" },
                  }}
               >
                  {t.label}
                  {t.badge != null && (
                     <Box component="span" sx={{ ml: 0.75, fontSize: 12, color: alpha("#fff", 0.55), fontWeight: 600 }}>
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
                  pl: 0.5,
                  pr: 1.25,
                  borderRadius: "6px",
                  bgcolor: alpha("#fff", 0.09),
                  backdropFilter: "blur(8px)",
                  color: "inherit",
                  textDecoration: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  transition: "background-color .2s",
                  "&:hover": { bgcolor: alpha("#fff", 0.18) },
               }}
            >
               {s.icon ? <LinkIcon icon={s.icon} size={22} /> : <RiExternalLinkLine size={16} style={{ marginLeft: 4 }} />}
               <span>{s.who ? (s.who.startsWith("@") || s.main ? s.who : "@" + s.who) : s.name}</span>
               {s.date && (
                  <Box component="span" sx={{ color: alpha("#fff", 0.55), fontWeight: 500 }}>
                     {formatDate(s.date, { short: true })}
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
         {reactions.length > 0 && (
            <ButtonBase onClick={onReactions} sx={{ gap: 0.75, height: 32, pl: 0.25, pr: 1, ml: 0.5, borderRadius: "6px", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}>
               <AvatarGroup max={3} sx={{ "& .MuiAvatar-root": { width: 26, height: 26, borderColor: "#000", fontSize: 12 } }}>
                  {reactions.map((r) => (
                     <StreamerAvatar key={r.streamer.id} streamer={r.streamer} size={26} />
                  ))}
               </AvatarGroup>
               <Typography component="span" sx={{ fontSize: 13, color: alpha("#fff", 0.75), whiteSpace: "nowrap" }}>
                  {reactions.length === 1 ? `${reactions[0].streamer.name} тоже реагировал` : `ещё ${count(reactions.length, "реакция", "реакции", "реакций")}`}
               </Typography>
            </ButtonBase>
         )}
      </Stack>
   );
}

// «Буду смотреть» одной кнопкой: фильм — статус в библиотеке, запись — плейлист «Смотреть позже»
export function WatchLater({ statusKey, item, mobile }) {
   const statuses = useStore(KEYS.status);
   const lists = listsOf(useStore(KEYS.lists));
   const later = lists.find((l) => l.id === LATER);
   const on = statusKey ? statuses[statusKey] === "watchlist" : Boolean(later && later.items.includes(item));
   const toggle = () => (statusKey ? setStatus(statusKey, on ? null : "watchlist") : toggleInList(LATER, item));
   return (
      <Button
         onClick={toggle}
         aria-pressed={on}
         startIcon={on ? <RiBookmarkFill size={20} /> : <RiBookmarkLine size={20} />}
         sx={{
            height: 52,
            px: mobile ? 1.5 : 2,
            flex: mobile ? "1 1 auto" : "none",
            borderRadius: "6px",
            fontSize: 15,
            fontWeight: 600,
            textTransform: "none",
            whiteSpace: "nowrap",
            color: on ? "primary.contrastText" : "#fff",
            bgcolor: on ? alpha("#8653ff", 0.9) : alpha("#fff", 0.1),
            backdropFilter: "blur(8px)",
            "&:hover": { bgcolor: on ? "#8653ff" : alpha("#fff", 0.18) },
         }}
      >
         {on ? "В «Буду смотреть»" : "Буду смотреть"}
      </Button>
   );
}

// Кнопки: ▶ СМОТРЕТЬ · Буду смотреть · в плейлист · звук · весь экран
export function CardActions({ v, canPlay = true, mobile, statusKey, item, chrono, extra }) {
   return (
      <Stack data-anim direction="row" sx={{ gap: 1, flexWrap: mobile ? "wrap" : "nowrap", alignItems: "center" }}>
         <Button
            variant="contained"
            size="large"
            onClick={() => v.watch()}
            disabled={!canPlay}
            startIcon={<RiPlayFill />}
            sx={{ minWidth: mobile ? 0 : 172, flex: mobile ? "1 1 100%" : "none", height: 52, textTransform: "uppercase", fontSize: 17, fontWeight: 700, letterSpacing: "0.04em", borderRadius: "6px" }}
         >
            {canPlay ? "Смотреть" : "Скоро"}
         </Button>
         <WatchLater statusKey={statusKey} item={item} mobile={mobile} />
         <SaveToList item={item} chrono={chrono} sx={squareButton} />
         {extra}
         {canPlay && (
            <>
               <Tooltip title={v.muted ? "Включить звук" : "Выключить звук"}>
                  <IconButton aria-label={v.muted ? "Включить звук" : "Выключить звук"} onClick={v.toggleSound} sx={squareButton}>
                     {v.muted ? <RiVolumeMuteLine size={24} /> : <RiVolumeUpLine size={24} />}
                  </IconButton>
               </Tooltip>
               <Tooltip title="На весь экран">
                  <IconButton aria-label="На весь экран" onClick={v.fullscreen} sx={squareButton}>
                     <RiFullscreenLine size={24} />
                  </IconButton>
               </Tooltip>
            </>
         )}
      </Stack>
   );
}
