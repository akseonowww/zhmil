/*
 * Запись стрима — той же карточкой, что фильмы (components/MediaCard.jsx), чтобы всё выглядело одинаково:
 *   слева — «ЗАПИСЬ СТРИМА · дата · длительность», о чём стрим, что на нём смотрели (плашки со временем — нажал,
 *   плеер перемотал; название — открыл фильм), где лежит (VK Видео · дата, нарезки), кнопки
 *   СМОТРЕТЬ / Буду смотреть / в плейлист / звук / весь экран; справа — видео без кнопок плеера.
 *   Вкладка «Таймкоды» — если они есть в описании. «✎ Править» — куски этой записи для Google Таблицы.
 * Адрес блока — /app/cat/@Жмиль/s/<id>; страница записи — кнопка со стрелкой вверху.
 */
import { useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { useInlineVideo } from "./InlineShell.jsx";
import MediaCard, { Kicker, SourceLine, CardActions } from "./MediaCard.jsx";
import EditPiece from "./EditPiece.jsx";
import { pieceSources } from "./TitlePanel.jsx";
import { InlinePanel, ColoredTitle, radius, streamSummary } from "../kit";
import { useStore, KEYS } from "../lib/store.js";
import { streamHref, navigate } from "../lib/router.js";
import { usePlaylists } from "../lib/data.js";
import StreamParts from "./StreamParts.jsx";
import { formatDate, formatDuration, formatTime, parseTimestampLines } from "../lib/format.js";

export default function StreamPanel({ streamId, start: startAt = null, data, scope = "", streamer = null, onClose, onOpenTitle, bleed = true, hero = false }) {
   const theme = useTheme();
   const mobile = useMediaQuery(theme.breakpoints.down("md"));
   const stream = (data && data.streamById.get(streamId)) || null;
   if (!stream) return null;
   if (hero && !mobile) return <StreamView key={stream.id} stream={stream} startAt={startAt} data={data} scope={scope} streamer={streamer} mobile={false} hero onClose={onClose} onOpenTitle={onOpenTitle} />;
   return (
      <InlinePanel
         openKey={stream.id}
         label={stream.shortTitle}
         sx={{
            bgcolor: "#000",
            overflow: "hidden",
            // Компьютер: на всю ширину экрана, от края до края, без скруглений
            ...(mobile
               ? { border: `1px solid ${alpha("#fff", 0.08)}`, borderRadius: "var(--r-md)" }
               : { mx: bleed ? "calc(-1 * var(--page-pad))" : 0, borderTop: `1px solid ${alpha("#fff", 0.1)}`, borderBottom: `1px solid ${alpha("#fff", 0.1)}`, borderRadius: bleed ? 0 : "8px" }),
         }}
      >
         <StreamView key={stream.id} stream={stream} startAt={startAt} data={data} scope={scope} streamer={streamer} mobile={mobile} onClose={onClose} onOpenTitle={onOpenTitle} />
      </InlinePanel>
   );
}

function StreamView({ stream, startAt, data, scope, mobile, hero = false, onClose, onOpenTitle, streamer }) {
   const root = useRef(null);
   const positions = useStore(KEYS.watch);
   const { playlists, tagRules } = usePlaylists();
   const [tab, setTab] = useState("about");
   const [editing, setEditing] = useState(false);
   const v = useInlineVideo({ root, first: { stream, start: startAt, episode: null }, positions, mobile });

   const lines = useMemo(() => parseTimestampLines(stream.description), [stream]);
   const chapters = lines.filter((l) => l.seconds !== undefined && (!stream.duration || l.seconds <= stream.duration));
   const text = lines
      .filter((l) => l.text)
      .map((l) => l.text)
      .join("\n");

   // Что смотрели на этой записи — куски для источников и «Править»
   const pieces = useMemo(
      () => ((data && data.titlesByStream.get(stream.id)) || []).flatMap((title) => title.watch.filter((w) => w.stream.id === stream.id).map((w) => ({ w, title }))).sort((a, b) => (a.w.start || 0) - (b.w.start || 0)),
      [data, stream]
   );
   const sources = useMemo(() => {
      const all = [{ w: { stream, sources: [] } }, ...pieces].flatMap((p) => pieceSources(p.w, streamer));
      return Array.from(new Map(all.map((x) => [x.url, x])).values());
   }, [pieces, stream, streamer]);

   // Перемотка: видео уже идёт — перематываем, ещё нет — включаем с этого места со звуком
   const seek = (seconds) => {
      if (v.video && v.player.current && v.playing) v.player.current.seek(seconds);
      else v.startVideo(stream, seconds, null, { sound: true });
   };

   const tabs = [{ id: "about", label: "О стриме" }, ...(chapters.length ? [{ id: "chapters", label: "Таймкоды", badge: chapters.length }] : [])];
   const meta = ["Запись стрима", stream.date && formatDate(stream.date), stream.duration > 0 && formatDuration(stream.duration)].filter(Boolean).join(" · ");
   const summary = streamSummary(stream, 80).text;
   const label = streamSummary(stream, 60).text;

   const about = (
      <Stack sx={{ gap: mobile ? 1.5 : 1.75, minHeight: 0 }}>
         <Kicker edited={pieces.some((p) => p.w.edited)}>{meta}</Kicker>
         <Typography data-anim data-keep component="h2" className="clamp-3" sx={{ fontSize: mobile ? 26 : 34, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.01em", textShadow: "0 4px 30px rgba(0,0,0,.5)" }}>
            {summary || <ColoredTitle text={stream.shortTitle} />}
         </Typography>
         {text && (
            <Typography data-anim className="clamp-2" sx={{ color: alpha("#fff", 0.7), fontSize: 15, lineHeight: 1.45, whiteSpace: "pre-line", maxWidth: 560 }}>
               {text}
            </Typography>
         )}
         <Box data-anim>
            <StreamParts compact stream={stream} data={data} scope={scope} playlists={playlists} tagRules={tagRules} chapters={chapters} onSeek={seek} onOpenTitle={onOpenTitle} />
         </Box>
         <SourceLine sources={sources} />
         <Box sx={{ pt: mobile ? 0.5 : 1 }}>
            <CardActions v={v} mobile={mobile} item={"s:" + stream.id} />
         </Box>
      </Stack>
   );

   const chaptersList = (
      <Box sx={{ columnCount: { md: 2, xl: 3 }, columnGap: 4 }}>
         {chapters.map((c, i) => (
            <ButtonBase
               key={i}
               data-anim
               onClick={() => {
                  setTab("about");
                  seek(c.seconds);
               }}
               sx={{ width: 1, breakInside: "avoid", justifyContent: "flex-start", gap: 1.5, px: 1, py: 0.75, borderRadius: `${radius.sm}`, textAlign: "left", "&:hover": { bgcolor: alpha("#fff", 0.06) } }}
            >
               <Box component="span" sx={{ color: "primary.light", fontSize: 15, fontWeight: 600, fontVariantNumeric: "tabular-nums", flex: "none", minWidth: 64 }}>
                  {formatTime(c.seconds)}
               </Box>
               <Box component="span" sx={{ fontSize: 15 }}>
                  {c.label || "Перейти"}
               </Box>
            </ButtonBase>
         ))}
      </Box>
   );

   const pageHref = streamHref(scope, stream.id);
   return (
      <MediaCard
         root={root}
         v={v}
         mobile={mobile}
         hero={hero}
         image={stream.image}
         tabs={tabs}
         tab={tab}
         onTab={setTab}
         onClose={onClose}
         onEdit={pieces.length ? () => setEditing(true) : null}
         page={{
            href: pageHref,
            onClick: (e) => {
               // Тот же адрес, но целой страницей (без пометки «блок в каталоге»)
               if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
               e.preventDefault();
               navigate(pageHref);
            },
         }}
         full={{ title: label, label: formatDate(stream.date) }}
         about={about}
         other={chaptersList}
      >
         {editing && <EditPiece open onClose={() => setEditing(false)} pieces={pieces} streamer={streamer} now={v.video ? v.time : null} />}
      </MediaCard>
   );
}
