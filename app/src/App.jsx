/*
 * Корень приложения: тема в цветах стримера, хедер, страницы (грузятся по мере надобности),
 * карточка тайтла и поиск поверх всего.
 */
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { createAppTheme } from "./theme.js";
import { useRoute, href, navigate, closeTitle } from "./lib/router.js";
import { useStreamers, useStreamerData } from "./lib/data.js";
import Header, { LEGACY_URL } from "./components/Header.jsx";
import { Loader as PageLoader, EmptyState, StreamerAvatar, color } from "./kit";
import { ScrollTrigger } from "./lib/gsap.js";

// Каждая страница — отдельный файл сборки: на главной не грузится код каталога и плеера
const Home = lazy(() => import("./pages/Home.jsx"));
const Catalog = lazy(() => import("./pages/Catalog.jsx"));
const Records = lazy(() => import("./pages/Records.jsx"));
const Watch = lazy(() => import("./pages/Watch.jsx"));
const Auction = lazy(() => import("./pages/Auction.jsx"));
const Kit = lazy(() => import("./pages/Kit.jsx"));
const TitleDialog = lazy(() => import("./components/TitleDialog.jsx"));
const SearchDialog = lazy(() => import("./components/SearchDialog.jsx"));

const PAGES = { home: Home, catalog: Catalog, records: Records, watch: Watch, auction: Auction, kit: Kit };

export default function App() {
   const route = useRoute();
   const { data: streamers, error } = useStreamers();
   const streamer = (streamers && streamers.find((s) => s.id === route.streamer)) || null;
   const { data } = useStreamerData(streamer && streamer.id);
   const theme = useMemo(() => createAppTheme(streamer && streamer.color), [streamer && streamer.color]);
   const [searchOpen, setSearchOpen] = useState(false);

   // Пустой адрес → первый стример из списка
   useEffect(() => {
      if (streamers && streamers.length && !route.streamer) navigate(href(streamers[0].id), { replace: true });
   }, [streamers, route.streamer]);

   // Новая страница — наверх (кроме открытия карточки тайтла поверх)
   const pageKey = `${route.streamer}/${route.page}/${route.param}`;
   useEffect(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      requestAnimationFrame(() => ScrollTrigger.refresh());
   }, [pageKey]);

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

   const Page = PAGES[route.page];
   const titleKey = route.query.get("t");

   return (
      <ThemeProvider theme={theme}>
         <CssBaseline />
         <Header streamer={streamer} streamers={streamers} route={route} onSearch={() => setSearchOpen(true)} />

         <Box component="main" sx={{ pt: "var(--header-h)", pb: "var(--bottom-nav-h)", minHeight: "100dvh" }}>
            {error && <DataError error={error} />}
            {!error && !streamers && <PageLoader />}
            {streamers && route.streamer && !streamer && <UnknownStreamer streamers={streamers} />}
            {streamer && (
               <Suspense fallback={<PageLoader />}>
                  {Page ? <Page key={pageKey} streamer={streamer} streamers={streamers} data={data} route={route} /> : <EmptyState title="Такой страницы нет" />}
               </Suspense>
            )}
            {streamer && route.page !== "auction" && <Footer streamer={streamer} />}
         </Box>

         {streamer && (
            <Suspense fallback={null}>
               {titleKey && <TitleDialog titleKey={titleKey} data={data} streamer={streamer} streamers={streamers} onClose={closeTitle} />}
               {searchOpen && <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} data={data} streamer={streamer} />}
            </Suspense>
         )}
      </ThemeProvider>
   );
}

// Подвал как в lite: слева название и годы, справа Telegram; ниже — ссылки на lite и UI-кит
function Footer({ streamer }) {
   const footer = streamer.footer || {};
   return (
      <Box component="footer" sx={{ px: { xs: "var(--page-pad)", md: "20vw" }, pt: 6, pb: 3, mt: 2, color: color.muted, fontSize: 14 }}>
         <Stack direction="row" sx={{ gap: 2, justifyContent: "space-between", alignItems: "center", color: color.text, fontSize: 16 }}>
            <span>{footer.text || streamer.site || streamer.name}</span>
            {footer.link && (
               <Box component="a" href={footer.link.url} target="_blank" rel="noopener" sx={{ color: "inherit" }}>
                  {footer.link.name}
               </Box>
            )}
         </Stack>
         <Stack direction="row" sx={{ gap: 2, mt: 2, flexWrap: "wrap" }}>
            <Box component="a" href={LEGACY_URL} sx={{ color: "inherit" }}>
               Лёгкая версия
            </Box>
            <Box component="a" href={href(streamer.id, "kit")} sx={{ color: "inherit" }}>
               UI-кит
            </Box>
            {streamer.updatedAt && <span>данные от {new Date(streamer.updatedAt).toLocaleDateString("ru-RU")}</span>}
         </Stack>
      </Box>
   );
}

function UnknownStreamer({ streamers }) {
   return (
      <EmptyState title="Такого стримера нет">
         <Stack direction="row" sx={{ gap: 1, justifyContent: "center", flexWrap: "wrap", mt: 2 }}>
            {streamers.map((s) => (
               <Button key={s.id} href={href(s.id)} startIcon={<StreamerAvatar streamer={s} size={24} />}>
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
            Запусти в папке app: <code>npm run sync:offline</code> — соберутся файлы в public/data.
         </Typography>
      </EmptyState>
   );
}
