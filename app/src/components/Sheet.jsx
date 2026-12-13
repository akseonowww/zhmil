/*
 * Карточка на телефоне — как отдельная страница, хотя на деле это окно поверх каталога: на весь экран,
 * без скруглений, затемнения и ручки, заезжает справа, как новая страница в Android. Сверху в карточке —
 * «←» (MediaCard), закрыть можно и жестом «назад»: потяни от левого края вправо.
 * Каталог под ней остаётся на месте — закрыл, и ты там же, где был.
 * Блок внутри (InlinePanel) видит [data-sheet] и не крутит страницу.
 */
import { useRef } from "react";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import { color } from "../kit";

const EDGE = 28; // px от левого края, откуда работает жест «назад»

export default function Sheet({ open, onClose, children, label }) {
   const paper = useRef(null);
   const drag = useRef(null);

   const onPointerDown = (e) => {
      if (e.pointerType === "mouse" || e.clientX > EDGE) return;
      paper.current = e.currentTarget.closest(".MuiDrawer-paper");
      drag.current = { x: e.clientX, y: e.clientY, dx: 0, t: performance.now(), on: false };
   };
   const onPointerMove = (e) => {
      const d = drag.current;
      if (!d || !paper.current) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      // Пошёл вертикально — это прокрутка, не жест
      if (!d.on && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
         drag.current = null;
         return;
      }
      d.dx = Math.max(0, dx);
      if (d.dx > 6) {
         d.on = true;
         paper.current.style.transition = "none";
         paper.current.style.transform = `translateX(${d.dx}px)`;
      }
   };
   const onPointerUp = () => {
      const d = drag.current;
      drag.current = null;
      if (!d || !paper.current || !d.on) return;
      const speed = d.dx / Math.max(1, performance.now() - d.t);
      paper.current.style.transition = "transform .3s cubic-bezier(.2,.8,.2,1)";
      if (d.dx > window.innerWidth * 0.33 || (d.dx > 40 && speed > 0.6)) onClose();
      else paper.current.style.transform = "";
   };

   return (
      <Drawer className="z-sheet"
         anchor="right"
         open={open}
         onClose={onClose}
         aria-label={label}
         transitionDuration={{ enter: 320, exit: 240 }}
         slotProps={{
            paper: {
               "data-sheet": "",
               sx: {
                  width: "100vw",
                  maxWidth: "100vw",
                  height: "100dvh",
                  bgcolor: color.bg,
                  backgroundImage: "none",
                  borderRadius: 0,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  boxShadow: "none",
               },
            },
            // Страница, а не окно: без затемнения позади
            backdrop: { sx: { bgcolor: "transparent", backdropFilter: "none" } },
         }}
      >
         <Box
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            sx={{
               flex: 1,
               minHeight: 0,
               overflowY: "auto",
               overscrollBehavior: "contain",
               pt: "env(safe-area-inset-top)",
               pb: "calc(24px + env(safe-area-inset-bottom))",
               // Блок внутри — без своей рамки и скруглений: страница сама карточка
               // (overflow visible — чтобы строка «← вкладки» прилипала к верху при прокрутке)
               "& [data-inline-panel]": { border: "0 !important", borderRadius: "0 !important", overflow: "visible !important" },
            }}
         >
            {children}
         </Box>
      </Drawer>
   );
}
