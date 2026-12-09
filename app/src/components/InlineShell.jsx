/*
 * Видео в карточке — одинаковое у фильмов, сериалов, игр и записей стримов (вид карточки — components/MediaCard.jsx).
 *   Сначала 5 секунд картинка, потом видео само включается без звука. Кадр чистый: без кнопок плеера
 *   (поверх лежит прозрачный слой — нажатие включает/выключает звук), видео появляется, когда уже пошло.
 *   «Смотреть» — заставка «ЖМИЛЕВСКИЙ.РФ представляет» (если у куска есть таймкоды) → видео со звуком на весь экран.
 *   На весь экран — весь блок: видео целиком, обычный плеер со своими кнопками, слева вверху название.
 *
 *   const v = useInlineVideo({ root, first, positions, mobile });
 *   v.video / v.muted / v.full / v.playing / v.intro / v.player / v.time(),
 *   v.startVideo(stream, start, episode, { sound, intro }), v.finishIntro(), v.toggleSound(), v.toggleFullscreen(), v.watch()
 *   <MediaFrame v={v} image="…" mobile={mobile} />
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "./VideoPlayer.jsx";
import { savePosition, rememberOpened, useStore, KEYS } from "../lib/store.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiFullscreenExitLine } from "../lib/icons.js";
import { Grain } from "../kit";

export const POSTER_SECONDS = 5; // столько показываем картинку, потом включается видео (без звука)
export const TOP_BAR = 64; // высота верхней строки карточки (вкладки, «Править», закрыть)

// first: { stream, start, episode, intro } — что включать (первая серия, запись с сохранённого места); intro — данные заставки
export function useInlineVideo({ root, first, positions, mobile }) {
   const player = useRef(null);
   const now = useRef(0);
   const counter = useRef(0);
   const [video, setVideo] = useState(null); // { stream, start, muted, episode, hold, n }
   const [muted, setMuted] = useState(true);
   const [full, setFull] = useState(false);
   const [playing, setPlaying] = useState(false);
   const [intro, setIntro] = useState(null);
   const prefs = useStore(KEYS.prefs);
   const introOn = prefs.intro !== false && !reducedMotion();

   const startAt = (stream, start) => {
      if (start != null) return start;
      const saved = positions[stream.id] || 0;
      return saved > 30 && (!stream.duration || saved < stream.duration - 60) ? saved : 0;
   };

   const startVideo = (stream, start = null, episode = null, { sound = true, intro: reel = null } = {}) => {
      if (!stream) return;
      const at = startAt(stream, start);
      const hold = Boolean(sound && reel && introOn);
      now.current = at;
      setPlaying(false);
      setVideo({ stream, start: at, muted: !sound, episode, hold, n: ++counter.current });
      setIntro(hold ? reel : null);
      setMuted(!sound);
      if (sound) rememberOpened(stream.id);
   };

   // Заставка кончилась (или её пропустили) — видео идёт с нужного места
   const finishIntro = () => {
      setIntro(null);
      setVideo((current) => (current ? { ...current, hold: false } : current));
      if (player.current) player.current.play();
   };

   // Через 5 секунд картинка сменяется видео без звука (если ничего не включили раньше)
   useEffect(() => {
      if (!first || reducedMotion()) return;
      const timer = setTimeout(
         () => setVideo((current) => current || { stream: first.stream, start: startAt(first.stream, first.start), muted: true, episode: first.episode || null, hold: false, n: ++counter.current }),
         POSTER_SECONDS * 1000
      );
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
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); // без нажатия браузер не даёт — остаёмся в карточке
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

   // «Смотреть» — заставка (если есть таймкоды) и видео со звуком; на компьютере — на весь экран
   // (открыли карточку кнопкой «Смотреть» в слайдере — играет прямо в карточке: { fullscreen: false })
   const watch = ({ fullscreen: wide = true } = {}) => {
      if (!first && !video) return;
      const target = first || video;
      if (video && !(first && first.intro) && video.stream.id === target.stream.id) {
         if (muted && player.current) {
            player.current.unmute();
            setMuted(false);
         }
         rememberOpened(video.stream.id);
      } else startVideo(target.stream, target.start, target.episode, { sound: true, intro: first && first.intro });
      if (wide && !mobile && !full) toggleFullscreen();
   };

   const fullscreen = () => {
      if (!video && first) startVideo(first.stream, first.start, first.episode, { sound: false });
      toggleFullscreen();
   };

   const onTime = (t) => {
      now.current = t;
      if (t > 5 && !muted && video) savePosition(video.stream.id, t);
   };

   return {
      player,
      video,
      muted: muted || !video,
      full,
      playing,
      intro,
      introOn,
      time: () => now.current,
      startVideo,
      finishIntro,
      toggleSound,
      toggleFullscreen,
      fullscreen,
      watch,
      onTime,
      onPlaying: () => setPlaying(true),
   };
}

/*
 * Картинка → видео. На компьютере — как экран в зале: справа на всю высоту карточки,
 * кадр заполняет его целиком (видео чуть крупнее блока — края плеера с его кнопками и подписями срезаны;
 * через единицы контейнера cqw/cqh, как object-fit: cover), левый край длинно уходит в чёрное под текст.
 * Сверху — прозрачный слой: плеер не нажимается и не показывает свои кнопки; нажатие — звук.
 * На весь экран — обычный плеер со своими кнопками. На телефоне — полоса 16:9 сверху.
 */
export function MediaFrame({ v, image, mobile, width = "70%" }) {
   const { video, full, player, playing } = v;
   const desktop = !mobile && !full;
   const shown = video && playing && !video.hold;
   return (
      <Box
         sx={
            mobile && !full
               ? { position: "relative", aspectRatio: "16 / 9", width: 1, bgcolor: "#000", overflow: "hidden", containerType: "size" }
               : {
                    position: "absolute",
                    top: 0,
                    right: 0,
                    bottom: 0,
                    width: full ? 1 : width,
                    bgcolor: "#000",
                    overflow: "hidden",
                    containerType: "size",
                 }
         }
      >
         {image && (
            <Box
               component="img"
               src={image}
               alt=""
               referrerPolicy="no-referrer"
               sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", transform: video ? "scale(1.06)" : "scale(1)", transition: "transform 8s cubic-bezier(.2,.6,.3,1)" }}
            />
         )}
         {video && (
            <Box
               sx={{
                  position: "absolute",
                  opacity: shown || full ? 1 : 0,
                  transition: "opacity .9s ease .3s",
                  ...(full
                     ? { inset: 0 }
                     : // 16:9 плеер чуть больше блока и по центру: заполняет его без полос, кнопки плеера за краем
                       { left: "50%", top: "50%", width: "calc(max(100cqw, 177.78cqh) * 1.14)", height: "calc(max(100cqh, 56.25cqw) * 1.14)", transform: "translate(-50%, -50%)" }),
               }}
            >
               <VideoPlayer
                  ref={player}
                  key={video.stream.id + ":" + video.n}
                  stream={video.stream}
                  start={video.start}
                  muted={video.muted}
                  autoplay={!video.hold}
                  clean
                  sx={{ position: "absolute", inset: 0 }}
                  onTime={v.onTime}
                  onPlaying={v.onPlaying}
               />
            </Box>
         )}
         {/* Слой поверх плеера: его кнопки не всплывают; нажал — звук */}
         {video && !full && (
            <Box
               role="button"
               tabIndex={-1}
               aria-label={v.muted ? "Включить звук" : "Выключить звук"}
               title={v.muted ? "Включить звук" : "Выключить звук"}
               onClick={v.toggleSound}
               sx={{ position: "absolute", inset: 0, zIndex: 1, cursor: "pointer" }}
            />
         )}
         {desktop && (
            <>
               <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "42%", zIndex: 1, pointerEvents: "none", background: "linear-gradient(90deg, #000 0%, rgba(0,0,0,.86) 22%, rgba(0,0,0,0) 100%)" }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, rgba(0,0,0,.7), rgba(0,0,0,0))" }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: 110, zIndex: 1, pointerEvents: "none", background: "linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,0))" }} />
               {!shown && <Grain opacity={0.06} />}
            </>
         )}
         {mobile && !full && <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 48, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, #000, rgba(0,0,0,0))" }} />}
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
            "@keyframes info-dim": { to: { opacity: 0, background: "transparent" } },
            "&:hover": { animation: "none", opacity: 1 },
            "& > *": { pointerEvents: "auto" },
         }}
      >
         {poster && <Box component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ width: 64, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "4px", boxShadow: "0 6px 24px rgba(0,0,0,.5)" }} />}
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1.05 }}>{title}</Typography>
            {label && <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 500, color: alpha("#fff", 0.8) }}>{label}</Typography>}
         </Box>
         <IconButton aria-label="Свернуть" onClick={onExit} sx={{ ml: "auto", width: 48, height: 48, borderRadius: "6px", bgcolor: alpha("#000", 0.5), "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
            <RiFullscreenExitLine size={24} />
         </IconButton>
      </Stack>
   );
}

// Квадратная кнопка рядом со «Смотреть» (закладка, звук, весь экран, в плейлист)
export const squareButton = { width: 52, height: 52, flex: "none", borderRadius: "6px", bgcolor: alpha("#fff", 0.1), backdropFilter: "blur(8px)", "&:hover": { bgcolor: alpha("#fff", 0.18) } };
