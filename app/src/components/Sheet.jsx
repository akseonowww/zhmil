/*
 * Лист снизу, как в Android (Material 3 bottom sheet): на телефоне в нём открываются фильмы и записи
 * вместо блока под рядом. Ручка сверху — потяни вниз, чтобы закрыть (или смахни лист вниз, когда он
 * прокручен до верха). Блок внутри (InlinePanel) видит [data-sheet] и не крутит страницу.
 */
import { useRef } from "react";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import { alpha } from "@mui/material/styles";

export default function Sheet({ open, onClose, children, label }) {
   const paper = useRef(null);
   const scroller = useRef(null);
   const drag = useRef(null);

   const onPointerDown = (e) => {
      // Тянуть можно за ручку или за лист, если он прокручен до самого верха
      const fromHandle = e.target.closest && e.target.closest("[data-sheet-handle]");
      if (!fromHandle && scroller.current && scroller.current.scrollTop > 0) return;
      if (e.pointerType === "mouse" && !fromHandle) return;
      paper.current = e.currentTarget.closest(".MuiDrawer-paper");
      drag.current = { y: e.clientY, dy: 0, t: performance.now(), fromHandle: Boolean(fromHandle) };
   };
   const onPointerMove = (e) => {
      const d = drag.current;
      if (!d || !paper.current) return;
      d.dy = Math.max(0, e.clientY - d.y);
      if (d.dy > 6) {
         paper.current.style.transition = "none";
         paper.current.style.transform = `translateY(${d.dy}px)`;
      }
   };
   const onPointerUp = () => {
      const d = drag.current;
      drag.current = null;
      if (!d || !paper.current) return;
      const speed = d.dy / Math.max(1, performance.now() - d.t);
      paper.current.style.transition = "transform .3s cubic-bezier(.2,.8,.2,1)";
      if (d.dy > 140 || (d.dy > 40 && speed > 0.6)) onClose();
      else paper.current.style.transform = "";
   };

   return (
      <Drawer
         anchor="bottom"
         open={open}
         onClose={onClose}
         aria-label={label}
         slotProps={{
            paper: {
               "data-sheet": "",
               sx: {
                  height: "calc(100dvh - 28px)",
                  bgcolor: "#000",
                  borderTopLeftRadius: 12,
                  borderTopRightRadius: 12,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  borderTop: `1px solid ${alpha("#fff", 0.1)}`,
               },
            },
            backdrop: { sx: { bgcolor: alpha("#000", 0.7), backdropFilter: "blur(3px)" } },
         }}
      >
         <Box onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1, touchAction: "pan-y" }}>
            <Box data-sheet-handle sx={{ flex: "none", py: 1.25, display: "grid", placeItems: "center", cursor: "grab", touchAction: "none" }}>
               <Box sx={{ width: 36, height: 4, borderRadius: 2, bgcolor: alpha("#fff", 0.35) }} />
            </Box>
            <Box
               ref={scroller}
               sx={{
                  flex: 1,
                  minHeight: 0,
                  overflowY: "auto",
                  overscrollBehavior: "contain",
                  pb: "calc(24px + env(safe-area-inset-bottom))",
                  // Блок внутри листа — без своей рамки и скруглений: лист сам карточка
                  "& [data-inline-panel]": { border: "0 !important", borderRadius: "0 !important" },
               }}
            >
               {children}
            </Box>
         </Box>
      </Drawer>
   );
}
