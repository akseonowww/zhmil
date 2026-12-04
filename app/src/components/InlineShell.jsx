/*
 * Общий вид блока «под рядом» — одинаковый у фильмов, сериалов, игр и записей стримов (как на макете):
 *   слева — название, оценки, описание и кнопки; справа — видео на всю высоту блока (16:9, прижато к правому краю).
 *   Сначала 5 секунд картинка, потом видео само включается без звука. Плеер нажимается — это обычный плеер.
 *   «На весь экран» — весь блок: видео целиком, слева вверху постер, название и что играет.
 *
 *   const v = useInlineVideo({ root, first, positions, mobile });
 *   v.video / v.muted / v.full / v.player, v.startVideo(stream, start, episode, { sound }), v.toggleSound(), v.toggleFullscreen(), v.watch()
 *   <MediaFrame v={v} image="…" mobile={mobile} />
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "./VideoPlayer.jsx";
import { savePosition, rememberOpened } from "../lib/store.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiFullscreenExitLine } from "../lib/icons.js";

export const POSTER_SECONDS = 5; // столько показываем картинку, потом включается видео (без звука)
export const TOP_BAR = 72; // высота верхней полосы с вкладками (компьютер)

// first: { stream, start, episode } — что включать само (первая серия, запись с сохранённого места)
export function useInlineVideo({ root, first, positions, mobile }) {
   const player = useRef(null);
   const [video, setVideo] = useState(null); // { stream, start, muted, episode }
   const [muted, setMuted] = useState(true);
   const [full, setFull] = useState(false);

   const startAt = (stream, start) => {
      if (start != null) return start;
      const saved = positions[stream.id] || 0;
      return saved > 30 && (!stream.duration || saved < stream.duration - 60) ? saved : 0;
   };

   const startVideo = (stream, start = null, episode = null, { sound = true } = {}) => {
      if (!stream) return;
      setVideo({ stream, start: startAt(stream, start), muted: !sound, episode });
      setMuted(!sound);
      if (sound) rememberOpened(stream.id);
   };

   // Через 5 секунд картинка сменяется видео без звука (если ничего не включили раньше)
   useEffect(() => {
      if (!first || reducedMotion()) return;
      const timer = setTimeout(() => setVideo((current) => current || { stream: first.stream, start: startAt(first.stream, first.start), muted: true, episode: first.episode || null }), POSTER_SECONDS * 1000);
      return () => clearTimeout(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);

   useEffect(() => {
      const onChange = () => setFull(document.fullscreenElement === root.current);
      document.addEventListener("fullscreenchange", onChange);
      return () => document.removeEventListener("fullscreenchange", onChange);
   }, [root]);

   const toggleFullscreen = () => {
      const el = root.current;
      if (!el) return;
      if (document.fullscreenElement) document.exitFullscreen();
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => player.current && player.current.fullscreen());
      else if (player.current) player.current.fullscreen();
   };

   const toggleSound = () => {
      if (!video) return first && startVideo(first.stream, first.start, first.episode, { sound: true });
      if (!player.current) return;
      if (muted) player.current.unmute();
      else player.current.mute();
      setMuted(!muted);
      if (muted) rememberOpened(video.stream.id);
   };

   // «Смотреть» — со звуком и на весь экран (на телефоне — просто со звуком)
   const watch = () => {
      if (!first && !video) return;
      if (video) {
         if (muted && player.current) {
            player.current.unmute();
            setMuted(false);
         }
         rememberOpened(video.stream.id);
      } else startVideo(first.stream, first.start, first.episode, { sound: true });
      if (!mobile) toggleFullscreen();
   };

   const fullscreen = () => {
      if (!video && first) startVideo(first.stream, first.start, first.episode, { sound: false });
      toggleFullscreen();
   };

   return { player, video, muted: muted || !video, full, startVideo, toggleSound, toggleFullscreen, fullscreen, watch };
}

/*
 * Картинка → видео. На компьютере — справа на всю высоту под верхней полосой, 16:9, прижато вправо,
 * левый край мягко уходит в чёрное. На весь экран — на весь экран. На телефоне — полоса 16:9 сверху.
 */
export function MediaFrame({ v, image, mobile }) {
   const { video, full, player } = v;
   const desktop = !mobile && !full;
   return (
      <Box
         sx={
            mobile
               ? { position: "relative", aspectRatio: "16 / 9", width: 1, bgcolor: "#000", overflow: "hidden" }
               : {
                    position: "absolute",
                    top: full ? 0 : TOP_BAR,
                    right: 0,
                    bottom: 0,
                    height: full ? 1 : `calc(100% - ${TOP_BAR}px)`,
                    aspectRatio: full ? "auto" : "16 / 9",
                    width: full ? 1 : "auto",
                    maxWidth: full ? "100%" : "66%",
                    bgcolor: "#000",
                    overflow: "hidden",
                    borderTopLeftRadius: full ? 0 : 12,
                 }
         }
      >
         {image && (
            <Box
               component="img"
               src={image}
               alt=""
               referrerPolicy="no-referrer"
               sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", transform: video ? "scale(1.04)" : "none", transition: "transform 6s ease" }}
            />
         )}
         {video && (
            <Box sx={{ position: "absolute", inset: 0, animation: "video-in 1s ease 0.5s both", "@keyframes video-in": { from: { opacity: 0 } } }}>
               <VideoPlayer
                  ref={player}
                  key={video.stream.id + ":" + video.start}
                  stream={video.stream}
                  start={video.start}
                  muted={video.muted}
                  sx={{ position: "absolute", inset: 0, bgcolor: "transparent" }}
                  onTime={(t) => t > 5 && !v.muted && savePosition(video.stream.id, t)}
               />
            </Box>
         )}
         {/* Левый край видео уходит в чёрное (не мешает нажимать: только узкая полоса) */}
         {desktop && <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 72, pointerEvents: "none", background: "linear-gradient(90deg, #000, transparent)" }} />}
      </Box>
   );
}

// На весь экран: слева вверху постер, название и что играет; приглушается через 4 секунды
export function FullInfo({ poster, title, label, onExit }) {
   return (
      <Stack
         direction="row"
         sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 4,
            p: 3,
            gap: 2,
            alignItems: "center",
            background: "linear-gradient(180deg, rgba(0,0,0,.75), transparent)",
            pointerEvents: "none",
            animation: "info-dim .8s ease 4s forwards",
            "@keyframes info-dim": { to: { opacity: 0.45, background: "transparent" } },
            "&:hover": { animation: "none", opacity: 1 },
            "& > *": { pointerEvents: "auto" },
         }}
      >
         {poster && <Box component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ width: 72, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "6px", boxShadow: "0 6px 24px rgba(0,0,0,.5)" }} />}
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 36, fontWeight: 600, lineHeight: 1.05 }}>{title}</Typography>
            {label && <Typography sx={{ mt: 0.75, fontSize: 18, fontWeight: 500, color: alpha("#fff", 0.8) }}>{label}</Typography>}
         </Box>
         <IconButton aria-label="Свернуть" onClick={onExit} sx={{ ml: "auto", width: 52, height: 52, bgcolor: alpha("#000", 0.5), "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
            <RiFullscreenExitLine size={26} />
         </IconButton>
      </Stack>
   );
}

// Квадратная кнопка рядом со «Смотреть» (закладка, звук, весь экран, в плейлист)
export const squareButton = { width: 64, height: 64, flex: "none", borderRadius: "7px", bgcolor: alpha("#212223", 0.92), "&:hover": { bgcolor: "#2b2b2b" } };
