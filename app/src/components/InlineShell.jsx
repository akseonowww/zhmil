/*
 * Видео в карточке — одинаковое у фильмов, сериалов, игр и записей стримов (вид карточки — components/MediaCard.jsx).
 *   Сначала 5 секунд картинка с отсчётом 5-4-3… (навёл — отсчёт на паузе и кнопка «Пропустить»), потом видео само
 *   включается без звука. Видео — фон всего блока (под вкладками и описанием), со звуком размер кадра не меняется.
 *   Кадр чистый: без кнопок плеера (поверх лежит прозрачный слой — нажатие включает/выключает звук).
 *   F — на весь экран и обратно (не когда печатаешь), Esc — выйти; после выхода страница остаётся на том же месте.
 *   «Смотреть» — заставка «ЖМИЛЕВСКИЙ.РФ представляет» (если у куска есть таймкоды) → видео со звуком на весь экран.
 *   На весь экран — весь блок: видео целиком, обычный плеер со своими кнопками, слева вверху название.
 *
 *   const v = useInlineVideo({ root, first, positions, mobile });
 *   v.video / v.muted / v.full / v.playing / v.intro / v.player / v.time(), v.ended — кусок дошёл до конца (По),
 *   v.startVideo(stream, start, episode, { sound, intro, end }), v.finishIntro(), v.toggleSound(), v.toggleFullscreen(),
 *   v.watch({ fullscreen }) — «Смотреть»: заставка и видео со звуком (fullscreen — сразу на весь экран),
 *   v.continueStream() — после конца куска смотреть запись дальше
 *   v.popOut() — смотреть поверх окон (lib/pip.js, клавиша P); v.inPip — видео сейчас там; v.pipDocked — в окне
 *   внутри сайта стоит этот же iframe (играет без перезагрузки), иначе — свой плеер окна, а здесь пауза
 *   v.pipInfo — { title, sub } для полоски плеера поверх (ставит MediaCard)
 *   <MediaFrame v={v} image="…" mobile={mobile} />
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import VideoPlayer from "./VideoPlayer.jsx";
import MiniDock from "./MiniDock.jsx";
import { savePosition, rememberOpened, useStore, KEYS } from "../lib/store.js";
import { openPip, closePip, usePip, willDock, reportPipTime, pipSourceGone, setPipEnded } from "../lib/pip.js";
import { reducedMotion } from "../lib/gsap.js";
import { RiCloseLine, RiFullscreenLine, RiVolumeMuteLine, RiVolumeUpLine, RiPictureInPictureExitLine } from "../lib/icons.js";
import { Grain, StarRating, ZhLogo, LinkIcon } from "../kit";
import { DEV } from "../lib/dev.js";
import { formatTime } from "../lib/format.js";

// Открытые карточки по порядку: F и «на весь экран» слушает только последняя (открыл или нажал в ней последней).
// Карточек может быть несколько (из разных рядов) — без этого F включали все сразу и ни одна не раскрывалась
const shells = [];
const bringToTop = (id) => {
   const i = shells.indexOf(id);
   if (i >= 0) shells.splice(i, 1);
   shells.push(id);
};
// Открыта ли карточка с видео (тогда клавиши F и P — её, а не страницы записи)
export const cardsOpen = () => shells.length > 0;
let pipIds = 0;

export const POSTER_SECONDS = 5; // столько показываем картинку, потом включается видео (без звука)
export const TOP_BAR = 64; // высота верхней строки карточки (вкладки, «Править», закрыть)

// first: { stream, start, end, episode, intro } — что включать (первая серия, запись с сохранённого места);
// end — секунда, где кусок кончается (По): там видео встаёт на паузу и предлагает, что дальше; intro — данные заставки
export function useInlineVideo({ root, first, positions, mobile, hero = false }) {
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
   const [countdown, setCountdown] = useState(null); // сколько секунд картинки осталось до превью (null — отсчёта нет)
   const countPaused = useRef(false);
   const scrollBeforeFull = useRef(null);
   // Плеер поверх окон: этот кадр там (pip.item.source) — здесь он на паузе
   const pip = usePip();
   const pipId = useRef(null);
   if (!pipId.current) pipId.current = "card" + ++pipIds;
   const inPip = Boolean(pip.item && pip.item.source === pipId.current);
   const pipInfo = useRef(null);
   const alive = useRef(true);
   useEffect(() => {
      alive.current = true;
      const id = pipId.current;
      return () => {
         alive.current = false;
         pipSourceGone(id); // карточку закрыли, а её iframe стоял в окне поверх — окно ставит свой плеер
      };
   }, []);

   // С какого места включать: где остановились в прошлый раз (если это внутри куска), иначе — начало куска
   const startAt = (stream, start, end = null) => {
      const saved = positions[stream.id] || 0;
      if (start != null) return saved > start + 15 && (end ? saved < end - 30 : saved < start + 4 * 3600) ? saved : start;
      return saved > 30 && (!stream.duration || saved < stream.duration - 60) ? saved : 0;
   };

   const startVideo = (stream, start = null, episode = null, { sound = true, intro: reel = null, end = null } = {}) => {
      if (!stream) return;
      // Включили другое со звуком, пока это видео поверх окон, — окно закрываем, звук один
      if (sound && inPip) closePip({ back: false });
      const at = startAt(stream, start, end);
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

   // Превью без звука, если ничего не включили раньше
   const startPreview = () => {
      setCountdown(null);
      setVideo((current) => current || { stream: first.stream, start: startAt(first.stream, first.start), end: first.end || null, muted: true, episode: first.episode || null, hold: false, n: ++counter.current });
   };

   // Через 5 секунд картинка сменяется видео без звука: отсчёт 5-4-3… (навёл на него — пауза)
   useEffect(() => {
      if (!first || reducedMotion() || prefs.autoplay === false) return; // в настройках: «Превью включается само»
      let left = POSTER_SECONDS * 1000;
      setCountdown(POSTER_SECONDS);
      const step = 100;
      const timer = setInterval(() => {
         if (countPaused.current) return;
         left -= step;
         if (left > 0) return setCountdown(left / 1000);
         clearInterval(timer);
         startPreview();
      }, step);
      return () => clearInterval(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, []);
   // Видео включили раньше — отсчёт не нужен
   useEffect(() => {
      if (video) setCountdown(null);
   }, [video]);

   useEffect(() => {
      const onChange = () => {
         const on = document.fullscreenElement === root.current;
         setFull(on);
         // Вышли из полного экрана (Esc, F, ✕) — страница на том же месте, где была
         if (!on && scrollBeforeFull.current != null) {
            const y = scrollBeforeFull.current;
            scrollBeforeFull.current = null;
            requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" }));
         }
      };
      document.addEventListener("fullscreenchange", onChange);
      return () => document.removeEventListener("fullscreenchange", onChange);
   }, [root]);

   const toggleFullscreen = () => {
      const el = root.current;
      if (!el) return;
      if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
      scrollBeforeFull.current = window.scrollY;
      if (el.requestFullscreen) el.requestFullscreen().catch(() => (scrollBeforeFull.current = null)); // без нажатия браузер не даёт — остаёмся в карточке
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
      // Видео поверх окон — «Смотреть» возвращает его сюда (и на весь экран, если просили)
      if (inPip) {
         closePip({ back: true });
         if (wide && !full) toggleFullscreen();
         return;
      }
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

   // Конец куска, пока iframe этой карточки стоит в окне поверх, — окно тоже показывает «Кусок закончился»
   const endedRef = useRef(ended);
   endedRef.current = ended;
   const continueRef = useRef(null);
   continueRef.current = () => continueStream();
   useEffect(() => {
      if (inPip) setPipEnded(pipId.current, ended);
   }, [inPip, ended]);

   const fullscreen = () => {
      if (inPip) closePip({ back: true }); // на весь экран — видео сначала возвращается сюда
      if (!video && first) startVideo(first.stream, first.start, first.episode, { sound: false });
      toggleFullscreen();
   };

   // Поверх окон: то, что играет (или включит «Смотреть»), с того же места, со звуком.
   // Внутри сайта этот же iframe переезжает в окно и играет дальше (без перезагрузки). Отдельное окно — там свой
   // плеер, здесь пауза; вернули — перематываем сюда и играем; закрыли окно — перематываем и стоим на паузе
   const popOut = () => {
      if (inPip) return closePip({ back: true });
      const target = video || (first && { stream: first.stream, start: startAt(first.stream, first.start, first.end), end: first.end || null, episode: first.episode || null });
      if (!target) return;
      const at = video ? now.current || video.start || 0 : target.start || 0;
      const info = pipInfo.current || {};
      const dock = willDock();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setIntro(null);
      setEnded(false);
      if (dock) {
         // Играет здесь же, только в окне: звук включаем, заставку пропускаем
         if (!video) startVideo(target.stream, target.start, target.episode || null, { sound: true, end: target.end });
         else {
            setVideo((current) => (current ? { ...current, hold: false } : current));
            setMuted(false);
            if (player.current) {
               player.current.unmute();
               player.current.play();
            }
            rememberOpened(video.stream.id);
         }
      }
      openPip({
         dock,
         onContinue: () => continueRef.current(),
         stream: target.stream,
         start: at,
         end: target.end && target.end > at + 5 ? target.end : null,
         title: info.title || target.stream.shortTitle || target.stream.title,
         sub: info.sub || "",
         source: pipId.current,
         alive: () => alive.current,
         onBack: (t, play, docked) => {
            const p = player.current;
            if (!p) {
               if (play) startVideo(target.stream, t, target.episode || null, { sound: true });
               return;
            }
            if (docked && !play) return p.pause(); // этот же iframe вернулся — перематывать не надо
            if (docked && endedRef.current) return; // кусок кончился — здесь экран «что дальше», не включаем
            if (!docked) p.seek(t);
            if (play) {
               p.unmute();
               setMuted(false);
               setVideo((current) => (current ? { ...current, hold: false } : current));
               p.play();
               // Вернули на сайт — показываем, где оно теперь играет (карточка могла уехать из вида)
               const el = root.current;
               if (el && !document.fullscreenElement) {
                  window.dispatchEvent(new Event("zhmil:scroll-take"));
                  el.scrollIntoView({ behavior: reducedMotion() ? "instant" : "smooth", block: "center" });
               }
            } else p.pause();
         },
      });
      if (!dock && player.current) player.current.pause();
   };

   // F — на весь экран и обратно (Ф в русской раскладке — та же клавиша), P (З) — поверх окон. Не когда печатаешь в поле.
   // Только у последней открытой карточки (или той, где последний раз нажимали)
   const fullscreenRef = useRef(fullscreen);
   fullscreenRef.current = fullscreen;
   const popOutRef = useRef(popOut);
   popOutRef.current = popOut;
   const shellId = useRef(Symbol("shell"));
   useEffect(() => {
      const id = shellId.current;
      // Карточка главного слайдера — в самый низ: F достаётся ей, только если других открытых нет
      if (hero) shells.unshift(id);
      else bringToTop(id);
      const el = root.current;
      const touch = () => bringToTop(id);
      if (el) el.addEventListener("pointerdown", touch, true);
      return () => {
         if (el) el.removeEventListener("pointerdown", touch, true);
         const i = shells.indexOf(id);
         if (i >= 0) shells.splice(i, 1);
      };
   }, [root, hero]);
   useEffect(() => {
      const onKey = (e) => {
         if ((e.code !== "KeyF" && e.code !== "KeyP") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
         if (shells[shells.length - 1] !== shellId.current) return;
         const el = e.target;
         if (el && (/^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable)) return;
         e.preventDefault();
         if (e.code === "KeyP") popOutRef.current();
         else fullscreenRef.current();
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
   }, []);

   const onTime = (t) => {
      now.current = t;
      if (inPip) reportPipTime(t); // iframe стоит в окне поверх — оно знает, где мы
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
      popOut,
      inPip,
      pipDocked: inPip && pip.docked,
      pipInfo,
      canPip: Boolean(video || first),
      onTime,
      onPlaying: () => setPlaying(true),
      countdown,
      pauseCountdown: (on) => (countPaused.current = on),
      skipCountdown: () => first && startPreview(),
   };
}

/*
 * Картинка → видео. На компьютере — как экран в зале: кадр справа, на всю высоту карточки, ширина — по 16:9
 * (не во всю ширину; во всю — только на весь экран), левый край длинно уходит в чёрное под текст.
 * Превью без звука — видео чуть крупнее кадра: края плеера с его кнопками и подписями срезаны
 * (единицы контейнера cqw/cqh, как object-fit: cover); сверху прозрачный слой — плеер не нажимается, нажатие — звук.
 * Включили звук («Смотреть», 🔇) — режим просмотра (theater): кадр тот же, видео плавно встаёт в него целиком
 * (ровно на всю высоту), слоя нет — у плеера VK/YouTube свои кнопки: пауза, перемотка, качество.
 * На весь экран — кадр во всю ширину, обычный плеер со своими кнопками. На телефоне — полоса 16:9 сверху.
 * controls — справа внизу на кадре две круглые кнопки: звук и весь экран (видны и со звуком — тогда над кнопками плеера).
 * Смотрят со звуком и прокрутили карточку из вида — кадр уезжает в мини-плеер справа внизу (MiniDock),
 * на его месте остаётся картинка; вернулся к карточке — кадр снова здесь. title / sub — подпись в мини-плеере.
 * Видео смотрят поверх окон (v.inPip) — здесь картинка и «Вернуть сюда».
 */
export function MediaFrame({ v, image, mobile, controls = false, title = "", sub = "" }) {
   const { video, full, player, playing } = v;
   const frame = useRef(null);
   const [mini, setMini] = useState(false);
   const theater = v.theater && !full;
   const desktop = !mobile && !full;
   const shown = video && playing && !video.hold;
   return (
      <Box
         ref={frame}
         sx={
            mobile && !full
               ? { position: "relative", aspectRatio: "16 / 9", width: 1, bgcolor: "#000", overflow: "hidden", containerType: "size" }
               : {
                    position: "absolute",
                    // Высота кадра одна во всех режимах: «Смотреть» не опускает и не сжимает его.
                    // Ширина — по 16:9 от высоты, кадр прижат вправо; на весь экран — во всю ширину
                    top: 0,
                    right: 0,
                    bottom: 0,
                    ...(full ? { left: 0 } : { left: "auto", aspectRatio: "16 / 9", maxWidth: "100%" }),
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
               sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover", opacity: theater && shown && !mini && !v.inPip ? 0 : 1, transform: video ? "scale(1.06)" : "scale(1)", transition: "transform 8s cubic-bezier(.2,.6,.3,1), opacity .6s" }}
            />
         )}
         {video && (
            <MiniDock
               on={!v.muted && !full && !v.intro && !video.hold && !v.inPip}
               pinned={v.pipDocked}
               watch={frame}
               title={title || video.stream.shortTitle || video.stream.title}
               sub={sub}
               onClose={() => player.current && player.current.pause()}
               onPip={v.popOut}
               onChange={setMini}
               sx={{
                  position: "absolute",
                  opacity: shown || full ? 1 : 0,
                  transition: "opacity .9s ease .3s, width .45s cubic-bezier(.2,.8,.2,1), height .45s cubic-bezier(.2,.8,.2,1)",
                  ...(full
                     ? { inset: 0 }
                     : !v.muted
                       ? // Со звуком — видео целиком в кадре (на всю высоту), кнопки плеера видны
                         { left: "50%", top: "50%", width: "min(100cqw, 177.78cqh)", height: "min(100cqh, 56.25cqw)", transform: "translate(-50%, -50%)" }
                       : // Превью: 16:9 плеер чуть больше кадра и по центру — заполняет его без полос, края плеера срезаны
                         { left: "50%", top: "50%", width: "calc(max(100cqw, 177.78cqh) * 1.14)", height: "calc(max(100cqh, 56.25cqw) * 1.14)", transform: "translate(-50%, -50%)" }),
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
            </MiniDock>
         )}
         {/* Видео сейчас поверх окон: здесь картинка и «Вернуть сюда» */}
         {v.inPip && (
            <Stack sx={{ position: "absolute", top: 0, bottom: 0, right: 0, left: desktop ? "25%" : 0, zIndex: 2, alignItems: "center", justifyContent: "center", gap: 1.25, bgcolor: alpha("#000", 0.55), textAlign: "center", px: 2 }}>
               <Typography sx={{ fontSize: mobile ? 14 : 16, fontWeight: 700 }}>Смотрите поверх окон</Typography>
               <ButtonBase onClick={v.popOut} sx={{ height: 40, px: 2, gap: 1, fontSize: 15, fontWeight: 700, color: "#09090B", bgcolor: "#fff", borderRadius: "var(--r-btn)", "&:hover": { bgcolor: alpha("#fff", 0.88) } }}>
                  <RiPictureInPictureExitLine size={18} /> Вернуть сюда
               </ButtonBase>
            </Stack>
         )}
         {/* Слой поверх превью: кнопки плеера не всплывают; нажал — звук. Когда смотрят — слоя нет */}
         {video && !full && v.muted && !v.inPip && (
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
               <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "42%", zIndex: 1, pointerEvents: "none", background: FADE_LEFT }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 120, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, rgba(0,0,0,.7), rgba(0,0,0,0))" }} />
               <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, top: 0, height: 110, zIndex: 1, pointerEvents: "none", background: "linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,0))" }} />
               {!shown && <Grain opacity={0.06} />}
            </>
         )}
         {mobile && !full && <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 48, zIndex: 1, pointerEvents: "none", background: "linear-gradient(0deg, var(--md-sys-color-background), transparent)" }} />}
         {/* Звук и весь экран — и в превью, и со звуком. Со звуком внизу кадра свои кнопки плеера (пауза, перемотка) —
             наши встают над ними (на телефоне — в правый верхний угол кадра) */}
         {controls && !full && !v.inPip && (
            <Stack direction="row" sx={{ position: "absolute", zIndex: 2, right: mobile ? 8 : "var(--page-pad)", ...(v.muted ? { bottom: mobile ? 8 : 28 } : mobile ? { top: 8 } : { bottom: 76 }), gap: 1, alignItems: "center" }}>
               {v.countdown != null && !video && <Countdown v={v} mobile={mobile} />}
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

// Отсчёт до превью: кольцо с цифрой 5-4-3…; навёл — кольцо на паузе, слева «Пропустить» (сразу включить превью)
function Countdown({ v, mobile }) {
   const [hover, setHover] = useState(false);
   const size = mobile ? 36 : 44;
   const r = size / 2 - 3;
   const circle = 2 * Math.PI * r;
   const share = Math.max(0, Math.min(1, v.countdown / POSTER_SECONDS));
   const hold = (on) => {
      setHover(on);
      v.pauseCountdown(on);
   };
   return (
      <Stack direction="row" onMouseEnter={() => hold(true)} onMouseLeave={() => hold(false)} sx={{ alignItems: "center", gap: 1 }}>
         {hover && (
            <ButtonBase onClick={v.skipCountdown} sx={{ height: size, px: 1.5, gap: 0.5, color: "#fff", fontSize: 14, fontWeight: 600, borderRadius: "var(--r-btn)", bgcolor: alpha("#000", 0.55), backdropFilter: "blur(10px)", border: `1px solid ${alpha("#fff", 0.14)}`, "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
               Пропустить
            </ButtonBase>
         )}
         <Box role="timer" aria-label={`Видео через ${Math.ceil(v.countdown)} с`} sx={{ position: "relative", width: size, height: size, display: "grid", placeItems: "center", color: "#fff", fontWeight: 700, fontSize: mobile ? 14 : 16, fontVariantNumeric: "tabular-nums", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", borderRadius: "50%" }}>
            <Box component="svg" viewBox={`0 0 ${size} ${size}`} sx={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
               <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={alpha("#fff", 0.18)} strokeWidth="3" />
               <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray={circle} strokeDashoffset={circle * (1 - share)} style={{ transition: hover ? "none" : "stroke-dashoffset .1s linear" }} />
            </Box>
            {Math.ceil(v.countdown)}
         </Box>
      </Stack>
   );
}

// Кадр уходит в фон страницы слева (чёрный или тёмно-серый — как выбрано в настройках)
const FADE_LEFT = "linear-gradient(90deg, var(--md-sys-color-background) 0%, color-mix(in srgb, var(--md-sys-color-background) 86%, transparent) 22%, transparent 100%)";

const frameButton = (mobile) => ({ width: mobile ? 36 : 44, height: mobile ? 36 : 44, color: "#fff", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", border: `1px solid ${alpha("#fff", 0.14)}`, "&:hover": { bgcolor: alpha("#000", 0.7) } });

/*
 * На весь экран: вверху по центру логотип фильма (до 20% высоты экрана; нет логотипа — название), под ним что играет
 * и звёзды — оценка стримера (поставил — правка уходит в общий список правок у поиска). Справа вверху ✕ — свернуть.
 * Через 4 секунды всё гаснет; навёл на место логотипа или на ✕ — снова видно. Само видео — под этим, его кнопки
 * (пауза, перемотка) остаются нажимаемыми: перехватываем только место логотипа и крестик.
 */
export function FullInfo({ poster, logo, title, label, onExit, rating, onRate, letter = "Ж", name = "стримера", actions = [], chapters = null, time = null }) {
   const [shown, setShown] = useState(true);
   // Секунда видео для подсветки текущей части — раз в секунду
   const [now, setNow] = useState(() => (time ? time() : null));
   useEffect(() => {
      if (!time || !chapters) return undefined;
      const id = setInterval(() => setNow(time()), 1000);
      return () => clearInterval(id);
   }, [time, chapters]);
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
            {/* Оценка стримера: ставить — только в разработке (lib/dev.js), остальным — просто цифра */}
            {DEV && onRate ? (
               <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 1.25, py: 0.5, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)" }} title={`Оценка ${name}: поставь — правка попадёт в список правок у поиска`}>
                  <Box component="span" sx={{ display: "flex", color: "primary.main" }}>
                     {letter === "Ж" ? <ZhLogo size={11} /> : <Box component="span" sx={{ fontWeight: 800 }}>{letter}</Box>}
                  </Box>
                  <StarRating value={rating} onChange={onRate} size={20} />
               </Stack>
            ) : rating !== "" && rating != null ? (
               <Stack direction="row" title={`Оценка ${name}`} sx={{ alignItems: "center", gap: 0.75, px: 1.25, py: 0.5, borderRadius: "var(--r-sm)", bgcolor: alpha("#000", 0.45), backdropFilter: "blur(10px)", fontWeight: 700 }}>
                  {letter === "Ж" ? <ZhLogo size={11} /> : <Box component="span">{letter}</Box>}
                  {rating}
               </Stack>
            ) : null}
         </Stack>
         {/* Слева вверху: источник и дата записи, ниже её части «таймкод — название» (не выше 27% экрана); нажал — перемотка */}
         {chapters && (
            <Stack {...hold} className="full-chapters" sx={{ position: "absolute", zIndex: 4, top: 16, left: 16, width: "min(26vw, 380px)", maxHeight: "27vh", gap: 0.25, p: 1.25, bgcolor: alpha("#000", 0.55), backdropFilter: "blur(12px)", ...fade }}>
               <Stack direction="row" sx={{ alignItems: "center", gap: 1, flex: "none", pb: 0.75, fontSize: 13, fontWeight: 600, color: alpha("#fff", 0.75) }}>
                  {chapters.source && <LinkIcon icon={chapters.source.icon} size={18} mono />}
                  <span className="clamp-1">{[chapters.source && (chapters.source.who ? "@" + String(chapters.source.who).replace(/^@/, "") : chapters.source.name), chapters.date].filter(Boolean).join(" / ")}</span>
               </Stack>
               <Box sx={{ overflowY: "auto", minHeight: 0, scrollbarWidth: "thin" }}>
                  {chapters.items.map((c, i) => {
                     const next = chapters.items[i + 1];
                     const on = now != null && now >= c.time && (!next || now < next.time);
                     return (
                        <ButtonBase key={i} onClick={c.onClick} sx={{ display: "flex", width: 1, justifyContent: "flex-start", gap: 1, px: 0.75, py: 0.5, textAlign: "left", fontSize: 14, borderRadius: "2px", color: on || c.mine ? "#fff" : alpha("#fff", 0.6), fontWeight: on ? 700 : 500, bgcolor: on ? alpha("#fff", 0.12) : "transparent", "&:hover": { bgcolor: alpha("#fff", 0.1), color: "#fff" } }}>
                           <Box component="span" sx={{ flex: "none", minWidth: 58, fontVariantNumeric: "tabular-nums", color: alpha("#fff", 0.55) }}>
                              {formatTime(c.time)}
                           </Box>
                           <span className="clamp-1">{c.label}</span>
                        </ButtonBase>
                     );
                  })}
               </Box>
            </Stack>
         )}
         {/* Справа вверху: в закладки, поделиться, править — и ✕ */}
         <Stack {...hold} direction="row" sx={{ position: "absolute", zIndex: 4, top: 16, right: 16, gap: 1, ...fade }}>
            {actions.map((a) => (
               <Tooltip key={a.label} title={a.label}>
                  <IconButton aria-label={a.label} aria-pressed={a.active || undefined} onClick={a.onClick} sx={{ width: 52, height: 52, color: a.active ? "primary.main" : "#fff", bgcolor: alpha("#000", 0.5), backdropFilter: "blur(10px)", "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
                     {a.icon}
                  </IconButton>
               </Tooltip>
            ))}
            <IconButton aria-label="Свернуть" onClick={onExit} sx={{ width: 52, height: 52, color: "#fff", bgcolor: alpha("#000", 0.5), backdropFilter: "blur(10px)", "&:hover": { bgcolor: alpha("#000", 0.75) } }}>
               <RiCloseLine size={28} />
            </IconButton>
         </Stack>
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
