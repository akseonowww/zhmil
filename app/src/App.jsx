/*
 * Корень приложения: тема в цветах стримера, хедер, страницы (грузятся по мере надобности), поиск.
 * Адреса — обычные пути (/app/cat/@Жмиль/707636, схема в lib/router.js и lite/js/links.js).
 * Ссылки внутри app открываются без перезагрузки страницы; старые #/zhmil/… перекидываются на новые.
 * Карточки тайтлов и записей открываются блоком под рядом в каталоге (pages/Catalog.jsx), не поверх страницы.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { CacheProvider } from "@emotion/react";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { createAppTheme } from "./theme.js";
import { useRoute, href, navigate, setStreamers, APP } from "./lib/router.js";
import { useStreamers, useScopeData, usePlaylists, useJson } from "./lib/data.js";
import CatLinks from "./lib/links.js";
import { formatDate, isoDay } from "./lib/format.js";
import { loadReactions } from "./lib/reactions.js";
import { setMono, monoEmotionCache, normalEmotionCache } from "./lib/mono.js";
import Header, { LEGACY_URL } from "./components/Header.jsx";
import OverlayScrollbar from "./components/OverlayScrollbar.jsx";
import { Loader as PageLoader, EmptyState, StreamerAvatar, color } from "./kit";
import { gsap, ScrollTrigger, reducedMotion } from "./lib/gsap.js";
import { useStore, KEYS } from "./lib/store.js";
import { DEV, DevBadge, devMark, devOnly, pageAllowed } from "./lib/dev.js";
import ExternalGuard from "./components/ExternalGuard.jsx";
import { startSmoothScroll } from "./lib/smooth.js";
import { setSiteData } from "./lib/watching.js";
import { usePip } from "./lib/pip.js";

// Каждая страница — отдельный файл сборки: на главной не грузится код каталога и плеера
const Home = lazy(() => import("./pages/Home.jsx"));
const Catalog = lazy(() => import("./pages/Catalog.jsx"));
const Records = lazy(() => import("./pages/Records.jsx"));
const Watch = lazy(() => import("./pages/Watch.jsx"));
const Auction = lazy(() => import("./pages/Auction.jsx"));
const Kit = lazy(() => import("./pages/Kit.jsx"));
const History = lazy(() => import("./pages/History.jsx"));
const Chronology = lazy(() => import("./pages/Chronology.jsx"));
const Franchise = lazy(() => import("./pages/Franchise.jsx"));
const Base = lazy(() => import("./pages/Base.jsx"));
const Settings = lazy(() => import("./pages/Settings.jsx"));
const Decor = lazy(() => import("./pages/Decor.jsx"));
const SearchDialog = lazy(() => import("./components/SearchDialog.jsx"));
// Плеер поверх окон (lib/pip.js) — один на сайт, не зависит от страницы; код грузится, когда его впервые открыли
const PipPlayer = lazy(() => import("./components/PipPlayer.jsx"));
function PipSlot() {
   const pip = usePip();
   return pip.item ? (
      <Suspense fallback={null}>
         <PipPlayer />
      </Suspense>
   ) : null;
}

// UI-кит, «Все записи», База и менеджер оформления — только в разработке (lib/dev.js): на сайте в интернете их нет
const PAGES = { home: Home, catalog: Catalog, records: Records, watch: Watch, auction: Auction, kit: Kit, history: History, chrono: Chronology, franchise: Franchise, base: Base, settings: Settings, decor: Decor };
// Страницы, которым для первого показа нужны записи и каталог — заставка ждёт и их
const NEEDS_DATA = new Set(["catalog", "records", "watch", "history", "chrono", "franchise"]);
// Как страница называется в строке «что грузится» на заставке и в загрузке страницы
const PAGE_NAMES = { home: "главная", catalog: "каталог", records: "все записи", watch: "просмотр", auction: "аукцион", kit: "UI-кит", history: "история", chrono: "хронология", franchise: "франшиза", base: "база", settings: "настройки", decor: "оформление" };

/*
 * Заставка из index.html держится, пока первая страница не готова: код страницы, данные, шрифты
 * и картинки первого экрана. Все анимации GSAP на это время на паузе — блоки страницы появляются
 * своей анимацией уже после заставки. На главной логотип заставки перелетает точно на место заголовка.
 */
const splashOn = typeof document !== "undefined" && document.getElementById("splash");
if (splashOn) gsap.globalTimeline.pause();
let splashDone = false;

function hideSplash() {
   if (splashDone) return;
   splashDone = true;
   const splash = document.getElementById("splash");
   const finish = () => {
      gsap.globalTimeline.resume();
      if (splash) splash.remove();
   };
   if (!splash) return finish();
   const logo = splash.querySelector(".splash__logo");
   const target = document.querySelector("[data-home-title]");
   gsap.globalTimeline.resume();
   if (logo && target && !reducedMotion()) {
      // Перелёт логотипа на место заголовка главной
      const from = logo.getBoundingClientRect();
      const to = target.getBoundingClientRect();
      const scale = to.width / Math.max(1, from.width);
      target.style.opacity = "0";
      logo.classList.add("is-flying");
      logo.style.transform = `translate(${to.left + to.width / 2 - (from.left + from.width / 2)}px, ${to.top + to.height / 2 - (from.top + from.height / 2)}px) scale(${scale})`;
      splash.classList.add("is-leaving");
      setTimeout(() => {
         target.style.opacity = "";
         finish();
      }, 780);
   } else {
      splash.classList.add("is-done");
      setTimeout(finish, 520);
   }
}
setTimeout(hideSplash, 9000); // что-то зависло — всё равно показываем сайт

// Строка под полоской заставки: что сейчас грузится
function setSplashStatus(text) {
   const line = !splashDone && document.querySelector("[data-splash-status]");
   if (line) line.textContent = text;
}

// Пока этот компонент на экране — на заставке написано, что грузится
function SplashStatus({ text }) {
   useEffect(() => setSplashStatus(text), [text]);
   return null;
}

// Ждём шрифты и картинки первого экрана (не дольше 5 секунд). Узоры из Telegram (kit/decor.jsx) не ждём —
// их картинки грузятся лениво и могут стоять за краем ряда
function waitForAssets() {
   const images = [...document.querySelectorAll("main img")].filter((img) => !img.complete && img.getBoundingClientRect().top < window.innerHeight && !img.closest("[data-decor]"));
   const loaded = images.map(
      (img) =>
         new Promise((done) => {
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
         })
   );
   return Promise.race([Promise.all([document.fonts ? document.fonts.ready : null, ...loaded]), new Promise((done) => setTimeout(done, 5000))]);
}

// Рисуется после страницы (когда её код загрузился) — значит, можно ждать картинки и убирать заставку
function Ready({ when }) {
   useEffect(() => {
      if (!when || splashDone) return;
      let alive = true;
      setSplashStatus("Шрифты и картинки…");
      // Кадр — чтобы React успел вставить картинки страницы
      const timer = setTimeout(() => waitForAssets().then(() => alive && hideSplash()), 60);
      return () => {
         alive = false;
         clearTimeout(timer);
      };
   }, [when]);
   return null;
}

export default function App() {
   const { data: streamers, error } = useStreamers();
   // Роутер узнаёт ники стримеров (@Жмиль → zhmil) до первого разбора адреса
   if (streamers) setStreamers(streamers);
   // Кто на что реагировал (аватары на обложках) — каталоги всех стримеров, когда браузер свободен
   useEffect(() => {
      if (!streamers) return;
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
      const cancel = window.cancelIdleCallback || clearTimeout;
      const id = idle(() => loadReactions(streamers));
      return () => cancel(id);
   }, [streamers]);
   const route = useRoute();
   const { playlists } = usePlaylists();
   const { data: playlistsFile } = useJson("playlists.json");

   // /app/cat — все стримеры: тема и шапка — первого; каталог — всех вместе
   const fallback = streamers && streamers[0];
   const streamer = streamers ? streamers.find((s) => s.id === route.streamer) || (route.unknown ? null : fallback) || null : null;
   const scopeIds = !streamers ? [] : route.cat && route.all ? streamers.map((s) => s.id) : streamer ? [streamer.id] : [];
   const { data } = useScopeData(scopeIds);
   // Цифры сайта для заставки «Вы смотрите это на…» (lib/watching.js)
   useEffect(() => setSiteData(data), [data]);
   // Тема Material 3: цвет стримера (или свой из настроек) → все цвета, формы и движение (lib/m3.js)
   const prefs = useStore(KEYS.prefs);
   const themeKey = [streamer && streamer.color, prefs.seed, prefs.palette, prefs.contrast, prefs.surface, prefs.shape].join("|");
   // eslint-disable-next-line react-hooks/exhaustive-deps
   const theme = useMemo(() => createAppTheme(streamer && streamer.color, prefs), [themeKey]);
   // Чёрно-белая палитра: стили всех компонентов идут через кэш, который делает цвета серыми (lib/mono.js)
   const mono = prefs.palette === "mono";
   setMono(mono);
   const [searchOpen, setSearchOpen] = useState(false);

   // Старые адреса #/zhmil/catalog?tag=Дудь, #/zhmil/watch/<id>?at=90 → новые (когда известны стримеры и плейлисты)
   useEffect(() => {
      if (!streamers || !playlistsFile || !window.location.hash.startsWith("#/")) return;
      const next = CatLinks.fromAppHash(window.location.hash, { streamers, playlists, base: APP });
      navigate(next || APP + "/", { replace: true });
   }, [streamers, playlistsFile, playlists]);

   // /app/cat/@zhmil → /app/cat/@Жмиль
   useEffect(() => {
      if (!streamer || !route.nick || route.all) return;
      const canonical = CatLinks.nickOf(streamer);
      if (canonical && canonical !== route.nick) {
         const path = decodeURI(window.location.pathname).replace("/@" + route.nick, "/@" + canonical);
         navigate(path + window.location.search, { replace: true, state: window.history.state });
      }
   }, [streamer, route.nick, route.all]);

   // Ссылки внутри app — без перезагрузки страницы
   useEffect(() => {
      const onClick = (event) => {
         if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
         const link = event.target.closest && event.target.closest("a[href]");
         if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
         const url = new URL(link.href, window.location.href);
         if (url.origin !== window.location.origin) return;
         if (!(url.pathname === APP || url.pathname.startsWith(APP + "/"))) return;
         if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return; // файлы: картинки, json
         event.preventDefault();
         // Записи открываются блоком в каталоге — так же, как фильмы (страница записи — только по кнопке «Страница записи»)
         const route = CatLinks.parse(url.pathname, url.search, APP + "/cat");
         navigate(url.pathname + url.search + url.hash, route && route.kind === "stream" && !link.hasAttribute("data-page") ? { state: { view: "catalog" } } : undefined);
      };
      document.addEventListener("click", onClick);
      return () => document.removeEventListener("click", onClick);
   }, []);

   // Новая страница — наверх (блоки и фильтры в каталоге — нет: запись, открытая блоком, тоже не новая страница,
   // иначе каталог пересоздаётся и пропадает плавное раскрытие карточки)
   const backNav = useRef(false); // перешли кнопкой «Назад»/«Вперёд» браузера
   const pageKey = `${route.streamer}/${route.all}/${route.page}/${route.page === "catalog" ? "" : route.param}`;
   useEffect(() => {
      if (backNav.current) return; // «Назад» — место восстановит эффект ниже
      window.scrollTo({ top: 0, behavior: "instant" });
      requestAnimationFrame(() => ScrollTrigger.refresh());
   }, [pageKey]);

   // «Назад» / «Вперёд» — на то же место страницы, где был (жанр → назад в каталог — туда, где листал)
   const scrollMemo = useRef(new Map());
   const urlKey = window.location.pathname + window.location.search;
   useEffect(() => {
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
      const onPop = () => (backNav.current = true);
      window.addEventListener("popstate", onPop, true);
      return () => window.removeEventListener("popstate", onPop, true);
   }, []);
   useEffect(() => {
      const memo = scrollMemo.current;
      let frame = 0;
      const onScroll = () => {
         if (frame) return;
         frame = requestAnimationFrame(() => {
            frame = 0;
            memo.set(urlKey, window.scrollY);
         });
      };
      if (backNav.current) {
         backNav.current = false;
         const y = memo.get(urlKey) || 0;
         // Страница дорисовывается не сразу — пробуем, пока она не станет достаточно высокой (до 1,5 с)
         let tries = 0;
         const restore = () => {
            window.scrollTo({ top: y, behavior: "instant" });
            if (Math.abs(window.scrollY - y) > 2 && tries++ < 30) setTimeout(restore, 50);
            else ScrollTrigger.refresh();
         };
         requestAnimationFrame(restore);
      }
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => {
         window.removeEventListener("scroll", onScroll);
         cancelAnimationFrame(frame);
      };
   }, [urlKey]);

   // Мягкая прокрутка колёсиком (выключается в настройках)
   useEffect(() => (prefs.smoothScroll === false ? undefined : startSmoothScroll()), [prefs.smoothScroll]);

   // «/» или Ctrl+K — поиск
   useEffect(() => {
      const onKey = (event) => {
         const typing = /input|textarea|select/i.test(event.target.tagName) || event.target.isContentEditable;
         if ((event.key === "/" && !typing) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k")) {
            event.preventDefault();
            setSearchOpen(true);
         }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, []);

   const Page = pageAllowed(route.page) ? PAGES[route.page] : null;
   const pageName = PAGE_NAMES[route.page] || "страница";
   const waitingData = Boolean(streamer) && NEEDS_DATA.has(route.page) && !data;

   return (
      <CacheProvider value={mono ? monoEmotionCache() : normalEmotionCache()}>
      <ThemeProvider theme={theme}>
         <CssBaseline />
         {prefs.overlayScroll !== false && <OverlayScrollbar />}
         <ExternalGuard />
         <PipSlot />
         <Header streamer={streamer} streamers={streamers} route={route} data={data} playlists={playlists} onSearch={() => setSearchOpen(true)} />

         {/* Подвал всегда внизу: main — колонка на всю высоту, страница растягивается, подвал прижат к низу */}
         <Box component="main" sx={{ pt: "var(--header-h)", pb: "var(--bottom-nav-h)", minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
            {error && <DataError error={error} />}
            {error && <Ready when />}
            {!error && !streamers && (
               <>
                  <PageLoader label="Загружаю список стримеров…" />
                  <SplashStatus text="Список стримеров…" />
               </>
            )}
            {streamers && route.unknown && <UnknownStreamer streamers={streamers} />}
            {streamers && route.unknown && <Ready when />}
            {streamer && (
               <Suspense
                  fallback={
                     <>
                        <PageLoader label={`Загружаю: ${pageName}…`} />
                        <SplashStatus text={`Код страницы: ${pageName}…`} />
                     </>
                  }
               >
                  {/* Каждая новая страница появляется мягко (класс page-in в styles.css) */}
                  <Box key={pageKey} className={`page-in z-page z-page--${route.page || "home"}`} sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", "& > *": { flexShrink: 0 } }}>
                     {Page && devOnly(route.page) && <DevPageNote />}
                     {Page ? (
                        <Page key={pageKey} streamer={streamer} streamers={streamers} data={data} route={route} scope={route.cat && route.all ? "" : streamer.id} playlists={playlists} />
                     ) : (
                        <EmptyState title="Такой страницы нет" />
                     )}
                  </Box>
                  {waitingData && <SplashStatus text={`Каталог и записи: ${streamer.name}…`} />}
                  <Ready when={!waitingData} />
               </Suspense>
            )}
            {streamer && route.page !== "auction" && <Footer streamer={streamer} />}
         </Box>

         {streamer && (
            <Suspense fallback={null}>
               {searchOpen && <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} data={data} streamer={streamer} scope={route.cat && route.all ? "" : streamer.id} />}
            </Suspense>
         )}
      </ThemeProvider>
      </CacheProvider>
   );
}

// Подвал как в lite: слева название и годы, справа Telegram; ниже — ссылки на lite и UI-кит
function Footer({ streamer }) {
   const footer = streamer.footer || {};
   return (
      <Box component="footer" className="z-footer" sx={{ px: { xs: "var(--page-pad)", md: "20vw" }, pt: 6, pb: 3, mt: "auto", color: color.muted, fontSize: 14 }}>
         <Stack direction="row" sx={{ gap: 2, justifyContent: "space-between", alignItems: "center", color: color.text, fontSize: 16 }}>
            <span>{footer.text || streamer.site || streamer.name}</span>
            {footer.link && (
               <Box component="a" href={footer.link.url} target="_blank" rel="noopener" sx={{ color: "inherit" }}>
                  {footer.link.name}
               </Box>
            )}
         </Stack>
         {footer.credits && footer.credits.length > 0 && (
            <Stack direction="row" sx={{ gap: { xs: 1, sm: 3 }, mt: 1.5, flexWrap: "wrap", color: color.textSoft }}>
               {footer.credits.map((c) => (
                  <span key={c.role + c.name}>
                     <Box component="span" sx={{ color: color.muted }}>
                        {c.role}:
                     </Box>{" "}
                     {c.name}
                  </span>
               ))}
            </Stack>
         )}
         <Stack direction="row" sx={{ gap: 2, mt: 2, flexWrap: "wrap" }}>
            <Box component="a" href={LEGACY_URL} sx={{ color: "inherit" }}>
               Лёгкая версия
            </Box>
            {DEV && (
               <Box component="a" href={href(streamer.id, "kit")} sx={{ color: "inherit", ...devMark, px: 0.5 }}>
                  UI-кит
                  <DevBadge />
               </Box>
            )}
            <Box component="a" href={href(streamer.id, "settings")} sx={{ color: "inherit" }}>
               Настройки
            </Box>
            {streamer.updatedAt && <span>данные от {formatDate(isoDay(streamer.updatedAt))}</span>}
         </Stack>
      </Box>
   );
}

// Полоска над страницей только для разработки — чтобы не забыть, что на сайте её не будет
function DevPageNote() {
   return (
      <Box sx={{ mx: "var(--page-pad)", mt: 1.5, mb: 0.5, px: 1.5, py: 1, ...devMark, display: "flex", alignItems: "center", gap: 1, fontSize: 13, color: "#ffc24d" }}>
         <DevBadge sx={{ marginLeft: 0 }} />
         Эта страница только для разработки (npm start) — на сайте в интернете её нет.
      </Box>
   );
}

function UnknownStreamer({ streamers }) {
   return (
      <EmptyState title="Такого стримера нет">
         <Stack direction="row" sx={{ gap: 1, justifyContent: "center", flexWrap: "wrap", mt: 2 }}>
            {streamers.map((s) => (
               <Button key={s.id} href={href(s.id, "catalog")} startIcon={<StreamerAvatar streamer={s} size={24} />}>
                  {s.name}
               </Button>
            ))}
         </Stack>
      </EmptyState>
   );
}

function DataError({ error }) {
   return (
      <EmptyState title="Данные не загрузились">
         <Typography sx={{ mb: 1 }}>{String(error.message || error)}</Typography>
         <Typography sx={{ fontSize: 14 }}>
            Запусти в корне репозитория: <code>npm start</code> — он сам соберёт файлы в app/public/data.
         </Typography>
      </EmptyState>
   );
}
