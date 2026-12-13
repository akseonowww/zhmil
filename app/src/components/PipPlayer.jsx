/*
 * Плеер поверх всего (как «картинка в картинке» на macOS) — что и когда открыто, решает lib/pip.js.
 * Стоит в App один раз и не зависит от страницы: по сайту можно ходить, видео играет дальше.
 *
 *   «window» — отдельное окно поверх всех программ (Document Picture-in-Picture): React рисует в него через портал,
 *     стили MUI идут в его <head> (свой кэш Emotion), стили сайта копируются при открытии.
 *   «float» — окно внутри сайта: тянется за верхнюю полосу и прилипает к ближайшему углу (анимация FLIP),
 *     размер — за уголок со стороны центра экрана (16:9, от 240 px); угол и размер запоминаются (zhmil.pip).
 *     Пока источник на странице (pip.docked), в окне стоит его же iframe (MiniDock переносит его в pip.screen) —
 *     без перезагрузки; источника нет — свой плеер с того же места.
 *
 * Внутри — оригинальный плеер VK / YouTube со своими кнопками (пауза, перемотка, качество, звук).
 * Наше — полоска сверху (видна при наведении, на телефоне всегда): название, «Вернуть на сайт», ✕.
 * У куска с концом (По) на конце видео встаёт на паузу: «Смотреть дальше» или «Вернуть на сайт».
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "./VideoPlayer.jsx";
import { usePip, closePip, reportPipTime, pipWindowClosed, setPipScreen, trackNear } from "../lib/pip.js";
import { savePosition, rememberOpened } from "../lib/store.js";
import { RiCloseLine, RiPictureInPictureExitLine, RiPlayFill } from "../lib/icons.js";

export default function PipPlayer() {
   const pip = usePip();
   if (!pip.item) return null;
   if (pip.mode === "window" && pip.win && !pip.win.closed) return <PipWindow pip={pip} />;
   return <PipFloat pip={pip} />;
}

// ---------- отдельное окно поверх всех программ ----------

function PipWindow({ pip }) {
   const { win } = pip;
   const cache = useMemo(() => createCache({ key: "zmpip", container: win.document.head }), [win]);

   useLayoutEffect(() => {
      const doc = win.document;
      if (!doc.documentElement.hasAttribute("data-pip")) {
         doc.documentElement.setAttribute("data-pip", ""); // стили копируем один раз на окно
         copyStyles(document, doc);
      }
      doc.documentElement.style.cssText = document.documentElement.style.cssText; // переменные темы
      if (document.documentElement.hasAttribute("data-mono")) doc.documentElement.setAttribute("data-mono", "");
      doc.documentElement.lang = "ru";
      Object.assign(doc.body.style, { margin: "0", background: "#000", color: "#fff", overflow: "hidden", colorScheme: "dark" });
      const onHide = () => pipWindowClosed(win);
      win.addEventListener("pagehide", onHide);
      return () => win.removeEventListener("pagehide", onHide);
   }, [win]);

   useEffect(() => {
      win.document.title = pip.item.title || "Жмилевский.РФ";
   }, [win, pip.item.title]);

   const surface = useRef(null);
   useEffect(() => trackNear(surface.current, { margin: 0 }), [win]);

   return createPortal(
      <CacheProvider value={cache}>
         <Box ref={surface} sx={{ position: "fixed", inset: 0, bgcolor: "#000" }} className="pip-surface">
            <PipContent item={pip.item} mode="window" />
         </Box>
      </CacheProvider>,
      win.document.body
   );
}

// Стили сайта в новое окно: правила всех таблиц стилей (шрифты, styles.css, CssBaseline) — одним <style>
function copyStyles(from, to) {
   const parts = [];
   for (const sheet of Array.from(from.styleSheets)) {
      try {
         parts.push(
            Array.from(sheet.cssRules)
               .map((rule) => rule.cssText)
               .join("\n")
         );
      } catch {
         // чужой файл стилей (правила не прочитать) — подключаем ссылкой
         if (sheet.href) {
            const link = to.createElement("link");
            link.rel = "stylesheet";
            link.href = sheet.href;
            to.head.appendChild(link);
         }
      }
   }
   const style = to.createElement("style");
   style.textContent = parts.join("\n");
   to.head.appendChild(style);
}

// ---------- окно внутри сайта ----------

const BOX_KEY = "zhmil.pip";
const MIN_W = 240;
const readBox = () => {
   try {
      const saved = JSON.parse(localStorage.getItem(BOX_KEY) || "{}");
      return { corner: /^[tb][lr]$/.test(saved.corner) ? saved.corner : "br", w: Number(saved.w) || 0 };
   } catch {
      return { corner: "br", w: 0 };
   }
};
const saveBox = (box) => {
   try {
      localStorage.setItem(BOX_KEY, JSON.stringify(box));
   } catch {
      // без localStorage — до перезагрузки
   }
};
const maxWidth = () => Math.max(MIN_W, Math.min(window.innerWidth * 0.7, 960));

function PipFloat({ pip }) {
   const [box, setBox] = useState(readBox);
   const [dragging, setDragging] = useState(false);
   const ref = useRef(null);
   const drag = useRef(null);
   const flip = useRef(null); // где окно было до прилипания к углу — для плавного переезда

   // Прилипло к углу — едет туда плавно из места, где отпустили
   useLayoutEffect(() => {
      const el = ref.current;
      const from = flip.current;
      flip.current = null;
      if (!el || !from) return;
      const to = el.getBoundingClientRect();
      if (Math.abs(from.left - to.left) < 1 && Math.abs(from.top - to.top) < 1) return;
      el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
   }, [box]);

   const width = box.w ? Math.min(box.w, maxWidth()) : undefined; // 0 — размер по умолчанию из CSS
   useEffect(() => trackNear(ref.current), []);

   const start = (kind) => (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (kind === "move" && e.target.closest("button")) return;
      const el = ref.current;
      if (!el) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { kind, x: e.clientX, y: e.clientY, rect: el.getBoundingClientRect(), moved: false };
      setDragging(true);
   };
   const move = (e) => {
      const d = drag.current;
      const el = ref.current;
      if (!d || !el) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      if (d.kind === "move") {
         el.style.transform = `translate(${dx}px, ${dy}px)`;
      } else {
         // Уголок со стороны центра: тянешь от угла — больше, к углу — меньше
         const sx = box.corner[1] === "r" ? -1 : 1;
         const sy = box.corner[0] === "b" ? -1 : 1;
         const grow = Math.max(sx * dx, (sy * dy * 16) / 9);
         el.style.width = Math.round(Math.max(MIN_W, Math.min(maxWidth(), d.rect.width + grow))) + "px";
      }
   };
   const end = () => {
      const d = drag.current;
      const el = ref.current;
      drag.current = null;
      setDragging(false);
      if (!d || !el) return;
      if (d.kind === "move") {
         const rect = el.getBoundingClientRect();
         const corner = (rect.top + rect.height / 2 < window.innerHeight / 2 ? "t" : "b") + (rect.left + rect.width / 2 < window.innerWidth / 2 ? "l" : "r");
         flip.current = rect;
         el.style.transform = "";
         const next = { ...box, corner };
         setBox(next);
         saveBox(next);
      } else {
         const w = Math.round(el.getBoundingClientRect().width);
         el.style.width = "";
         const next = { ...box, w };
         setBox(next);
         saveBox(next);
      }
   };
   const handlers = (kind) => ({ onPointerDown: start(kind), onPointerMove: move, onPointerUp: end, onPointerCancel: end });

   return createPortal(
      <Box ref={ref} className={`pip-float pip-${box.corner}${dragging ? " dragging" : ""}`} style={width ? { width } : undefined} role="dialog" aria-label={"Плеер поверх сайта: " + (pip.item.title || "")}>
         <PipContent item={pip.item} mode="float" docked={pip.docked} sourceEnded={pip.ended} dragHandlers={handlers("move")} />
         {/* Уголок размера — со стороны центра экрана */}
         <Box className="pip-resize" title="Потяни, чтобы изменить размер" {...handlers("resize")} />
      </Box>,
      document.body
   );
}

// ---------- место под iframe источника ----------

// Один и тот же элемент вне React: окно забирает его к себе, а закрываясь — отдаёт на «стоянку» (скрытый div в body).
// Иначе React, убирая окно, убрал бы из документа и стоящий в нём iframe источника — тот перезагрузился бы.
// Переносим через moveBefore — iframe внутри не перезагружается
let screenEl = null;
let parking = null;
function pipScreen() {
   if (!screenEl) {
      parking = document.createElement("div");
      parking.className = "pip-parking";
      parking.hidden = true;
      document.body.appendChild(parking);
      screenEl = document.createElement("div");
      screenEl.className = "pip-screen";
      parking.appendChild(screenEl);
   }
   return screenEl;
}
const place = (parent, el) => {
   try {
      parent.moveBefore(el, null);
   } catch {
      parent.appendChild(el);
   }
};

function DockScreen() {
   const holder = useRef(null);
   useLayoutEffect(() => {
      const el = pipScreen();
      place(holder.current, el);
      setPipScreen(el);
      return () => {
         setPipScreen(null);
         place(parking, el);
      };
   }, []);
   return <Box ref={holder} sx={{ position: "absolute", inset: 0, bgcolor: "#000" }} />;
}

// ---------- плеер и полоска ----------

// docked — плеера здесь нет: место (setPipScreen), куда источник переносит свой iframe
function PipContent({ item, mode, docked = false, sourceEnded = false, dragHandlers = null }) {
   const player = useRef(null);
   const [ownEnded, setEnded] = useState(false);
   const ended = docked ? sourceEnded : ownEnded; // в окне iframe источника — конец куска отслеживает он сам
   const endAt = useRef(item.end || null);
   const playerKey = item.stream.id + ":" + item.start;

   useEffect(() => {
      rememberOpened(item.stream.id);
      endAt.current = item.end || null;
      setEnded(false);
   }, [playerKey]); // eslint-disable-line react-hooks/exhaustive-deps

   const onTime = (t) => {
      reportPipTime(t);
      if (t > 5) savePosition(item.stream.id, t);
      if (endAt.current && t >= endAt.current - 0.5) {
         endAt.current = null; // второй раз на этом куске не останавливаемся
         setEnded(true);
         if (player.current) player.current.pause();
      }
   };
   const goOn = () => {
      if (docked) return item.onContinue && item.onContinue();
      setEnded(false);
      if (player.current) player.current.play();
   };

   return (
      <>
         {docked ? (
            <DockScreen />
         ) : (
            <VideoPlayer ref={player} key={playerKey} stream={item.stream} start={item.start} autoplay muted={false} onTime={onTime} sx={{ position: "absolute", inset: 0 }} />
         )}
         <Box className="pip-bar" {...(dragHandlers || {})} sx={{ cursor: dragHandlers ? "grab" : "default", touchAction: dragHandlers ? "none" : "auto" }}>
            <Box sx={{ flex: 1, minWidth: 0, px: 0.5, py: 0.25, pointerEvents: "none" }}>
               <Box className="clamp-1" sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3 }}>
                  {item.title}
               </Box>
               {item.sub && (
                  <Box className="clamp-1 pip-sub" sx={{ fontSize: 12, fontWeight: 500, lineHeight: 1.3, color: alpha("#fff", 0.6) }}>
                     {item.sub}
                  </Box>
               )}
            </Box>
            <IconButton aria-label="Вернуть на сайт" title="Вернуть на сайт" onClick={() => closePip({ back: true })} sx={barButton}>
               <RiPictureInPictureExitLine size={18} />
            </IconButton>
            {mode === "float" && (
               <IconButton aria-label="Закрыть плеер" title="Закрыть (видео встанет на паузу)" onClick={() => closePip({ back: false })} sx={barButton}>
                  <RiCloseLine size={20} />
               </IconButton>
            )}
         </Box>
         {ended && (
            <Box sx={{ position: "absolute", inset: 0, zIndex: 2, display: "grid", placeItems: "center", alignContent: "center", gap: 1, bgcolor: alpha("#000", 0.72), textAlign: "center", p: 1.5 }}>
               <Box sx={{ fontSize: 14, fontWeight: 700 }}>Кусок закончился</Box>
               <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
                  <ButtonBase onClick={goOn} sx={endButton(true)}>
                     <RiPlayFill size={18} /> Смотреть дальше
                  </ButtonBase>
                  <ButtonBase onClick={() => closePip({ back: true })} sx={endButton(false)}>
                     <RiPictureInPictureExitLine size={16} /> Вернуть на сайт
                  </ButtonBase>
               </Box>
            </Box>
         )}
      </>
   );
}

const barButton = { width: 32, height: 32, flex: "none", color: "#fff", borderRadius: "2px", bgcolor: alpha("#000", 0.45), "&:hover": { bgcolor: alpha("#000", 0.75) } };
const endButton = (main) => ({
   height: 36,
   px: 1.5,
   gap: 0.75,
   fontSize: 14,
   fontWeight: 700,
   borderRadius: "2px",
   color: main ? "#09090B" : "#fff",
   bgcolor: main ? "#fff" : alpha("#fff", 0.12),
   "&:hover": { bgcolor: main ? alpha("#fff", 0.88) : alpha("#fff", 0.2) },
});
