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
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "./VideoPlayer.jsx";
import { savePosition, rememberOpened, useStore, KEYS } from "../lib/store.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiFullscreenExitLine, RiFullscreenLine, RiVolumeMuteLine, RiVolumeUpLine } from "../lib/icons.js";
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
      if (!first || reducedMotion() || prefs.autoplay === false) return; // в настройках: «Превью включается само»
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

   // «Смотреть» — заставка (если есть таймкоды) и видео со звуком прямо в карточке: кадр раскрывается
   // на всю карточку, у плеера свои кнопки (пауза, перемотка, качество). { fullscreen: true } — сразу на весь экран
   const watch = ({ fullscreen: wide = false } = {}) => {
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
      // Смотрят со звуком — кадр во всю карточку, плеер со своими кнопками (VK, YouTube)
      theater: Boolean(video) && !muted && !full,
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
 * Пока превью без звука — сверху прозрачный слой: плеер не нажимается и не показывает свои кнопки; нажатие — звук.
 * Включили звук («Смотреть», 🔇) — режим просмотра (theater): описание слева просто прячется, кадр остаётся
 * на своём месте справа (не уезжает в центр), только опускается под верхнюю строку; видео в нём целиком (без обрезки),
 * слой убран — у плеера VK/YouTube свои кнопки: пауза, перемотка, качество.
 * На весь экран — обычный плеер со своими кнопками. На телефоне — полоса 16:9 сверху.
 * controls — справа внизу на кадре две круглые кнопки: звук и весь экран.
 */
export function MediaFrame({ v, image, mobile, width = "70%", controls = false, theaterTop = "0px" }) {
   const { video, full, player, playing } = v;
   const theater = v.theater && !full;
   const desktop = !mobile && !full;
   const shown = video && playing && !video.hold;
   const glide = "left .55s cubic-bezier(.2,.8,.2,1), top .55s cubic-bezier(.2,.8,.2,1)";
   return (
      <Box
         sx={
            mobile && !full
               ? { position: "relative", aspectRatio: "16 / 9", width: 1, bgcolor: "#000", overflow: "hidden", containerType: "size" }
               : {
                    position: "absolute",
                    // Справа на width; при просмотре — там же, только под верхней строкой (в центр не уезжает)
                    top: theater ? theaterTop : 0,
                    left: full ? 0 : `calc(100% - ${width})`,
                    right: 0,
                    bottom: 0,
                    bgcolor: "#000",
                    overflow: "hidden",
                    containerType: "size",
                    transition: full ? "none" : glide,
                 }
         }
      >
         {image && (
            <Box
               component="img"
               src={image}
               alt=""
               referrerPolicy="no-referrer"
               sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: theater && shown ? 0 : 1, transform: video ? "scale(1.06)" : "scale(1)", transition: "transform 8s cubic-bezier(.2,.6,.3,1), opacity .6s" }}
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
                     : theater || (mobile && !v.muted)
                       ? // Смотрят: видео целиком, по центру, кнопки плеера видны
                         { left: "50%", top: "50%", width: "min(100cqw, 177.78cqh)", height: "min(100cqh, 56.25cqw)", transform: "translate(-50%, -50%)", transition: "width .55s, height .55s, opacity .9s ease .3s" }
                       : // Превью: 16:9 плеер чуть больше блока и по центру — заполняет его без полос, кнопки плеера за краем
                         { left: "50%", top: "50%", width: "calc(max(100cqw, 177.78cqh) * 1.14)", height: "calc(max(100cqh, 56.25cqw) * 1.14)", transform: "translate(-50%, -50%)", transition: "width .55s, height .55s, opacity .9s ease .3s" }),
               }}
            >
               <VideoPlayer
                  ref={player}
                  key={video.stream.id + ":" + video.n}
                  stream={video.stream}
                  start={video.start}
                  muted={v.muted}
                  autoplay={!video.hold}
                  clean={v.muted && !full}
                  sx={{ position: "absolute", inset: 0 }}
                  onTime={v.onTime}
                  onPlaying={v.onPlaying}
               />
            </Box>
         )}
         {/* Слой поверх превью: кнопки плеера не всплывают; нажал — звук. Когда смотрят — слоя нет */}
         {video && !full && v.muted && (
            <Box
               role="button"
               tabIndex={-1}
               aria-label={v.muted ? "Включить звук" : "Выключить звук"}
               title={v.muted ? "Включить звук" : "Выключить звук"}
               onClick={v.toggleSound}
               sx={{ position: "absolute", inset: 0, zIndex: 1, cursor: "pointer" }}
            />
         )}
         {desktop && !theater && (
            <>
               <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "42%", zIndex: 1, pointerEvents: "none", background: FADE_LEFT }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, rgba(0,0,0,.7), rgba(0,0,0,0))" }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: 110, zIndex: 1, pointerEvents: "none", background: "linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,0))" }} />
               {!shown && <Grain opacity={0.06} />}
            </>
         )}
         {mobile && !full && <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 48, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, var(--md-sys-color-background), transparent)" }} />}
         {controls && !full && !theater && v.muted && (
            <Stack direction="row" sx={{ position: "absolute", zIndex: 2, right: mobile ? 8 : "var(--page-pad)", bottom: mobile ? 8 : 28, gap: 1 }}>
               <Tooltip title={v.muted ? "Включить звук" : "Выключить звук"}>
                  <IconButton aria-label={v.muted ? "Включить звук" : "Выключить звук"} onClick={v.toggleSound} sx={frameButton(mobile)}>
                     {v.muted ? <RiVolumeMuteLine size={mobile ? 20 : 22} /> : <RiVolumeUpLine size={mobile ? 20 : 22} />}
                  </IconButton>
               </Tooltip>
               <Tooltip title="На весь экран">
                  <IconButton aria-label="На весь экран" onClick={v.fullscreen} sx={frameButton(mobile)}>
                     <RiFullscreenLine size={mobile ? 20 : 22} />
                  </IconButton>
               </Tooltip>
            </Stack>
         )}
      </Box>
   );
}

// Кадр уходит в фон страницы слева (чёрный или тёмно-серый — как выбрано в настройках)
const FADE_LEFT = "linear-gradient(90deg, var(--md-sys-color-background) 0%, color-mix(in srgb, var(--md-sys-color-background) 86%, transparent) 22%, transparent 100%)";

const frameButton = (mobile) => ({ width: mobile ? 36 : 44, height: mobile ? 36 : 44, color: "#fff", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", border: `1px solid ${alpha("#fff", 0.14)}`, "&:hover": { bgcolor: alpha("#000", 0.7) } });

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
         {poster && <Box component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ width: 64, aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "var(--r-xs)", boxShadow: "0 6px 24px rgba(0,0,0,.5)" }} />}
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 32, fontWeight: 700, lineHeight: 1.05 }}>{title}</Typography>
            {label && <Typography sx={{ mt: 0.75, fontSize: 17, fontWeight: 500, color: alpha("#fff", 0.8) }}>{label}</Typography>}
         </Box>
         <IconButton aria-label="Свернуть" onClick={onExit} sx={{ ml: "auto", width: 48, height: 48, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.5), "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
            <RiFullscreenExitLine size={24} />
         </IconButton>
      </Stack>
   );
}

// Круглая кнопка рядом со «Смотреть» (в плейлист, оригинал ролика); нажал — сжимается, как в Android 16
export const squareButton = {
   width: 52,
   height: 52,
   flex: "none",
   color: "#fff",
   borderRadius: "var(--r-btn)",
   bgcolor: alpha("#fff", 0.08),
   border: "1px solid rgba(255, 255, 255, 0.08)",
   backdropFilter: "blur(8px)",
   transition: "border-radius 350ms var(--md-sys-motion-spring-fast), background-color .2s, transform .15s",
   "&:hover": { bgcolor: alpha("#fff", 0.14) },
   "&:active": { borderRadius: "var(--r-press)", transform: "scale(0.97)" },
};
