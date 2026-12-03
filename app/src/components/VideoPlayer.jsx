/*
 * Плеер записи: VK Видео (iframe + VK VideoPlayer API) или YouTube (iframe API через postMessage).
 *
 * Снаружи управляется через ref: seek(секунды), mute(), unmute(), fullscreen().
 * onTime(секунды) — раз в несколько секунд, чтобы сохранить место просмотра.
 *
 * VK пишет «Видео недоступно», если открыть сайт файлом (file://) — запускай через npm run dev.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";

const VK = "https://vk.ru";
let vkApiPromise = null;

function ensureVkApi() {
   if (window.VK && window.VK.VideoPlayer) return Promise.resolve();
   if (!vkApiPromise) {
      vkApiPromise = new Promise((resolve, reject) => {
         const script = document.createElement("script");
         script.src = VK + "/js/api/videoplayer.js";
         script.async = true;
         script.onload = resolve;
         script.onerror = () => {
            vkApiPromise = null;
            reject(new Error("VK VideoPlayer API не загрузился"));
         };
         document.head.appendChild(script);
      });
   }
   return vkApiPromise;
}

// 3723 → "1h2m3s" — формат параметра t у VK
const vkTime = (s) => `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m${Math.floor(s % 60)}s`;

export function embedUrl(stream, { start = 0, autoplay = true, muted = false } = {}) {
   if (String(stream.id).startsWith("yt:")) {
      const params = new URLSearchParams({
         autoplay: autoplay ? "1" : "0",
         mute: muted ? "1" : "0",
         start: String(Math.floor(start)),
         enablejsapi: "1",
         playsinline: "1",
         rel: "0",
         origin: window.location.origin,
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

const VideoPlayer = forwardRef(function VideoPlayer({ stream, start = 0, autoplay = true, muted = false, onTime, onEnded, sx }, ref) {
   const box = useRef(null);
   const frame = useRef(null);
   const vkPlayer = useRef(null);
   const [loading, setLoading] = useState(true);
   const youtube = String(stream.id).startsWith("yt:");

   // Колбэки в ref — чтобы не пересоздавать плеер при каждом рендере родителя
   const callbacks = useRef({ onTime, onEnded });
   callbacks.current = { onTime, onEnded };

   // Адрес меняется только при смене записи; переход по таймкодам — через seek
   const startRef = useRef(start);
   startRef.current = start;
   const src = useMemo(
      () => embedUrl(stream, { start: startRef.current, autoplay, muted }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [stream.id, stream.hash]
   );

   useEffect(() => {
      setLoading(true);
      if (youtube) return listenYoutube(frame, callbacks);
      let cancelled = false;
      ensureVkApi()
         .then(() => {
            if (cancelled || !frame.current) return;
            const player = window.VK.VideoPlayer(frame.current);
            vkPlayer.current = player;
            player.on("timeupdate", (payload) => callbacks.current.onTime && callbacks.current.onTime(payload.time));
            player.on("ended", () => callbacks.current.onEnded && callbacks.current.onEnded());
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
            if (youtube) {
               ytCommand(frame, "seekTo", [seconds, true]);
               ytCommand(frame, "playVideo");
            } else if (vkPlayer.current) {
               vkPlayer.current.seek(seconds);
               vkPlayer.current.play();
            }
         },
         mute() {
            if (youtube) ytCommand(frame, "mute");
            else if (vkPlayer.current) vkPlayer.current.mute();
         },
         unmute() {
            if (youtube) ytCommand(frame, "unMute");
            else if (vkPlayer.current) vkPlayer.current.unmute();
         },
         fullscreen() {
            const el = box.current;
            if (!el) return;
            if (document.fullscreenElement) document.exitFullscreen();
            else if (el.requestFullscreen) el.requestFullscreen();
            else if (frame.current && frame.current.webkitEnterFullscreen) frame.current.webkitEnterFullscreen();
         },
      }),
      [youtube]
   );

   return (
      <Box ref={box} sx={{ position: "relative", bgcolor: "#000", overflow: "hidden", ...sx }}>
         {loading && (
            <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
               <CircularProgress size={32} />
            </Box>
         )}
         <Box
            component="iframe"
            ref={frame}
            key={src}
            src={src}
            title={stream.shortTitle || stream.title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture; screen-wake-lock"
            onLoad={() => {
               setLoading(false);
               if (youtube) ytCommand(frame, "listening", null, true);
            }}
            sx={{ position: "absolute", inset: 0, width: 1, height: 1, border: 0 }}
         />
      </Box>
   );
});

export default VideoPlayer;

// ---------- YouTube iframe API без загрузки их скрипта ----------

function ytCommand(frame, func, args, isEvent) {
   const win = frame.current && frame.current.contentWindow;
   if (!win) return;
   const message = isEvent ? { event: func, id: 1 } : { event: "command", func, args: args || [] };
   win.postMessage(JSON.stringify(message), "*");
}

function listenYoutube(frame, callbacks) {
   const onMessage = (event) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      let data = event.data;
      try {
         data = typeof data === "string" ? JSON.parse(data) : data;
      } catch {
         return;
      }
      if (data && data.event === "infoDelivery" && data.info) {
         if (typeof data.info.currentTime === "number" && callbacks.current.onTime) callbacks.current.onTime(data.info.currentTime);
         if (data.info.playerState === 0 && callbacks.current.onEnded) callbacks.current.onEnded();
      }
   };
   window.addEventListener("message", onMessage);
   return () => window.removeEventListener("message", onMessage);
}
