/*
 * Главная как в lite: картинка, ЖМИЛЕВСКИЙ.РФ, пара слов о стримере, ссылки группами,
 * аудиокниги. Плюс отсчёт до стрима (расписание из data/config.js).
 */
import { useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Column, DisplayTitle, SectionLabel, LinkRow } from "../kit";
import { NextStreamCard } from "../components/NextStream.jsx";
import { TelegramFeed, VoteCard } from "../components/HomeBlocks.jsx";
import BooksCarousel from "../components/BooksCarousel.jsx";
import { useGSAP, gsap, reducedMotion, reveal } from "../lib/gsap.js";

export default function Home({ streamer, data }) {
   const root = useRef(null);
   const blocks = streamer.blocks || {};

   useGSAP(
      () => {
         if (reducedMotion()) return;
         gsap.from("[data-hero]", { autoAlpha: 0, y: 24, stagger: 0.08, duration: 0.7 });
         reveal("[data-reveal]", { delay: 0.25, y: 16, stagger: 0.03 });
      },
      { scope: root, dependencies: [streamer.id] }
   );

   return (
      <Box ref={root} sx={{ pt: { xs: 3, md: 6 } }}>
         <Column sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2.5, textAlign: "center" }}>
            {streamer.meme && (
               <Box
                  data-hero
                  component="img"
                  src={streamer.meme.src}
                  alt={streamer.meme.alt || ""}
                  referrerPolicy="no-referrer"
                  sx={{ width: { xs: "calc(100% + 2 * var(--page-pad))", sm: 420 }, maxWidth: "none", aspectRatio: "16 / 10", objectFit: "cover", borderRadius: { xs: 0, sm: "8px" }, bgcolor: "#111" }}
               />
            )}
            <Box>
               {/* На этот заголовок прилетает логотип заставки — поэтому он без своей анимации */}
               <DisplayTitle data-home-title size={{ xs: 44, sm: 56, md: 64 }} sx={{ display: "inline-block" }}>
                  {streamer.site || streamer.name}
               </DisplayTitle>
               <Typography data-hero sx={{ mt: 1.5, fontSize: { xs: 17, md: 18 }, lineHeight: 1.5, maxWidth: 560, mx: "auto" }}>
                  <b>{streamer.fullName || streamer.name}</b> — {streamer.about}
               </Typography>
            </Box>
         </Column>

         {streamer.schedule && (
            <Box data-hero sx={{ mt: 3 }}>
               <NextStreamCard schedule={streamer.schedule} streamer={streamer} streams={data && data.streams} />
            </Box>
         )}

         {/* Ширина ссылок как в lite: 60% экрана на компьютере */}
         <Column component="nav" aria-label="Ссылки" width={{ xs: "100%", md: "calc(60vw + 2 * var(--page-pad))" }} sx={{ mt: 1 }}>
            {(streamer.links || []).map((group) => (
               <Box key={group.title} data-reveal>
                  <SectionLabel>{group.title}</SectionLabel>
                  <Stack sx={{ gap: 0.5 }}>
                     {group.items.map((link) => (
                        <LinkRow key={link.url + link.name} href={link.url} icon={link.icon} note={link.note}>
                           {link.name}
                        </LinkRow>
                     ))}
                  </Stack>
               </Box>
            ))}
         </Column>

         {blocks.telegram && (
            <Box sx={{ mt: 6 }}>
               <TelegramFeed streamer={streamer} />
            </Box>
         )}
         {blocks.vote && (
            <Box sx={{ mt: 6 }}>
               <VoteCard streamer={streamer} />
            </Box>
         )}

         {streamer.books && streamer.books.length > 0 && <BooksCarousel books={streamer.books} />}
      </Box>
   );
}
