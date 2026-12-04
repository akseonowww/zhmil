/*
 * Запись стрима — блоком прямо под рядом, тем же видом, что фильмы (components/InlineShell.jsx):
 * справа видео на всю высоту (5 секунд обложка, потом само без звука, с места, где остановился; плеер нажимается),
 * слева — дата, что было на стриме по частям (фильмы, игры, плейлисты — со временем), кнопки
 * СМОТРЕТЬ, «Смотреть позже / в плейлист», звук, весь экран. Вкладка «Таймкоды» — если они есть в описании.
 * Адрес блока — /app/cat/@Жмиль/s/<id>; полная страница записи — кнопка со стрелкой.
 */
import { useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { watchUrl } from "./VideoPlayer.jsx";
import { useInlineVideo, MediaFrame, FullInfo, TOP_BAR, squareButton } from "./InlineShell.jsx";
import SaveToList from "./SaveToList.jsx";
import { InlinePanel, ColoredTitle, Btn, radius, streamSummary } from "../kit";
import { useStore, KEYS } from "../lib/store.js";
import { streamHref, navigate } from "../lib/router.js";
import { usePlaylists } from "../lib/data.js";
import StreamParts from "./StreamParts.jsx";
import { formatDate, formatDuration, formatTime, parseTimestampLines } from "../lib/format.js";
import { RiCloseLine, RiExternalLinkLine, RiArrowRightLine, RiPlayFill, RiVolumeMuteLine, RiVolumeUpLine, RiFullscreenLine } from "../lib/icons.js";

export default function StreamPanel({ streamId, start: startAt = null, data, scope = "", onClose, onOpenTitle }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const stream = (data && data.streamById.get(streamId)) || null;
   if (!stream) return null;
   return (
      <InlinePanel
         openKey={stream.id}
         label={stream.shortTitle}
         sx={{ bgcolor: "#000", border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: { xs: "16px", md: "20px" }, overflow: "hidden", ...(mobile ? {} : { height: "70vh", minHeight: 480 }) }}
      >
         <StreamView key={stream.id} stream={stream} startAt={startAt} data={data} scope={scope} mobile={mobile} onClose={onClose} onOpenTitle={onOpenTitle} />
      </InlinePanel>
   );
}

function StreamView({ stream, startAt, data, scope, mobile, onClose, onOpenTitle }) {
   const root = useRef(null);
   const positions = useStore(KEYS.watch);
   const { playlists, tagRules } = usePlaylists();
   const [tab, setTab] = useState("about");
   const v = useInlineVideo({ root, first: { stream, start: startAt, episode: null }, positions, mobile });

   const lines = useMemo(() => parseTimestampLines(stream.description), [stream]);
   const chapters = lines.filter((l) => l.seconds !== undefined && (!stream.duration || l.seconds <= stream.duration));
   const text = lines
      .filter((l) => l.text)
      .map((l) => l.text)
      .join("\n");

   // Перемотка: видео уже идёт — перематываем, ещё нет — включаем с этого места со звуком
   const seek = (seconds) => {
      if (v.video && v.player.current) v.player.current.seek(seconds);
      else v.startVideo(stream, seconds, null, { sound: true });
   };

   const tabs = [{ id: "about", label: "О записи" }, ...(chapters.length ? [{ id: "chapters", label: "Таймкоды" }] : [])];
   const tabsBar = (
      <Stack direction="row" role="tablist" sx={{ p: 0.5, gap: 0.5, overflowX: "auto", scrollbarWidth: "none" }}>
         {tabs.map((t) => (
            <Button
               key={t.id}
               role="tab"
               aria-selected={tab === t.id}
               onClick={() => setTab(t.id)}
               sx={{ flex: "none", px: { xs: 1.5, md: 2.5 }, fontSize: { xs: 14, md: 16 }, borderRadius: "10px", color: tab === t.id ? "#fff" : "text.secondary", bgcolor: tab === t.id ? alpha("#fff", 0.1) : "transparent", "&:hover": { bgcolor: alpha("#fff", 0.08) } }}
            >
               {t.label}
            </Button>
         ))}
      </Stack>
   );
   const closeButton = (
      <IconButton aria-label="Закрыть" onClick={onClose} sx={{ width: 44, height: 44, flex: "none" }}>
         <RiCloseLine size={30} />
      </IconButton>
   );
   const meta = [stream.date && formatDate(stream.date), stream.duration > 0 && formatDuration(stream.duration), stream.platform === "youtube" ? "YouTube" : "VK Видео"].filter(Boolean).join(" · ");

   const about = (
      <>
         <Typography sx={{ color: "text.secondary", fontSize: 15 }}>{meta}</Typography>
         <Typography component="h2" sx={{ mt: 1, fontSize: mobile ? 26 : 34, fontWeight: 600, lineHeight: 1.12, letterSpacing: "-0.01em" }}>
            {streamSummary(stream, 80).text || <ColoredTitle text={stream.shortTitle} />}
         </Typography>
         <Box sx={{ mt: 2, flex: 1, minHeight: 0, overflowY: "auto", mx: -0.75, pr: 0.5 }}>
            <StreamParts stream={stream} data={data} scope={scope} playlists={playlists} tagRules={tagRules} chapters={chapters} onSeek={seek} onOpenTitle={onOpenTitle} />
            {text && (
               <Typography sx={{ color: "text.secondary", fontSize: 14, whiteSpace: "pre-line", lineHeight: 1.5, px: 0.75, mt: 1 }} className="clamp-3">
                  {text}
               </Typography>
            )}
         </Box>
         <Stack direction="row" sx={{ gap: 1, mt: 2, flexWrap: mobile ? "wrap" : "nowrap" }}>
            <Button variant="contained" size="large" onClick={v.watch} startIcon={<RiPlayFill />} sx={{ minWidth: mobile ? 0 : 200, flex: mobile ? 1 : "none", height: 64, textTransform: "uppercase", fontSize: 20, borderRadius: "7px" }}>
               Смотреть
            </Button>
            <SaveToList item={"s:" + stream.id} sx={squareButton} />
            <Tooltip title={v.muted ? "Включить звук" : "Выключить звук"}>
               <IconButton aria-label={v.muted ? "Включить звук" : "Выключить звук"} onClick={v.toggleSound} sx={squareButton}>
                  {v.muted ? <RiVolumeMuteLine size={28} /> : <RiVolumeUpLine size={28} />}
               </IconButton>
            </Tooltip>
            <Tooltip title="На весь экран">
               <IconButton aria-label="На весь экран" onClick={v.fullscreen} sx={squareButton}>
                  <RiFullscreenLine size={28} />
               </IconButton>
            </Tooltip>
         </Stack>
         <Stack direction="row" sx={{ gap: 1, mt: 1.5, flexWrap: "wrap" }}>
            <Btn
               size="sm"
               tone="ghost"
               href={streamHref(scope, stream.id)}
               onClick={(e) => {
                  // Тот же адрес, но целой страницей (без пометки «блок в каталоге»)
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  navigate(streamHref(scope, stream.id));
               }}
               endIcon={<RiArrowRightLine size={16} />}
            >
               Страница записи
            </Btn>
            <Btn size="sm" tone="ghost" href={watchUrl(stream)} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />}>
               {stream.platform === "youtube" ? "YouTube" : "VK Видео"}
            </Btn>
         </Stack>
      </>
   );

   const chaptersList = (
      <Stack sx={{ gap: 0.25 }}>
         {chapters.map((c, i) => (
            <ButtonBase
               key={i}
               onClick={() => seek(c.seconds)}
               sx={{ width: 1, justifyContent: "flex-start", gap: 1.5, px: 1, py: 0.75, borderRadius: `${radius.sm}px`, textAlign: "left", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
            >
               <Box component="span" sx={{ color: "primary.main", fontSize: 15, fontWeight: 600, fontVariantNumeric: "tabular-nums", flex: "none", minWidth: 64 }}>
                  {formatTime(c.seconds)}
               </Box>
               <Box component="span" sx={{ fontSize: 15 }}>
                  {c.label || "Перейти"}
               </Box>
            </ButtonBase>
         ))}
      </Stack>
   );

   const label = streamSummary(stream, 60).text;

   if (mobile) {
      return (
         <Box ref={root} sx={{ bgcolor: "#000" }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, p: 1 }}>
               <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
               {closeButton}
            </Stack>
            <MediaFrame v={v} image={stream.image} mobile />
            {v.full && <FullInfo title={label} label={formatDate(stream.date)} onExit={v.toggleFullscreen} />}
            <Stack sx={{ p: 2, pb: 3 }}>{tab === "about" ? about : chaptersList}</Stack>
         </Box>
      );
   }

   return (
      <Box ref={root} sx={{ position: "relative", height: 1, bgcolor: "#000" }}>
         <MediaFrame v={v} image={stream.image} />
         {v.full && <FullInfo title={label} label={formatDate(stream.date)} onExit={v.toggleFullscreen} />}
         {!v.full && (
            <>
               <Stack direction="row" sx={{ position: "absolute", top: 0, left: 0, right: 0, height: TOP_BAR, alignItems: "center", gap: 2, px: 3, zIndex: 3 }}>
                  <Box sx={{ width: "34%", flex: "none" }} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>{tabsBar}</Box>
                  {closeButton}
               </Stack>
               {tab === "about" ? (
                  <Box sx={{ position: "absolute", top: TOP_BAR, bottom: 0, left: 0, width: "34%", minWidth: 360, px: 5, pb: 4, display: "flex", flexDirection: "column", zIndex: 2 }}>{about}</Box>
               ) : (
                  <Box sx={{ position: "absolute", inset: `${TOP_BAR}px 0 0 0`, bgcolor: alpha("#000", 0.94), px: 6, pt: 2, pb: 4, zIndex: 2, overflowY: "auto" }}>{chaptersList}</Box>
               )}
            </>
         )}
      </Box>
   );
}
