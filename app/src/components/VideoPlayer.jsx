/*
 * Плеер записи: VK Видео (iframe + VK VideoPlayer API) или YouTube (iframe API через postMessage).
 *
 * Снаружи управляется через ref: seek(секунды), play(), pause(), mute(), unmute(), fullscreen().
 * onTime(секунды) — раз в несколько секунд, чтобы сохранить место просмотра; onPlaying() — видео пошло (первый кадр).
 * clean — без обвеса плеера (для карточек: у YouTube без кнопок, вместо заставки-отсчёта — прозрачный фон).
 * start — с какой секунды: уходит в адрес (t у VK, start у YouTube), а если площадка всё равно начала с нуля —
 *   на первом кадре перематываем сами. autoplay — после загрузки ещё и жмём «play», пока видео не пойдёт.
 * muted — VK не всегда слушается muted в адресе (после нажатия на сайте браузер разрешает звук, и превью играло
 *   со звуком, а значок показывал «без звука»), поэтому глушим ещё и командой плеера и следим, чтобы не включился.
 * autoplay={false} + ref.play() позже — так включается видео после заставки «ЖМИЛЕВСКИЙ.РФ представляет».
 *
 * VK пишет «Видео недоступно», если открыть сайт файлом (file://) — запускай через npm run dev.
 * Плеер может стоять и в другом окне (плеер поверх окон, lib/pip.js): API VK грузится и слушается в том окне,
 * где лежит iframe, — иначе события плеера туда не дойдут.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";

const VK = "https://vk.ru";
const vkApiPromises = new WeakMap(); // окно → загрузка API VK в нём

// API VK в окне win (у плеера поверх окон — своё окно)
function ensureVkApi(win = window) {
   if (win.VK && win.VK.VideoPlayer) return Promise.resolve();
   if (!vkApiPromises.has(win)) {
      vkApiPromises.set(
         win,
         new Promise((resolve, reject) => {
            const script = win.document.createElement("script");
            script.src = VK + "/js/api/videoplayer.js";
            script.async = true;
            script.onload = resolve;
            script.onerror = () => {
               vkApiPromises.delete(win);
               reject(new Error("VK VideoPlayer API не загрузился"));
            };
            win.document.head.appendChild(script);
         })
      );
   }
   return vkApiPromises.get(win);
}
const windowOf = (ref) => (ref.current && ref.current.ownerDocument && ref.current.ownerDocument.defaultView) || window;

// 3723 → "1h2m3s" — формат параметра t у VK
const vkTime = (s) => `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m${Math.floor(s % 60)}s`;

export function embedUrl(stream, { start = 0, autoplay = true, muted = false, clean = false } = {}) {
   if (String(stream.id).startsWith("yt:")) {
      const params = new URLSearchParams({
         autoplay: autoplay ? "1" : "0",
         mute: muted ? "1" : "0",
         start: String(Math.floor(start)),
         enablejsapi: "1",
         playsinline: "1",
         rel: "0",
         origin: window.location.origin,
         // Чистый кадр: без кнопок, подсказок и логотипа (управление — нашими кнопками)
         ...(clean ? { controls: "0", modestbranding: "1", iv_load_policy: "3", disablekb: "1", fs: "0" } : {}),
      });
      return `https://www.youtube-nocookie.com/embed/${stream.id.slice(3)}?${params}`;
   }
   const [oid, vid] = String(stream.id).split("_");
   return (
      `${VK}/video_ext.php?oid=${oid}&id=${vid}` +
      (stream.hash ? `&hash=${stream.hash}` : "") +
      `&hd=3&js_api=1&autoplay=${autoplay ? 1 : 0}` +
      (muted ? "&muted=1" : "") +
      (start > 0 ? `&t=${vkTime(start)}` : "")
   );
}

export const watchUrl = (stream) =>
   String(stream.id).startsWith("yt:") ? `https://www.youtube.com/watch?v=${stream.id.slice(3)}` : `https://vkvideo.ru/video${stream.id}`;

const VideoPlayer = forwardRef(function VideoPlayer({ stream, start = 0, autoplay = true, muted = false, clean = false, onTime, onEnded, onPlaying, sx }, ref) {
   const box = useRef(null);
   const frame = useRef(null);
   const vkPlayer = useRef(null);
   const [loading, setLoading] = useState(true);
   const youtube = String(stream.id).startsWith("yt:");
   const started = useRef(false);
   const wantPlay = useRef(null); // play() до того, как плеер готов: пробуем, пока не пойдёт

   // Колбэки в ref — чтобы не пересоздавать плеер при каждом рендере родителя
   const callbacks = useRef({ onTime, onEnded, onPlaying });
   callbacks.current = {
      // Плеер сообщил, что звук есть, а сайт просил без звука — глушим снова
      onVolume: (isMuted) => {
         if (isMuted === false && mutedRef.current) enforceMute();
      },
      onTime: (t) => {
         if (!started.current) {
            started.current = true;
            enforceMute();
            if (wantPlay.current) clearInterval(wantPlay.current);
            wantPlay.current = null;
            if (callbacks.current.onPlaying) callbacks.current.onPlaying();
         }
         // Площадка не поняла время из адреса (VK иногда играет с нуля) — перематываем на начало куска сами
         const target = pendingSeek.current;
         if (target != null) {
            pendingSeek.current = null;
            if (t < target - 8) {
               seekTo(target);
               return;
            }
         }
         lastTime.current = t;
         if (onTime) onTime(t);
      },
      onEnded,
      onPlaying,
   };

   // Адрес меняется только при смене записи; переход по таймкодам — через seek.
   // У YouTube кнопки плеера включаются только адресом: сменили clean — перезагружаем с того же места
   const startRef = useRef(start);
   startRef.current = start;
   const lastTime = useRef(null);
   const pendingSeek = useRef(null); // куда перемотать на первом кадре, если площадка начала не с того места
   const autoplayRef = useRef(autoplay);
   autoplayRef.current = autoplay;
   const mutedRef = useRef(muted); // что хочет сайт; меняется сразу в mute()/unmute(), не дожидаясь рендера
   const mutedProp = useRef(muted);
   if (mutedProp.current !== muted) {
      mutedProp.current = muted;
      mutedRef.current = muted;
   }
   const enforceMute = () => {
      if (!mutedRef.current) return;
      if (youtube) ytCommand(frame, "mute");
      else if (vkPlayer.current) {
         try {
            vkPlayer.current.mute();
         } catch {
            // ещё не готов — повторим на первом кадре
         }
      }
   };
   const from = lastTime.current != null ? lastTime.current : startRef.current;
   const src = useMemo(
      () => embedUrl(stream, { start: from, autoplay, muted, clean }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [stream.id, stream.hash, youtube && clean]
   );
   const srcStart = useRef({ src: null, at: 0 });
   if (srcStart.current.src !== src) srcStart.current = { src, at: from };

   const seekTo = (seconds) => {
      if (youtube) {
         ytCommand(frame, "seekTo", [seconds, true]);
         ytCommand(frame, "playVideo");
      } else if (vkPlayer.current) {
         try {
            vkPlayer.current.seek(seconds);
            vkPlayer.current.play();
         } catch {
            // плеер ещё не готов
         }
      }
   };

   // Включить, пока не пойдёт: VK и YouTube не всегда слушаются autoplay в адресе — жмём «play» сами
   const kick = () => {
      const tryPlay = () => {
         if (youtube) ytCommand(frame, "playVideo");
         else if (vkPlayer.current) {
            try {
               vkPlayer.current.play();
            } catch {
               // плеер ещё не готов — следующая попытка
            }
         }
      };
      tryPlay();
      if (started.current || wantPlay.current) return;
      let tries = 0;
      wantPlay.current = setInterval(() => {
         if (started.current || ++tries > 20) {
            clearInterval(wantPlay.current);
            wantPlay.current = null;
            return;
         }
         tryPlay();
      }, 600);
   };

   useEffect(() => () => wantPlay.current && clearInterval(wantPlay.current), []);

   useEffect(() => {
      setLoading(true);
      started.current = false;
      const at = srcStart.current.at || 0;
      pendingSeek.current = at > 5 ? at : null;
      const win = windowOf(frame);
      if (youtube) return listenYoutube(frame, callbacks, win);
      let cancelled = false;
      ensureVkApi(win)
         .then(() => {
            if (cancelled || !frame.current) return;
            const player = win.VK.VideoPlayer(frame.current);
            vkPlayer.current = player;
            player.on("timeupdate", (payload) => callbacks.current.onTime && callbacks.current.onTime(payload.time));
            player.on("ended", () => callbacks.current.onEnded && callbacks.current.onEnded());
            try {
               player.on("volumechange", (payload) => callbacks.current.onVolume(payload && typeof payload.muted === "boolean" ? payload.muted : payload && payload.volume === 0));
               player.on("inited", enforceMute);
               player.on("started", enforceMute);
            } catch {
               // старая версия API без этих событий — хватит глушения на первом кадре
            }
            enforceMute();
            if (autoplayRef.current) kick();
         })
         .catch((error) => console.warn("[zhmil]", error.message));
      return () => {
         cancelled = true;
         try {
            if (vkPlayer.current) vkPlayer.current.destroy();
         } catch {
            // плеер уже убран вместе с iframe
         }
         vkPlayer.current = null;
      };
   }, [src, youtube]);

   useImperativeHandle(
      ref,
      () => ({
         seek(seconds) {
            pendingSeek.current = null;
            seekTo(seconds);
         },
         play() {
            kick();
         },
         pause() {
            if (youtube) ytCommand(frame, "pauseVideo");
            else if (vkPlayer.current) vkPlayer.current.pause();
         },
         mute() {
            mutedRef.current = true;
            if (youtube) ytCommand(frame, "mute");
            else if (vkPlayer.current) vkPlayer.current.mute();
         },
         unmute() {
            mutedRef.current = false;
            if (youtube) ytCommand(frame, "unMute");
            else if (vkPlayer.current) vkPlayer.current.unmute();
         },
         fullscreen() {
            const el = box.current;
            if (!el) return;
            const doc = el.ownerDocument;
            if (doc.fullscreenElement) doc.exitFullscreen();
            else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
            else if (frame.current && frame.current.webkitEnterFullscreen) frame.current.webkitEnterFullscreen();
         },
      }),
      [youtube]
   );

   return (
      <Box ref={box} sx={{ position: "relative", bgcolor: clean ? "transparent" : "#000", overflow: "hidden", ...sx }}>
         {loading && !clean && <FilmLeader />}
         <Box
            component="iframe"
            ref={frame}
            key={src}
            src={src}
            title={stream.shortTitle || stream.title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock"
            onLoad={() => {
               setLoading(false);
               if (youtube) {
                  ytCommand(frame, "listening", null, true);
                  enforceMute();
                  if (autoplayRef.current) kick();
               }
            }}
            sx={{ position: "absolute", inset: 0, width: 1, height: 1, border: 0 }}
         />
      </Box>
   );
});

export default VideoPlayer;

/*
 * Пока плеер грузится — отсчёт как в начале киноплёнки: круг, бегущий сектор и цифры 3 · 2 · 1.
 */
function FilmLeader() {
   const [n, setN] = useState(3);
   useEffect(() => {
      const timer = setInterval(() => setN((x) => (x <= 1 ? 3 : x - 1)), 1000);
      return () => clearInterval(timer);
   }, []);
   return (
      <Box aria-label="Загружаю" role="status" sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", bgcolor: "#0b0b0b", overflow: "hidden" }}>
         {/* Перекрестие */}
         <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: "50%", height: "1px", bgcolor: "rgba(255,255,255,.12)" }} />
         <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: "1px", bgcolor: "rgba(255,255,255,.12)" }} />
         <Box
            sx={{
               position: "relative",
               width: "min(34%, 180px)",
               aspectRatio: "1",
               borderRadius: "50%",
               border: "2px solid rgba(255,255,255,.55)",
               boxShadow: "inset 0 0 0 10px #0b0b0b, inset 0 0 0 12px rgba(255,255,255,.35)",
               display: "grid",
               placeItems: "center",
               overflow: "hidden",
               // Бегущий луч: светлый сектор, который крутится раз в секунду
               "&::before": {
                  content: '""',
                  position: "absolute",
                  inset: 0,
                  background: "conic-gradient(from 0deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,.22) 300deg, rgba(255,255,255,.5) 359deg, rgba(255,255,255,0) 360deg)",
                  animation: "leader-sweep 1s linear infinite",
               },
               "@keyframes leader-sweep": { to: { transform: "rotate(360deg)" } },
            }}
         >
            <Box component="span" key={n} sx={{ position: "relative", fontFamily: '"Sexsmith", serif', fontSize: "clamp(40px, 9vw, 96px)", lineHeight: 1, color: "#fff", animation: "leader-n .3s ease both", "@keyframes leader-n": { from: { opacity: 0, transform: "scale(1.3)" } } }}>
               {n}
            </Box>
         </Box>
      </Box>
   );
}

// ---------- YouTube iframe API без загрузки их скрипта ----------

function ytCommand(frame, func, args, isEvent) {
   const win = frame.current && frame.current.contentWindow;
   if (!win) return;
   const message = isEvent ? { event: func, id: 1 } : { event: "command", func, args: args || [] };
   win.postMessage(JSON.stringify(message), "*");
}

function listenYoutube(frame, callbacks, win = window) {
   let last = null; // время идёт вперёд — значит, играет (первое сообщение приходит и на паузе)
   const onMessage = (event) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      let data = event.data;
      try {
         data = typeof data === "string" ? JSON.parse(data) : data;
      } catch {
         return;
      }
      if (data && data.event === "infoDelivery" && data.info) {
         const t = data.info.currentTime;
         if (typeof t === "number") {
            if (last !== null && t > last && callbacks.current.onTime) callbacks.current.onTime(t);
            last = t;
         }
         if (data.info.playerState === 0 && callbacks.current.onEnded) callbacks.current.onEnded();
         if (typeof data.info.muted === "boolean" && callbacks.current.onVolume) callbacks.current.onVolume(data.info.muted);
      }
   };
   win.addEventListener("message", onMessage);
   return () => win.removeEventListener("message", onMessage);
}
