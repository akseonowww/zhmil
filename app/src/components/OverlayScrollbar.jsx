/*
 * Прокрутка страницы поверх сайта (как в macOS / Android): системная полоса спрятана, поэтому контент
 * не сдвигается. Тонкая полоса справа появляется при прокрутке и когда подводишь мышь к правому краю;
 * под мышью становится толще — её можно тащить, а нажатие на пустое место дорожки листает туда.
 * Только для мыши: на телефоне остаётся системная (она и так поверх).
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";

const MIN_THUMB = 48;

export default function OverlayScrollbar() {
   const [fine] = useState(() => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: fine)").matches);
   const thumb = useRef(null);
   const track = useRef(null);
   const drag = useRef(null);
   const hideTimer = useRef(0);
   const [visible, setVisible] = useState(false);
   const [active, setActive] = useState(false); // наведена или тащим
   const [needed, setNeeded] = useState(false);
   const remeasure = useRef(() => {});

   useEffect(() => {
      if (!fine) return;
      const root = document.documentElement;
      root.classList.add("overlay-scroll");
      let frame = 0;

      const measure = () => {
         frame = 0;
         const view = window.innerHeight;
         const full = Math.max(root.scrollHeight, document.body.scrollHeight);
         const max = full - view;
         setNeeded(max > 4);
         if (!thumb.current || max <= 4) return;
         const size = Math.max(MIN_THUMB, (view * view) / full);
         const top = (window.scrollY / max) * (view - size);
         thumb.current.style.height = size + "px";
         thumb.current.style.transform = `translateY(${top}px)`;
      };
      const schedule = () => {
         if (!frame) frame = requestAnimationFrame(measure);
      };
      const onScroll = () => {
         schedule();
         setVisible(true);
         clearTimeout(hideTimer.current);
         hideTimer.current = setTimeout(() => setVisible(false), 1100);
      };

      remeasure.current = schedule;
      measure();
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", schedule);
      const observer = new ResizeObserver(schedule);
      observer.observe(document.body);
      return () => {
         root.classList.remove("overlay-scroll");
         window.removeEventListener("scroll", onScroll);
         window.removeEventListener("resize", schedule);
         observer.disconnect();
         cancelAnimationFrame(frame);
         clearTimeout(hideTimer.current);
      };
   }, [fine]);

   // Полоса только что появилась — поставить ползунок на место
   useEffect(() => {
      if (needed) remeasure.current();
   }, [needed]);

   if (!fine || !needed) return null;

   const ratio = () => {
      const view = window.innerHeight;
      const full = document.documentElement.scrollHeight;
      const size = thumb.current ? thumb.current.offsetHeight : MIN_THUMB;
      return (full - view) / Math.max(1, view - size);
   };

   const onThumbDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { y: e.clientY, scroll: window.scrollY, ratio: ratio() };
      setActive(true);
   };
   const onThumbMove = (e) => {
      if (!drag.current) return;
      window.scrollTo({ top: drag.current.scroll + (e.clientY - drag.current.y) * drag.current.ratio, behavior: "instant" });
   };
   const onThumbUp = () => {
      drag.current = null;
      setActive(false);
   };
   // Нажатие по дорожке — туда, куда нажал (середина ползунка — под мышью)
   const onTrackDown = (e) => {
      if (e.target !== track.current) return;
      const view = window.innerHeight;
      const size = thumb.current ? thumb.current.offsetHeight : MIN_THUMB;
      const max = document.documentElement.scrollHeight - view;
      window.scrollTo({ top: ((e.clientY - size / 2) / Math.max(1, view - size)) * max, behavior: "smooth" });
   };

   const shown = visible || active;
   return (
      <Box
         ref={track}
         aria-hidden
         onPointerDown={onTrackDown}
         onPointerEnter={() => setActive(true)}
         onPointerLeave={() => !drag.current && setActive(false)}
         sx={{ position: "fixed", top: 0, right: 0, bottom: 0, width: 16, zIndex: 1250, cursor: "default" }}
      >
         <Box
            ref={thumb}
            onPointerDown={onThumbDown}
            onPointerMove={onThumbMove}
            onPointerUp={onThumbUp}
            onPointerCancel={onThumbUp}
            sx={{
               position: "absolute",
               top: 0,
               right: active ? 3 : 4,
               width: active ? 10 : 6,
               borderRadius: "3px",
               bgcolor: active ? "rgba(255,255,255,.62)" : "rgba(255,255,255,.38)",
               boxShadow: "0 0 0 1px rgba(0,0,0,.35)",
               opacity: shown ? 1 : 0,
               transition: "opacity .35s, width .15s, right .15s, background-color .15s",
               cursor: "grab",
               "&:active": { cursor: "grabbing" },
               willChange: "transform",
            }}
         />
      </Box>
   );
}
