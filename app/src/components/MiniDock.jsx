/*
 * Мини-плеер справа внизу: видео идёт со звуком, а его прокрутили из вида — кадр переезжает в угол экрана
 * и играет дальше; вернулся к месту видео — кадр встаёт обратно (как на YouTube).
 *
 *   <MiniDock on={идёт со звуком} watch={ref блока, за которым следим} title="…" sub="…" onClose={пауза} onPip={поверх окон}
 *      onChange={(mini) => …} placeholder={…} sx={…}>
 *      <VideoPlayer … sx={{ position: "absolute", inset: 0 }} />
 *   </MiniDock>
 *
 * sx — место кадра на странице (как раньше у обёртки плеера): пока кадр в углу, место остаётся, вёрстка не прыгает;
 *   placeholder — что показать на этом месте (обложку), cover — слой поверх места всегда (не уезжает вместе с кадром).
 *   Их рисуем после кадра: React вставляет узлы перед соседями, а кадра в этот момент на месте может не быть.
 * Плеер (iframe VK/YouTube) переносим через Element.moveBefore — так он не перезагружается и не теряет место.
 * Нет moveBefore (старый браузер) — мини-плеера просто нет, всё как раньше.
 * В углу: наведи — сверху название, «Вернуться к видео» (прокрутка к нему), «Поверх окон» (плеер поверх всего, lib/pip.js)
 * и ✕ (пауза, угол закрывается до следующего раза).
 * Угол один на страницу: если кадров несколько, в нём последний ушедший из вида.
 * pinned — видео смотрят поверх окон внутри сайта (lib/pip.js): кадр переезжает в то окно (pip.screen) так же,
 * без перезагрузки, где бы ни была страница; угол в это время не нужен.
 * Сразу после открытия карточки угол не всплывает: сначала видео должно хоть раз оказаться на экране.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { reducedMotion } from "../lib/gsap.js";
import { usePip, trackNear } from "../lib/pip.js";
import { RiCloseLine, RiPictureInPictureExitLine, RiPictureInPicture2Line } from "../lib/icons.js";

export const CAN_DOCK = typeof Element !== "undefined" && typeof Element.prototype.moveBefore === "function";
const AWAY = 0.2; // видно меньше 20% кадра — в угол
const BACK = 0.45; // видно 45% — обратно на место (между ними ничего не меняется — кадр не дёргается на границе)

// Кто сейчас в углу
let owner = null;
const listeners = new Set();
const setOwner = (id) => {
   if (owner === id) return;
   owner = id;
   listeners.forEach((fn) => fn());
};
const subscribe = (fn) => {
   listeners.add(fn);
   return () => listeners.delete(fn);
};
const useOwner = () => useSyncExternalStore(subscribe, () => owner, () => null);

// Угол — один на страницу (в body). Карточка в окне (на телефоне) — угол внутри окна, иначе окно его перекроет
function hostFor(el) {
   const container = el.closest(".MuiModal-root") || document.body;
   let host = Array.from(container.children).find((c) => c.classList.contains("mini-host"));
   if (!host) {
      host = document.createElement("div");
      host.className = "mini-host";
      const screen = document.createElement("div");
      screen.className = "mini-screen";
      const bar = document.createElement("div");
      bar.className = "mini-bar";
      host.append(screen, bar);
      container.appendChild(host);
   }
   return host;
}

export default function MiniDock({ on, pinned = false, watch = null, title = "", sub = "", onClose, onPip = null, onChange, placeholder = null, cover = null, sx, children }) {
   const slot = useRef(null);
   const movable = useRef(null);
   const id = useRef(null);
   if (!id.current) id.current = Symbol("mini");
   const [away, setAway] = useState(false);
   const [seen, setSeen] = useState(false); // видео уже было на экране со звуком
   const [dismissed, setDismissed] = useState(false); // закрыли ✕ — до возвращения к видео
   const [bar, setBar] = useState(null);
   const current = useOwner();
   const pip = usePip();

   // Сколько видно блока с видео. Считаем сами по прямоугольнику (на прокрутке страницы и любых блоков внутри неё,
   // не чаще раза в кадр); IntersectionObserver только будит подсчёт — сам он внутри секций с content-visibility
   // иногда пропускает возвращение блока на экран
   useEffect(() => {
      if (!CAN_DOCK || !on) return;
      const el = (watch && watch.current) || slot.current;
      if (!el) return;
      const check = () => {
         const r = el.getBoundingClientRect();
         const w = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
         const h = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
         const ratio = r.width > 0 && r.height > 0 ? (w * h) / (r.width * r.height) : 0;
         if (ratio >= BACK) {
            setAway(false);
            setSeen(true);
            setDismissed(false);
         } else if (ratio < AWAY) setAway(true);
      };
      let frame = 0;
      const schedule = () => {
         if (!frame) frame = requestAnimationFrame(() => ((frame = 0), check()));
      };
      check();
      const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(schedule, { threshold: [0, AWAY, BACK] }) : null;
      if (observer) observer.observe(el);
      document.addEventListener("scroll", schedule, { capture: true, passive: true });
      window.addEventListener("resize", schedule);
      return () => {
         cancelAnimationFrame(frame);
         if (observer) observer.disconnect();
         document.removeEventListener("scroll", schedule, { capture: true });
         window.removeEventListener("resize", schedule);
      };
   }, [on, watch]);

   const wants = CAN_DOCK && Boolean(on) && seen && away && !dismissed;
   useEffect(() => {
      if (wants) setOwner(id.current);
      else if (owner === id.current) setOwner(null);
   }, [wants]);
   // Угол освободился, а этому кадру он ещё нужен — занимаем
   useEffect(() => {
      if (wants && current === null) setOwner(id.current);
   }, [wants, current]);
   useEffect(() => () => owner === id.current && setOwner(null), []);
   const pinHost = CAN_DOCK && pinned && pip.screen ? pip.screen : null;
   const mini = !pinHost && wants && current === id.current;
   const moved = Boolean(pinHost || mini); // кадр сейчас не на своём месте

   // Переезд кадра в угол (или в окно поверх) и обратно — до отрисовки, без мигания
   useLayoutEffect(() => {
      if (!pinHost && !mini) return;
      const node = movable.current;
      const home = slot.current;
      if (!node || !home) return;
      const host = pinHost ? null : hostFor(home);
      try {
         (pinHost || host.firstChild).moveBefore(node, null);
      } catch {
         return; // не вышло — кадр остаётся на месте
      }
      const stopNear = host ? trackNear(host) : null;
      if (host) {
         host.classList.add("on");
         setBar(host.lastChild);
      }
      return () => {
         if (stopNear) stopNear();
         if (host) {
            host.classList.remove("on");
            setBar(null);
         }
         try {
            if (home.isConnected) home.moveBefore(node, null);
            else node.remove();
         } catch {
            node.remove();
         }
      };
   }, [mini, pinHost]);

   const changed = useRef(onChange);
   changed.current = onChange;
   useEffect(() => {
      if (changed.current) changed.current(moved);
   }, [moved]);

   const back = () => {
      const el = (watch && watch.current) || slot.current;
      if (!el) return;
      window.dispatchEvent(new Event("zhmil:scroll-take")); // мягкая прокрутка колесом уступает
      el.scrollIntoView({ behavior: reducedMotion() ? "instant" : "smooth", block: "center" });
   };
   const close = () => {
      setDismissed(true);
      if (onClose) onClose();
   };

   return (
      <Box ref={slot} sx={sx}>
         <Box ref={movable} sx={{ position: "absolute", inset: 0 }}>
            {children}
         </Box>
         {moved && placeholder}
         {cover}
         {mini &&
            bar &&
            createPortal(
               <>
                  <ButtonBase onClick={back} title="Вернуться к видео" sx={{ flex: 1, minWidth: 0, display: "block", textAlign: "left", color: "#fff", borderRadius: "2px", px: 0.5, py: 0.25 }}>
                     <Box component="span" className="clamp-1" sx={{ display: "block", fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>
                        {title}
                     </Box>
                     {sub && (
                        <Box component="span" className="clamp-1 mini-sub" sx={{ display: "block", fontSize: 12, fontWeight: 500, lineHeight: 1.3, color: alpha("#fff", 0.6) }}>
                           {sub}
                        </Box>
                     )}
                  </ButtonBase>
                  <Tooltip title="Вернуться к видео">
                     <IconButton aria-label="Вернуться к видео" onClick={back} sx={miniButton}>
                        <RiPictureInPictureExitLine size={18} />
                     </IconButton>
                  </Tooltip>
                  {onPip && (
                     <Tooltip title="Поверх окон (P)">
                        <IconButton aria-label="Смотреть поверх окон" onClick={onPip} sx={miniButton}>
                           <RiPictureInPicture2Line size={18} />
                        </IconButton>
                     </Tooltip>
                  )}
                  <Tooltip title="Закрыть (пауза)">
                     <IconButton aria-label="Закрыть мини-плеер" onClick={close} sx={miniButton}>
                        <RiCloseLine size={20} />
                     </IconButton>
                  </Tooltip>
               </>,
               bar
            )}
      </Box>
   );
}

const miniButton = { width: 32, height: 32, flex: "none", color: "#fff", borderRadius: "2px", bgcolor: alpha("#000", 0.45), "&:hover": { bgcolor: alpha("#000", 0.75) } };
