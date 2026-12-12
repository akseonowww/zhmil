/*
 * Видео в карточке — одинаковое у фильмов, сериалов, игр и записей стримов (вид карточки — components/MediaCard.jsx).
 *   Сначала 5 секунд картинка, потом видео само включается без звука. Кадр чистый: без кнопок плеера
 *   (поверх лежит прозрачный слой — нажатие включает/выключает звук), видео появляется, когда уже пошло.
 *   «Смотреть» — заставка «ЖМИЛЕВСКИЙ.РФ представляет» (если у куска есть таймкоды) → видео со звуком на весь экран.
 *   На весь экран — весь блок: видео целиком, обычный плеер со своими кнопками, слева вверху название.
 *
 *   const v = useInlineVideo({ root, first, positions, mobile });
 *   v.video / v.muted / v.full / v.playing / v.intro / v.player / v.time(), v.ended — кусок дошёл до конца (По),
 *   v.startVideo(stream, start, episode, { sound, intro, end }), v.finishIntro(), v.toggleSound(), v.toggleFullscreen(),
 *   v.watch({ fullscreen }) — «Смотреть»: заставка и видео со звуком (fullscreen — сразу на весь экран),
 *   v.continueStream() — после конца куска смотреть запись дальше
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
import { RiCloseLine, RiFullscreenLine, RiVolumeMuteLine, RiVolumeUpLine } from "../lib/icons.js";
import { Grain, StarRating, ZhLogo } from "../kit";

export const POSTER_SECONDS = 5; // столько показываем картинку, потом включается видео (без звука)
export const TOP_BAR = 64; // высота верхней строки карточки (вкладки, «Править», закрыть)

// first: { stream, start, end, episode, intro } — что включать (первая серия, запись с сохранённого места);
// end — секунда, где кусок кончается (По): там видео встаёт на паузу и предлагает, что дальше; intro — данные заставки
export function useInlineVideo({ root, first, positions, mobile }) {
   const player = useRef(null);
   const now = useRef(0);
   const counter = useRef(0);
   const [video, setVideo] = useState(null); // { stream, start, end, muted, episode, hold, n }
   const [ended, setEnded] = useState(false);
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

   const startVideo = (stream, start = null, episode = null, { sound = true, intro: reel = null, end = null } = {}) => {
      if (!stream) return;
      const at = startAt(stream, start);
      const hold = Boolean(sound && reel && introOn);
      now.current = at;
      setPlaying(false);
      setEnded(false);
      setVideo({ stream, start: at, end: end && end > at + 5 ? end : null, muted: !sound, episode, hold, n: ++counter.current });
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
         () =>
            setVideo(
               (current) => current || { stream: first.stream, start: startAt(first.stream, first.start), end: first.end || null, muted: true, episode: first.episode || null, hold: false, n: ++counter.current }
            ),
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
      } else startVideo(target.stream, target.start, target.episode, { sound: true, intro: first && first.intro, end: target.end });
      // Сразу на весь экран — пока это ещё нажатие (иначе браузер не разрешит). Нет поддержки (iPhone) — остаёмся в карточке
      if (wide && !full) toggleFullscreen();
   };

   // Кусок кончился, а смотреть хотят дальше — снимаем паузу и больше не останавливаемся на этой записи
   const continueStream = () => {
      setEnded(false);
      setVideo((current) => (current ? { ...current, end: null } : current));
      if (player.current) player.current.play();
   };
   // Закрыли экран «что дальше» — видео остаётся на паузе, второй раз на этом куске он не всплывёт
   const closeEnd = () => {
      setEnded(false);
      setVideo((current) => (current ? { ...current, end: null } : current));
   };

   const fullscreen = () => {
      if (!video && first) startVideo(first.stream, first.start, first.episode, { sound: false });
      toggleFullscreen();
   };

   const onTime = (t) => {
      now.current = t;
      if (t > 5 && !muted && video) savePosition(video.stream.id, t);
      // Дошли до «По» — пауза и экран «что дальше» (только когда смотрят со звуком, не в превью)
      if (video && video.end && !muted && !ended && t >= video.end - 0.5) {
         setEnded(true);
         if (player.current) player.current.pause();
      }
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
      ended,
      time: () => now.current,
      startVideo,
      finishIntro,
      toggleSound,
      toggleFullscreen,
      fullscreen,
      watch,
      continueStream,
      closeEnd,
      onTime,
      onPlaying: () => setPlaying(true),
   };
}

/*
 * Картинка → видео. На компьютере — как экран в зале: справа на всю высоту карточки,
 * кадр заполняет его целиком (видео чуть крупнее блока — края плеера с его кнопками и подписями срезаны;
 * через единицы контейнера cqw/cqh, как object-fit: cover), левый край длинно уходит в чёрное под текст.
 * Пока превью без звука — сверху прозрачный слой: плеер не нажимается и не показывает свои кнопки; нажатие — звук.
 * Включили звук («Смотреть», 🔇) — режим просмотра (theater): описание слева остаётся, кадр по высоте тот же
 * (ничего не прыгает), только встаёт сразу справа от колонки текста (side) — видео в нём целиком (без обрезки),
 * слой убран — у плеера VK/YouTube свои кнопки: пауза, перемотка, качество.
 * focus — нажали на видео: кадр на всю ширину карточки, описание уходит под него (остаётся только логотип).
 * На весь экран — обычный плеер со своими кнопками. На телефоне — полоса 16:9 сверху.
 * controls — справа внизу на кадре две круглые кнопки: звук и весь экран.
 */
export function MediaFrame({ v, image, mobile, width = "70%", controls = false, theaterTop = "0px", side = SIDE_LEFT, focus = false, onHover }) {
   const { video, full, player, playing } = v;
   const theater = v.theater && !full;
   const desktop = !mobile && !full;
   const shown = video && playing && !video.hold;
   const glide = "left .55s cubic-bezier(.2,.8,.2,1), top .55s cubic-bezier(.2,.8,.2,1)";
   // Где левый край кадра: превью — справа на width; смотрят — сразу за колонкой текста; нажали на видео — от края
   const left = full ? "0px" : theater ? (focus ? "0px" : side) : `calc(100% - ${width})`;
   // Высота под видео при просмотре: вся высота кадра минус верхняя строка (вкладки) — сам кадр не двигается
   const area = `(100cqh - ${theaterTop})`;
   return (
      <Box
         onMouseEnter={onHover ? () => onHover(true) : undefined}
         onMouseLeave={onHover ? () => onHover(false) : undefined}
         sx={
            mobile && !full
               ? { position: "relative", aspectRatio: "16 / 9", width: 1, bgcolor: "#000", overflow: "hidden", containerType: "size" }
               : {
                    position: "absolute",
                    // Высота кадра одна во всех режимах: «Смотреть» не опускает и не сжимает его
                    top: 0,
                    left,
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
                     : theater && !mobile
                       ? // Смотрят: видео целиком, по центру под верхней строкой, кнопки плеера видны
                         {
                            left: "50%",
                            top: `calc(${theaterTop} + ${area} / 2)`,
                            width: `min(100cqw, ${area} * 16 / 9)`,
                            height: `min(${area}, 100cqw * 9 / 16)`,
                            transform: "translate(-50%, -50%)",
                            transition: "width .55s, height .55s, top .55s, opacity .9s ease .3s",
                         }
                       : theater || (mobile && !v.muted)
                         ? { left: "50%", top: "50%", width: "min(100cqw, 177.78cqh)", height: "min(100cqh, 56.25cqw)", transform: "translate(-50%, -50%)", transition: "width .55s, height .55s, opacity .9s ease .3s" }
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

// Левый край кадра при просмотре — сразу за колонкой текста (MediaCard.aboutColumn: 44%, от 440 до 680 px)
export const SIDE_LEFT = "clamp(440px, 44%, 680px)";

// Кадр уходит в фон страницы слева (чёрный или тёмно-серый — как выбрано в настройках)
const FADE_LEFT = "linear-gradient(90deg, var(--md-sys-color-background) 0%, color-mix(in srgb, var(--md-sys-color-background) 86%, transparent) 22%, transparent 100%)";

const frameButton = (mobile) => ({ width: mobile ? 36 : 44, height: mobile ? 36 : 44, color: "#fff", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", border: `1px solid ${alpha("#fff", 0.14)}`, "&:hover": { bgcolor: alpha("#000", 0.7) } });

/*
 * На весь экран: вверху по центру логотип фильма (до 20% высоты экрана; нет логотипа — название), под ним что играет
 * и звёзды — оценка стримера (поставил — правка уходит в общий список правок у поиска). Справа вверху ✕ — свернуть.
 * Через 4 секунды всё гаснет; навёл на место логотипа или на ✕ — снова видно. Само видео — под этим, его кнопки
 * (пауза, перемотка) остаются нажимаемыми: перехватываем только место логотипа и крестик.
 */
export function FullInfo({ poster, logo, title, label, onExit, rating, onRate, letter = "Ж", name = "стримера" }) {
   const [shown, setShown] = useState(true);
   const [logoFailed, setLogoFailed] = useState(false);
   const timer = useRef(null);
   const wake = () => {
      setShown(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShown(false), 4000);
   };
   useEffect(() => {
      wake();
      return () => clearTimeout(timer.current);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);
   const hold = { onMouseEnter: () => (clearTimeout(timer.current), setShown(true)), onMouseMove: () => setShown(true), onMouseLeave: wake };
   const fade = { opacity: shown ? 1 : 0, transition: "opacity .5s ease" };
   const image = !logoFailed && logo;
   return (
      <>
         <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: "34vh", zIndex: 4, pointerEvents: "none", background: "linear-gradient(180deg, rgba(0,0,0,.72), transparent)", ...fade }} />
         <Stack {...hold} sx={{ position: "absolute", zIndex: 4, top: "3vh", left: "50%", transform: "translateX(-50%)", width: "min(46vw, 720px)", alignItems: "center", textAlign: "center", gap: 1.25, ...fade }}>
            {image ? (
               <Box component="img" src={image} alt={title} referrerPolicy="no-referrer" onError={() => setLogoFailed(true)} sx={{ display: "block", maxWidth: 1, height: "20vh", objectFit: "contain", filter: "drop-shadow(0 6px 30px rgba(0,0,0,.6))" }} />
            ) : (
               <Stack direction="row" sx={{ alignItems: "center", gap: 2, maxHeight: "20vh" }}>
                  {poster && <Box component="img" src={poster} alt="" referrerPolicy="no-referrer" sx={{ height: "min(20vh, 140px)", aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "var(--r-xs)", boxShadow: "0 6px 24px rgba(0,0,0,.5)" }} />}
                  <Typography sx={{ fontSize: "clamp(28px, 5vh, 56px)", fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.02em", textShadow: "0 4px 30px rgba(0,0,0,.6)" }} className="clamp-2">
                     {title}
                  </Typography>
               </Stack>
            )}
            {label && <Typography sx={{ fontSize: 15, fontWeight: 600, color: alpha("#fff", 0.8), textShadow: "0 1px 10px rgba(0,0,0,.6)" }}>{label}</Typography>}
            {onRate && (
               <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 1.25, py: 0.5, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)" }} title={`Оценка ${name}: поставь — правка попадёт в список правок у поиска`}>
                  <Box component="span" sx={{ display: "flex", color: "primary.main" }}>
                     {letter === "Ж" ? <ZhLogo size={11} /> : <Box component="span" sx={{ fontWeight: 800 }}>{letter}</Box>}
                  </Box>
                  <StarRating value={rating} onChange={onRate} size={20} />
               </Stack>
            )}
         </Stack>
         <IconButton
            {...hold}
            aria-label="Свернуть"
            onClick={onExit}
            sx={{ position: "absolute", zIndex: 4, top: 16, right: 16, width: 52, height: 52, color: "#fff", bgcolor: alpha("#000", 0.5), backdropFilter: "blur(10px)", "&:hover": { bgcolor: alpha("#000", 0.75) }, ...fade }}
         >
            <RiCloseLine size={28} />
         </IconButton>
      </>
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
