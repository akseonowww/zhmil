/*
 * Шапка — прежняя (Главная · Каталог · АУК · Другое ▾ … 🔍 ЖМИЛЕВСКИЙ.РФ), только теперь:
 *   — лежит поверх большого слайдера: картинка уходит под неё, шапка прозрачная с лёгким затемнением сверху,
 *     при прокрутке темнеет и размывает фон; вниз — прячется, вверх — появляется;
 *   — в каталоге по центру вкладки «Всё · Моё · Другие» (отдельной строки «КАТАЛОГ» больше нет);
 *   — поиск один: 🔍 раскрывает поле прямо в шапке (на телефоне — полноэкранный поиск).
 *
 *   Телефон: ЖМИЛЕВСКИЙ.РФ ··· 🔍, в каталоге второй строкой «Всё · Моё · Другие»,
 *            снизу панель: Главная · Каталог · Моё · АУК · Ещё (без второго поиска).
 * Логотип крупный, без пустых отступов: при нескольких стримерах — меню выбора.
 * Класс mui-fixed: когда открыто окно и скролл страницы выключен, шапка не сдвигается.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import Drawer from "@mui/material/Drawer";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { href, catHref, navigate } from "../lib/router.js";
import { useHero, useTabsRow } from "../lib/ui.js";
import { gsap, useGSAP, ScrollTrigger, reducedMotion } from "../lib/gsap.js";
import { IconBtn, LinkIcon, StreamerAvatar, color, font } from "../kit";
import CatalogSearch from "./CatalogSearch.jsx";
import EditsTray from "./EditsTray.jsx";
import { peekStore, KEYS } from "../lib/store.js";
import LaterTray from "./LaterTray.jsx";
import {
   RiSearchLine,
   RiHome5Line,
   RiHome5Fill,
   RiMovie2Line,
   RiMovie2Fill,
   RiAuctionLine,
   RiBookmark3Line,
   RiBookmark3Fill,
   RiMenuLine,
   RiCloseLine,
   RiCheckLine,
   RiExternalLinkLine,
   RiHistoryLine,
   RiDatabase2Line,
   RiPaletteLine,
   RiPlayCircleLine,
   RiLinksLine,
   RiGridLine,
   RiArrowDownSLine,
   RiSettings3Line,
   RiDownload2Line,
} from "../lib/icons.js";
import { useInstall } from "../lib/pwa.js";
import { DEV, DevBadge, devMark } from "../lib/dev.js";

// Лёгкая версия (lite/)
export const LEGACY_URL = import.meta.env.VITE_LEGACY_URL || "/lite/";
const WHEEL_URL = "https://pointauc.com/";

// Разделы шапки — меняй тут
const NAV = [
   { page: "home", label: "Главная" },
   { page: "catalog", label: "Каталог" },
   { page: "auction", label: "АУК" },
];

// Страницы каталога: на них вкладки «Всё · Моё · Другие»
const CATALOG_PAGES = new Set(["catalog", "records", "watch", "history", "chrono", "franchise"]);
const activePage = (page) => (CATALOG_PAGES.has(page) ? "catalog" : page);

// Какая вкладка каталога открыта
export function catalogSection(route, streamers) {
   const mode = route.query ? route.query.get("mode") : "";
   const mainId = streamers && streamers[0] ? streamers[0].id : "";
   if (mode === "mine" || route.page === "history") return "mine";
   if (mode === "other" || (route.page === "catalog" && route.streamer && route.streamer !== mainId && !route.all)) return "other";
   return "all";
}

export default function Header({ streamer, streamers, route, data, playlists, onSearch }) {
   const header = useRef(null);
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const hero = useHero();
   const [scrolled, setScrolled] = useState(false);
   const [menu, setMenu] = useState(false);
   const [other, setOther] = useState(null);
   const [searching, setSearching] = useState(false);
   const [switcher, setSwitcher] = useState(null);
   const install = useInstall(); // браузер умеет поставить сайт приложением — пункт в меню

   const mainId = streamers && streamers[0] ? streamers[0].id : streamer && streamer.id;
   const active = activePage(route.page);
   const inCatalog = CATALOG_PAGES.has(route.page);
   const section = catalogSection(route, streamers);
   const showTabsRow = mobile && route.page === "catalog";
   useTabsRow(showTabsRow);

   // Прозрачная, пока слайдер под шапкой не уехал
   useEffect(() => {
      const onScroll = () => setScrolled(window.scrollY > 24);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
   }, []);

   // Новая страница — поиск в шапке закрыт
   useEffect(() => setSearching(false), [route]);

   // Прячем шапку при прокрутке вниз (на аукционе не прячем — он на весь экран для OBS)
   useGSAP(
      () => {
         if (reducedMotion() || !header.current) return;
         const show = gsap.quickTo(header.current, "yPercent", { duration: 0.35, ease: "power3.out" });
         ScrollTrigger.create({
            start: 0,
            end: "max",
            // В настройках можно выключить: «Прятать шапку при прокрутке»
            onUpdate: (self) => show(self.direction === 1 && self.scroll() > 220 && route.page !== "auction" && route.page !== "base" && peekStore(KEYS.prefs).hideHeader !== false ? -100 : 0),
         });
      },
      { scope: header, dependencies: [Boolean(streamer), route.page] }
   );

   if (!streamer) return null;

   const solid = !hero || scrolled || searching;
   const many = streamers && streamers.length > 1;
   const groups = streamer.links || [];
   const tabs = [
      { id: "all", label: "Всё", href: catHref(mainId, { kind: "catalog" }) },
      { id: "mine", label: "Моё", href: catHref(mainId, { kind: "catalog", extra: { mode: "mine" } }) },
      { id: "other", label: "Другие", href: catHref(mainId, { kind: "catalog", extra: { mode: "other" } }), disabled: !many },
   ];

   const submitSearch = (word) => {
      setSearching(false);
      navigate(catHref(route.cat && route.all ? "" : streamer.id, { kind: "catalog", q: word }));
   };

   // Логотип: крупно, во всю высоту шапки, без пустых полей. Несколько стримеров — меню выбора
   const brand = (
      <ButtonBase
         component={many ? "button" : "a"}
         href={many ? undefined : href(streamer.id)}
         onClick={many ? (e) => setSwitcher(e.currentTarget) : undefined}
         aria-label={many ? "Сменить стримера" : "На главную"}
         sx={{ height: 1, px: 0.5, color: "inherit", flex: "none", borderRadius: "var(--r-xs)" }}
      >
         <BrandText text={streamer.site || streamer.name} />
      </ButtonBase>
   );

   const navButton = (item) => {
      const on = active === item.page;
      return (
         <ButtonBase
            key={item.page}
            component="a"
            href={href(streamer.id, item.page)}
            aria-current={on ? "page" : undefined}
            className={on ? "z-header__nav-link z-header__nav-link--active" : "z-header__nav-link"}
            sx={{ height: 1, px: 1, font: "inherit", fontSize: 15, fontWeight: on ? 600 : 500, color: on ? "#fff" : alpha("#fff", 0.62), textShadow: "0 1px 8px rgba(0,0,0,.4)", "&:hover": { color: "#fff" } }}
         >
            {item.label}
         </ButtonBase>
      );
   };

   return (
      <>
         <Box
            ref={header}
            component="header"
            className={solid ? "mui-fixed z-header z-header--solid" : "mui-fixed z-header"}
            sx={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 1100, height: "var(--header-h)", color: "#fff" }}
         >
            {/* Фон — всегда просто тень сверху: над слайдером лёгкая, при прокрутке гуще (без стекла и линии) */}
            <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,.7) 0%, rgba(0,0,0,.25) 65%, rgba(0,0,0,0) 100%)", opacity: solid ? 0 : 1, transition: "opacity .35s", pointerEvents: "none" }} />
            <Box
               aria-hidden
               sx={{ position: "absolute", inset: 0, bottom: "-28px", background: "linear-gradient(180deg, rgba(9,9,11,.96) 0%, rgba(9,9,11,.78) 55%, rgba(9,9,11,0) 100%)", opacity: solid ? 1 : 0, transition: "opacity .35s", pointerEvents: "none" }}
            />

            {/* Строка шапки */}
            <Stack direction="row" className="z-header__bar" sx={{ position: "relative", height: 52, alignItems: "center", px: { xs: 0.5, md: 1 } }}>
               {mobile ? (
                  brand
               ) : (
                  <Stack component="nav" aria-label="Разделы" direction="row" className="z-header__nav" sx={{ height: 1, alignItems: "center" }}>
                     {NAV.map(navButton)}
                     <ButtonBase
                        onClick={(e) => setOther(e.currentTarget)}
                        aria-haspopup="menu"
                        aria-expanded={Boolean(other)}
                        sx={{ height: 1, px: 1, gap: 0.25, font: "inherit", fontSize: 15, fontWeight: 500, color: other ? "#fff" : alpha("#fff", 0.62), textShadow: "0 1px 8px rgba(0,0,0,.4)", "&:hover": { color: "#fff" } }}
                     >
                        Другое <RiArrowDownSLine size={18} />
                     </ButtonBase>
                  </Stack>
               )}

               {/* Центр: вкладки каталога или поле поиска */}
               {!mobile && (
                  <Box
                     sx={{
                        // На широком экране — ровно по центру, на среднем — сразу после разделов
                        position: { md: "relative", lg: "absolute" },
                        left: { lg: "50%" },
                        top: 0,
                        height: 1,
                        transform: { lg: "translateX(-50%)" },
                        ml: { md: 2, lg: 0 },
                        display: "flex",
                        alignItems: "center",
                        width: searching ? "min(560px, 46vw)" : "auto",
                     }}
                  >
                     {searching ? (
                        <CatalogSearch
                           data={data}
                           scope={route.cat && route.all ? "" : streamer.id}
                           playlists={playlists}
                           value={(route.query && route.query.get("q")) || ""}
                           onSubmit={submitSearch}
                           onCancel={() => setSearching(false)}
                           autoFocus
                           placeholder={data ? `Фильм, аниме, гость, дата · ${data.streams.length.toLocaleString("ru-RU")} видео` : "Поиск"}
                           sx={{ flex: 1, animation: "search-in .25s cubic-bezier(.2,.8,.2,1)", "@keyframes search-in": { from: { opacity: 0, transform: "scaleX(.9)" } } }}
                        />
                     ) : (
                        inCatalog && <Tabs tabs={tabs} active={section} />
                     )}
                  </Box>
               )}

               <Box sx={{ flex: 1 }} />

               {/* Правки, ещё не отправленные в таблицу: красное число — скопировать / в Telegram одним сообщением */}
               {!(searching && !mobile) && <EditsTray data={data} streamer={streamer} />}
               {!mobile && searching ? (
                  <IconBtn tone="ghost" aria-label="Закрыть поиск" onClick={() => setSearching(false)} sx={{ width: 40, height: 40, color: "#fff" }}>
                     <RiCloseLine size={22} />
                  </IconBtn>
               ) : (
                  <IconBtn
                     tone="ghost"
                     aria-label="Поиск (/)"
                     title="Поиск (/)"
                     onClick={() => (!mobile && data ? setSearching(true) : onSearch())}
                     sx={{ width: 40, height: 40, color: "#fff", "&:hover": { bgcolor: alpha("#fff", 0.1) } }}
                  >
                     <RiSearchLine size={21} />
                  </IconBtn>
               )}
               {/* Отложенное «Смотреть позже» — справа от поиска, по нажатию список */}
               {!(searching && !mobile) && <LaterTray data={data} streamerId={streamer.id} mainId={mainId} />}
               {!mobile && brand}
            </Stack>

            {/* Телефон: вкладки второй строкой */}
            {showTabsRow && (
               <Box sx={{ position: "relative", height: 44, px: 1, display: "flex", alignItems: "stretch" }}>
                  <Tabs tabs={tabs} active={section} />
               </Box>
            )}
         </Box>

         {mobile && <BottomNav streamer={streamer} route={route} section={section} mainId={mainId} onMore={() => setMenu(true)} />}

         <MoreSheet open={menu} onClose={() => setMenu(false)} streamer={streamer} route={route} install={install} />

         {/* «Другое»: Стрим и Донат (ссылки), записи, история, Колёсный, лёгкая версия */}
         <Menu anchorEl={other} open={Boolean(other)} onClose={() => setOther(null)} slotProps={{ paper: { sx: { minWidth: 280, maxHeight: "80vh", borderRadius: "var(--r-md)" } } }}>
            {[
               ...["Стрим", "Донат"]
                  .map((title) => groups.find((g) => g.title === title))
                  .filter(Boolean)
                  .flatMap((g) => [
                     <ListSubheader key={"h:" + g.title} sx={menuHeader}>
                        {g.title}
                     </ListSubheader>,
                     ...g.items.map((link) => (
                        <MenuItem key={g.title + link.url + link.name} component="a" href={link.url} target="_blank" rel="noopener" onClick={() => setOther(null)} sx={{ opacity: link.note ? 0.55 : 1, borderRadius: "var(--r-xs)" }}>
                           <LinkIcon icon={link.icon} size={20} />
                           <ListItemText primary={link.name} secondary={link.note} slotProps={{ primary: { sx: { fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }} />
                        </MenuItem>
                     )),
                  ]),
               <ListSubheader key="h:other" sx={menuHeader}>
                  Ещё
               </ListSubheader>,
               // «Все записи» и «База» — только в разработке (lib/dev.js), помечены жёлтой рамкой и DEV
               DEV && (
                  <MenuItem key="records" component="a" href={catHref(streamer.id, { kind: "records" })} onClick={() => setOther(null)} sx={{ ...devMark }}>
                     <RiPlayCircleLine size={20} />
                     <ListItemText primary="Все записи стримов" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
                     <DevBadge />
                  </MenuItem>
               ),
               <MenuItem key="history" component="a" href={href(streamer.id, "history")} onClick={() => setOther(null)} sx={{ borderRadius: "var(--r-xs)" }}>
                  <RiHistoryLine size={20} />
                  <ListItemText primary="История просмотров" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
               </MenuItem>,
               DEV && (
                  <MenuItem key="base" component="a" href={href(streamer.id, "base")} onClick={() => setOther(null)} sx={{ ...devMark }}>
                     <RiDatabase2Line size={20} />
                     <ListItemText primary="База — таблица каталога" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
                     <DevBadge />
                  </MenuItem>
               ),
               DEV && (
                  <MenuItem key="decor" component="a" href={href(streamer.id, "decor")} onClick={() => setOther(null)} sx={{ ...devMark }}>
                     <RiPaletteLine size={20} />
                     <ListItemText primary="Оформление из Telegram" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
                     <DevBadge />
                  </MenuItem>
               ),
               <MenuItem key="wheel" component="a" href={WHEEL_URL} target="_blank" rel="noopener" onClick={() => setOther(null)} sx={{ borderRadius: "var(--r-xs)" }}>
                  <RiLinksLine size={20} />
                  <ListItemText primary="Колёсный" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
               </MenuItem>,
               <MenuItem key="settings" component="a" href={href(streamer.id, "settings")} onClick={() => setOther(null)}>
                  <RiSettings3Line size={20} />
                  <ListItemText primary="Настройки" secondary="цвет, формы, анимации" slotProps={{ primary: { sx: { fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }} />
               </MenuItem>,
               <MenuItem key="lite" component="a" href={LEGACY_URL} onClick={() => setOther(null)} sx={{ borderRadius: "var(--r-xs)" }}>
                  <RiExternalLinkLine size={20} />
                  <ListItemText primary="Лёгкая версия сайта" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
               </MenuItem>,
               install && (
                  <MenuItem key="install" onClick={() => (setOther(null), install())} sx={{ borderRadius: "var(--r-xs)" }}>
                     <RiDownload2Line size={20} />
                     <ListItemText primary="Установить приложение" secondary="значок на рабочем столе, без вкладок браузера" slotProps={{ primary: { sx: { fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }} />
                  </MenuItem>
               ),
            ].filter(Boolean)}
         </Menu>

         {/* Выбор стримера */}
         <Menu anchorEl={switcher} open={Boolean(switcher)} onClose={() => setSwitcher(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { sx: { borderRadius: "var(--r-md)" } } }}>
            {(streamers || []).map((s) => (
               <MenuItem key={s.id} component="a" href={href(s.id)} onClick={() => setSwitcher(null)} selected={s.id === streamer.id} sx={{ minWidth: 260, borderRadius: "var(--r-xs)" }}>
                  <StreamerAvatar streamer={s} size={30} sx={{ borderRadius: "var(--r-sm)" }} />
                  <ListItemText primary={s.name} secondary={s.counts && s.counts.streams ? `${s.counts.streams.toLocaleString("ru-RU")} видео` : "скоро"} />
                  {s.id === streamer.id && <RiCheckLine size={18} />}
               </MenuItem>
            ))}
         </Menu>
      </>
   );
}

const menuHeader = { bgcolor: "transparent", lineHeight: "32px", fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted };

/*
 * Вкладки «Всё · Моё · Другие»: под выбранной — чёткая полоска цвета стримера, переезжает к новой.
 */
function Tabs({ tabs, active }) {
   const box = useRef(null);
   const [bar, setBar] = useState(null);

   useLayoutEffect(() => {
      const measure = () => {
         const el = box.current && box.current.querySelector('[aria-current="page"]');
         if (!el) return setBar(null);
         setBar({ left: el.offsetLeft + 10, width: el.offsetWidth - 20 });
      };
      measure();
      if (document.fonts) document.fonts.ready.then(measure);
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
   }, [active]);

   return (
      <Box ref={box} component="nav" aria-label="Каталог" sx={{ position: "relative", display: "flex", alignItems: "stretch", height: 1 }}>
         {tabs.map((tab) => {
            const on = tab.id === active;
            return (
               <ButtonBase
                  key={tab.id}
                  component="a"
                  href={tab.disabled ? undefined : tab.href}
                  aria-current={on ? "page" : undefined}
                  disabled={tab.disabled}
                  sx={{
                     px: 1.25,
                     font: "inherit",
                     fontSize: 22,
                     fontWeight: on ? 700 : 500,
                     letterSpacing: "0.01em",
                     color: on ? "#fff" : alpha("#fff", 0.6),
                     textShadow: "0 1px 8px rgba(0,0,0,.4)",
                     transition: "color .25s",
                     "&:hover": { color: "#fff" },
                     "&.Mui-disabled": { opacity: 0.35 },
                  }}
               >
                  {tab.label}
               </ButtonBase>
            );
         })}
         {/* <Box
            aria-hidden
            sx={{
               position: "absolute",
               bottom: 6,
               height: 3,
               borderRadius: "3px 3px 0 0",
               bgcolor: "primary.main",
               left: bar ? bar.left : 0,
               width: bar ? bar.width : 0,
               opacity: bar ? 1 : 0,
               transition: "left .3s cubic-bezier(.2,.8,.2,1), width .3s cubic-bezier(.2,.8,.2,1), opacity .2s",
            }}
         /> */}
      </Box>
   );
}

/*
 * Нижняя панель на телефоне (Material 3, но с острыми формами): под выбранным разделом — плашка цвета стримера.
 * Поиска тут нет — он один, в шапке.
 */
function BottomNav({ streamer, route, section, mainId, onMore }) {
   const inCatalog = CATALOG_PAGES.has(route.page);
   const items = [
      { id: "home", label: "Главная", icon: RiHome5Line, iconOn: RiHome5Fill, href: href(streamer.id), on: route.page === "home" },
      { id: "catalog", label: "Каталог", icon: RiMovie2Line, iconOn: RiMovie2Fill, href: catHref(mainId, { kind: "catalog" }), on: inCatalog && section !== "mine" },
      { id: "mine", label: "Моё", icon: RiBookmark3Line, iconOn: RiBookmark3Fill, href: catHref(mainId, { kind: "catalog", extra: { mode: "mine" } }), on: inCatalog && section === "mine" },
      { id: "auction", label: "АУК", icon: RiAuctionLine, iconOn: RiAuctionLine, href: href(streamer.id, "auction"), on: route.page === "auction" },
      { id: "more", label: "Ещё", icon: RiMenuLine, iconOn: RiMenuLine, onClick: onMore },
   ];
   return (
      <Box
         component="nav"
         aria-label="Разделы"
         className="mui-fixed"
         sx={{
            position: "fixed",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1100,
            height: "var(--bottom-nav-h)",
            pb: "env(safe-area-inset-bottom)",
            display: "flex",
            bgcolor: alpha("#0c0c0e", 0.94),
            backdropFilter: "blur(18px) saturate(1.4)",
            borderTop: `1px solid ${color.border}`,
         }}
      >
         {items.map((item) => {
            const Icon = item.on ? item.iconOn : item.icon;
            return (
               <ButtonBase
                  key={item.id}
                  component={item.href ? "a" : "button"}
                  href={item.href}
                  onClick={item.onClick}
                  aria-current={item.on ? "page" : undefined}
                  sx={{ flex: 1, flexDirection: "column", gap: 0.5, pt: 1.25, pb: 1, font: "inherit", color: item.on ? "#fff" : alpha("#fff", 0.6), WebkitTapHighlightColor: "transparent" }}
               >
                  <Box sx={{ position: "relative", width: 52, height: 30, display: "grid", placeItems: "center" }}>
                     <Box
                        aria-hidden
                        sx={{
                           position: "absolute",
                           inset: 0,
                           borderRadius: "var(--r-sm)",
                           bgcolor: (t) => alpha(t.palette.primary.main, 0.32),
                           transform: item.on ? "scaleX(1)" : "scaleX(0.3)",
                           opacity: item.on ? 1 : 0,
                           transition: "transform .3s cubic-bezier(.2,.8,.2,1), opacity .2s",
                        }}
                     />
                     <Icon size={22} style={{ position: "relative" }} />
                  </Box>
                  <Typography component="span" sx={{ fontSize: 12, fontWeight: item.on ? 700 : 500 }}>
                     {item.label}
                  </Typography>
               </ButtonBase>
            );
         })}
      </Box>
   );
}

/*
 * «Ещё» на телефоне — лист снизу со всеми разделами и ссылками стримера.
 */
function MoreSheet({ open, onClose, streamer, route, install }) {
   const groups = (streamer && streamer.links) || [];
   const sections = [
      { label: "Все записи стримов", icon: RiPlayCircleLine, href: catHref(streamer.id, { kind: "records" }), on: route.page === "records", dev: true },
      { label: "История просмотров", icon: RiHistoryLine, href: href(streamer.id, "history"), on: route.page === "history" },
      { label: "База — таблица каталога", icon: RiDatabase2Line, href: href(streamer.id, "base"), on: route.page === "base", dev: true },
      { label: "Оформление из Telegram", icon: RiPaletteLine, href: href(streamer.id, "decor"), on: route.page === "decor", dev: true },
      { label: "Настройки", icon: RiSettings3Line, href: href(streamer.id, "settings"), on: route.page === "settings" },
      { label: "Колёсный", icon: RiLinksLine, href: WHEEL_URL, external: true },
      { label: "Лёгкая версия сайта", icon: RiExternalLinkLine, href: LEGACY_URL },
      { label: "UI-кит", icon: RiGridLine, href: href(streamer.id, "kit"), on: route.page === "kit", dev: true },
      ...(install ? [{ label: "Установить приложение", icon: RiDownload2Line, action: install }] : []),
   ].filter((s) => DEV || !s.dev); // разделы для разработки — только при npm start
   return (
      <Drawer
         anchor="bottom"
         open={open}
         onClose={onClose}
         slotProps={{ paper: { sx: { bgcolor: color.elevated, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: "86dvh", pb: "calc(16px + env(safe-area-inset-bottom))" } } }}
      >
         <Box sx={{ width: 36, height: 4, borderRadius: "2px", bgcolor: alpha("#fff", 0.3), mx: "auto", mt: 1.25, mb: 0.5, flex: "none" }} />
         <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, px: 2, pt: 1.5, pb: 1 }}>
            <StreamerAvatar streamer={streamer} size={40} sx={{ borderRadius: "var(--r-md)" }} />
            <Box sx={{ minWidth: 0, flex: 1 }}>
               <Typography sx={{ fontFamily: font.display, fontSize: 26, textTransform: "uppercase", lineHeight: 1 }}>{streamer.site || streamer.name}</Typography>
               <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.25 }}>{streamer.fullName || streamer.name}</Typography>
            </Box>
         </Stack>
         <Box sx={{ overflowY: "auto", px: 1, pb: 2 }}>
            <Stack sx={{ gap: 0.25 }}>
               {sections.map((s) => (
                  <NavRow
                     key={s.label}
                     {...s}
                     onClick={() => {
                        if (s.action) s.action();
                        onClose();
                     }}
                  />
               ))}
            </Stack>
            {groups.map((group) => (
               <Box key={group.title} sx={{ mt: 2 }}>
                  <Typography sx={{ px: 1.5, pb: 0.75, fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted }}>{group.title}</Typography>
                  <Stack sx={{ gap: 0.25 }}>
                     {group.items.map((link) => (
                        <NavRow key={link.url + link.name} label={link.name} note={link.note} image={link.icon} href={link.url} external onClick={onClose} />
                     ))}
                  </Stack>
               </Box>
            ))}
         </Box>
      </Drawer>
   );
}

function NavRow({ label, icon: Icon, image, href: link, external, on, note, onClick, dev = false }) {
   return (
      <ButtonBase
         component="a"
         href={link}
         target={external ? "_blank" : undefined}
         rel={external ? "noopener" : undefined}
         onClick={onClick}
         aria-current={on ? "page" : undefined}
         sx={{
            justifyContent: "flex-start",
            gap: 1.75,
            minHeight: 50,
            px: 1.5,
            borderRadius: "var(--r-sm)",
            font: "inherit",
            fontSize: 16,
            fontWeight: on ? 600 : 500,
            color: on ? "#fff" : alpha("#fff", 0.86),
            bgcolor: (t) => (on ? alpha(t.palette.primary.main, 0.24) : "transparent"),
            opacity: note ? 0.55 : 1,
            "&:hover": { bgcolor: alpha("#fff", 0.06) },
            ...(dev && devMark),
         }}
      >
         {Icon ? <Icon size={22} /> : <LinkIcon icon={image} size={24} />}
         <Box component="span" sx={{ flex: 1, textAlign: "left" }}>
            {label}
            {dev && <DevBadge />}
            {note && (
               <Box component="span" sx={{ display: "block", fontSize: 12, color: color.muted }}>
                  {note}
               </Box>
            )}
         </Box>
         {external && <RiExternalLinkLine size={16} style={{ opacity: 0.4 }} />}
      </ButtonBase>
   );
}

/*
 * Логотип «ЖМИЛЕВСКИЙ.РФ» — всегда целиком, крупно, во всю высоту шапки (без переворотов на короткие слова
 * и без пустых полей вокруг).
 */
function BrandText({ text }) {
   return (
      <Typography
         component="span"
         sx={{ display: "block", fontFamily: font.display, fontSize: { xs: 26, md: 28 }, lineHeight: 0.9, letterSpacing: "1px", textTransform: "uppercase", whiteSpace: "nowrap", pt: "5px", textShadow: "0 2px 12px rgba(0,0,0,.4)" }}
      >
         {text}
      </Typography>
   );
}
