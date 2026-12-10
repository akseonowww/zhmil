/*
 * Аудиокниги внизу главной — как слайдер в lite: обложка с плашкой «Новинка»,
 * кнопка «Слушать», описание и характеристики. Листается свайпом и стрелками.
 */
import { useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { Btn, DisplayTitle, color, radius } from "../kit";
import { shared } from "../lib/shared.js";
import { RiArrowLeftSLine, RiArrowRightSLine } from "../lib/icons.js";
import { BrandIcon } from "../kit/brand.jsx";

export default function BooksCarousel({ books }) {
   const track = useRef(null);
   const [index, setIndex] = useState(0);

   const go = (next) => {
      const el = track.current;
      if (!el) return;
      const target = Math.max(0, Math.min(books.length - 1, next));
      el.scrollTo({ left: target * el.clientWidth, behavior: "smooth" });
   };

   const onScroll = () => {
      const el = track.current;
      if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
   };

   const arrow = (direction) => (
      <ButtonBase
         aria-label={direction < 0 ? "Предыдущая книга" : "Следующая книга"}
         onClick={() => go(index + direction)}
         disabled={direction < 0 ? index === 0 : index === books.length - 1}
         sx={{
            position: "absolute",
            top: "50%",
            [direction < 0 ? "left" : "right"]: 8,
            transform: "translateY(-50%)",
            zIndex: 2,
            width: 40,
            height: 64,
            color: "#fff",
            "&.Mui-disabled": { opacity: 0.2 },
            display: { xs: "none", sm: "flex" },
         }}
      >
         {direction < 0 ? <RiArrowLeftSLine size={32} /> : <RiArrowRightSLine size={32} />}
      </ButtonBase>
   );

   return (
      <Box component="section" aria-label="Аудиокниги" data-reveal sx={{ position: "relative", mt: 8, borderTop: `1px solid ${color.border}` }}>
         {arrow(-1)}
         <Box ref={track} onScroll={onScroll} sx={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}>
            {books.map((book) => (
               <Stack
                  key={book.title}
                  direction={{ xs: "column", sm: "row" }}
                  sx={{ flex: "0 0 100%", scrollSnapAlign: "start", gap: 3, px: { xs: "var(--page-pad)", md: "20vw" }, pt: 4, pb: 6 }}
               >
                  <Stack sx={{ gap: 1.5, alignItems: { xs: "stretch", sm: "flex-start" }, flex: "none" }}>
                     <Box sx={{ position: "relative", width: { xs: 1, sm: 240 }, aspectRatio: "1", borderRadius: `${radius.md}`, overflow: "hidden", bgcolor: color.cover }}>
                        <Box component="img" src={shared(book.cover)} alt={`Обложка книги «${book.title}»`} loading="lazy" sx={{ width: 1, height: 1, objectFit: "cover" }} />
                        {book.isNew && (
                           <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 0, py: "3px", bgcolor: color.red, textAlign: "center", fontSize: 10, fontWeight: 700, letterSpacing: "2px", textTransform: "uppercase" }}>
                              Новинка
                           </Box>
                        )}
                     </Box>
                     {book.url && (
                        <Btn tone="soft" href={book.url} target="_blank" rel="noopener" startIcon={<BrandIcon name="yt" size={18} />} sx={{ width: { xs: 1, sm: 240 } }}>
                           Слушать
                        </Btn>
                     )}
                  </Stack>
                  <Box sx={{ minWidth: 0 }}>
                     <DisplayTitle component="h3" size={{ xs: 32, md: 40 }} sx={{ mt: 0.5 }}>
                        {book.title}
                     </DisplayTitle>
                     <Typography sx={{ mt: 1.5, mb: 2, lineHeight: 1.6, color: alpha("#fff", 0.88) }}>{book.description}</Typography>
                     <Stack sx={{ gap: 1 }}>
                        {(book.facts || []).map(([label, value]) => (
                           <Stack key={label} direction="row" sx={{ gap: 1, fontSize: 15 }}>
                              <Box component="span" sx={{ color: color.muted }}>
                                 {label}:
                              </Box>
                              <span>{value}</span>
                           </Stack>
                        ))}
                     </Stack>
                  </Box>
               </Stack>
            ))}
         </Box>
         {arrow(1)}
         <Stack direction="row" sx={{ position: "absolute", bottom: 20, left: 0, right: 0, justifyContent: "center", gap: 1 }}>
            {books.map((book, i) => (
               <ButtonBase key={book.title} aria-label={`Книга ${i + 1}`} onClick={() => go(i)} sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: i === index ? "#fff" : alpha("#fff", 0.3), transition: "background-color .2s" }} />
            ))}
         </Stack>
      </Box>
   );
}
