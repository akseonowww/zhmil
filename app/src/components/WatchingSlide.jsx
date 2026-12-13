/*
 * Слайд «Вы смотрите это на ЖМИЛЕВСКИЙ.РФ» — в заставке перед видео (IntroReel) и в настройках (предпросмотр).
 * Сверху мелко «Вы смотрите это на», ниже — название сайта, под ним блоки: значок или эмодзи, цифра, подпись.
 * Размеры — в единицах контейнера (cqw/cqh): родитель задаёт containerType: "size", слайд подстраивается под него.
 *
 * editing — режим настройки: блоки можно тянуть мышью (порядок), нажать — выбрать, «+» — добавить.
 * data-w-* — метки для анимации в заставке (появление и отсчёт цифр).
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { font } from "../kit/tokens.js";
import { blockText } from "../lib/watching.js";
import {
   RiLiveLine,
   RiTimeLine,
   RiPlayCircleLine,
   RiFilmLine,
   RiMovie2Line,
   RiTv2Line,
   RiSwordLine,
   RiGhostLine,
   RiMagicLine,
   RiBearSmileLine,
   RiGamepadLine,
   RiVideoLine,
   RiCalendarLine,
   RiSparklingLine,
   RiStarLine,
   RiFireLine,
   RiHeart3Line,
   RiTrophyLine,
   RiMedalLine,
   RiCupLine,
   RiMusic2Line,
   RiBookOpenLine,
   RiEmotionLaughLine,
   RiChat3Line,
   RiBroadcastLine,
   RiMegaphoneLine,
   RiUserLine,
   RiPlanetLine,
   RiRocketLine,
   RiAliensLine,
   RiSkull2Line,
   RiAddLine,
} from "../lib/icons.js";

// Значки для блоков: ключ хранится в настройках, поэтому ключи не переименовывать
export const ICONS = {
   live: RiLiveLine,
   time: RiTimeLine,
   play: RiPlayCircleLine,
   film: RiFilmLine,
   movie: RiMovie2Line,
   tv: RiTv2Line,
   sword: RiSwordLine,
   ghost: RiGhostLine,
   magic: RiMagicLine,
   bear: RiBearSmileLine,
   gamepad: RiGamepadLine,
   video: RiVideoLine,
   calendar: RiCalendarLine,
   sparkle: RiSparklingLine,
   star: RiStarLine,
   fire: RiFireLine,
   heart: RiHeart3Line,
   trophy: RiTrophyLine,
   medal: RiMedalLine,
   cup: RiCupLine,
   music: RiMusic2Line,
   book: RiBookOpenLine,
   laugh: RiEmotionLaughLine,
   chat: RiChat3Line,
   broadcast: RiBroadcastLine,
   megaphone: RiMegaphoneLine,
   user: RiUserLine,
   planet: RiPlanetLine,
   rocket: RiRocketLine,
   alien: RiAliensLine,
   skull: RiSkull2Line,
};

/*
 * Эмодзи: обычный («😎») — текстом; Telegram («tg:<id>») — картинкой или видео из public/tg (скачаны к себе).
 * tg — список из useTgEmoji(); пока не загрузился или эмодзи нет — тихая заглушка.
 */
export function EmojiView({ value, tg, size }) {
   const box = { width: size, height: size, flex: "none", display: "grid", placeItems: "center" };
   if (!String(value).startsWith("tg:")) {
      return (
         <Box component="span" aria-hidden sx={{ ...box, fontSize: size, lineHeight: 1, fontFamily: '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif' }}>
            {value}
         </Box>
      );
   }
   const item = (tg || []).find((x) => "tg:" + x.id === value);
   if (!item) return <Box component="span" aria-hidden sx={{ ...box, border: `1px dashed ${alpha("#fff", 0.3)}`, borderRadius: "2px" }} />;
   if ((item.type === "webm" || item.type === "mp4") && item.src) {
      return <Box component="video" src={item.src} poster={item.thumb || undefined} autoPlay loop muted playsInline aria-hidden sx={{ ...box, objectFit: "contain" }} />;
   }
   // tgs (анимация Lottie) показываем картинкой-превью; штуки из наборов, которых ещё нет целиком, — тоже превью
   return <Box component="img" src={item.type === "tgs" || !item.src || item.type === "webm" || item.type === "mp4" ? item.thumb || item.src : item.src} alt={item.emoji || ""} sx={{ ...box, objectFit: "contain" }} />;
}

export default function WatchingSlide({ config, brand, numbers, tg, editing = false, selected = null, onSelect, onMove, onAdd, sx }) {
   const [drag, setDrag] = useState(null); // { id, over: индекс, куда встанет }
   const blocks = config.blocks || [];

   // Перетаскивание: куда встанет блок — левая или правая половина блока под курсором
   const dragProps = (block, index) =>
      editing
         ? {
              draggable: true,
              onDragStart: (e) => {
                 e.dataTransfer.effectAllowed = "move";
                 e.dataTransfer.setData("text/plain", block.id);
                 setDrag({ id: block.id, over: index });
              },
              onDragOver: (e) => {
                 if (!drag) return;
                 e.preventDefault();
                 const rect = e.currentTarget.getBoundingClientRect();
                 const over = e.clientX > rect.left + rect.width / 2 ? index + 1 : index;
                 if (over !== drag.over) setDrag({ ...drag, over });
              },
              onDrop: (e) => {
                 e.preventDefault();
                 if (drag && onMove) onMove(drag.id, drag.over);
                 setDrag(null);
              },
              onDragEnd: () => setDrag(null),
              onClick: () => onSelect && onSelect(block.id),
           }
         : {};

   return (
      <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", px: "6cqw", color: "#fff", ...sx }}>
         {config.lead && (
            <Box data-w-lead sx={{ fontSize: "clamp(9px, 1.5cqw, 20px)", letterSpacing: "0.42em", textTransform: "uppercase", color: alpha("#fff", 0.62), pl: "0.42em" }}>
               {config.lead}
            </Box>
         )}
         <Box data-w-brand sx={{ mt: "1.4cqh", fontFamily: font.display, fontSize: "clamp(22px, 6.6cqw, 104px)", lineHeight: 0.95, letterSpacing: "0.04em", textTransform: "uppercase", whiteSpace: "nowrap" }}>
            {config.brand || brand}
         </Box>

         {(blocks.length > 0 || editing) && (
            <Box sx={{ mt: "6cqh", display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "stretch", gap: "1.6cqw", maxWidth: "92cqw" }}>
               {blocks.map((block, index) => {
                  const text = blockText(block, numbers);
                  const Icon = ICONS[text.icon] || ICONS.sparkle;
                  const isSelected = editing && selected === block.id;
                  const marker = drag && drag.id !== block.id ? (drag.over === index ? "left" : drag.over === index + 1 && index === blocks.length - 1 ? "right" : null) : null;
                  return (
                     <Box
                        key={block.id}
                        data-w-block
                        {...dragProps(block, index)}
                        sx={{
                           position: "relative",
                           display: "grid",
                           justifyItems: "center",
                           alignContent: "center",
                           gap: "0.9cqh",
                           minWidth: "12.5cqw",
                           px: "1.8cqw",
                           py: "2cqh",
                           border: `1px solid ${isSelected ? "var(--md-sys-color-primary)" : alpha("#fff", 0.16)}`,
                           outline: isSelected ? "1px solid var(--md-sys-color-primary)" : "none",
                           borderRadius: "2px",
                           bgcolor: alpha("#fff", 0.035),
                           cursor: editing ? "grab" : "default",
                           opacity: drag && drag.id === block.id ? 0.4 : undefined,
                           // Только рамка: переходы прозрачности и сдвига мешали бы анимации заставки (GSAP)
                           transition: editing ? "border-color .15s" : "none",
                           userSelect: "none",
                           "&:hover": editing ? { borderColor: alpha("#fff", 0.4) } : undefined,
                           "&:active": editing ? { cursor: "grabbing" } : undefined,
                           // Куда встанет перетаскиваемый блок
                           "&::before": marker
                              ? { content: '""', position: "absolute", top: 0, bottom: 0, [marker]: "calc(-0.8cqw - 1px)", width: 2, bgcolor: "var(--md-sys-color-primary)" }
                              : undefined,
                        }}
                     >
                        <Box sx={{ height: "clamp(16px, 4cqw, 60px)", display: "grid", placeItems: "center", color: alpha("#fff", 0.9), "& svg": { width: "clamp(16px, 4cqw, 60px)", height: "clamp(16px, 4cqw, 60px)" } }}>
                           {block.emoji ? <EmojiView value={block.emoji} tg={tg} size="clamp(16px, 4cqw, 60px)" /> : <Icon />}
                        </Box>
                        <Box data-w-num data-value={text.number != null ? text.number : undefined} sx={{ fontFamily: font.mono, fontSize: "clamp(16px, 4.2cqw, 64px)", lineHeight: 1, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                           {text.value || "—"}
                        </Box>
                        {text.label && (
                           <Box sx={{ fontSize: "clamp(8px, 1.15cqw, 16px)", letterSpacing: "0.08em", textTransform: "uppercase", color: alpha("#fff", 0.65), whiteSpace: "nowrap" }}>{text.label}</Box>
                        )}
                     </Box>
                  );
               })}
               {editing && onAdd && (
                  <ButtonBase
                     onClick={onAdd}
                     aria-label="Добавить блок"
                     sx={{ minWidth: "9cqw", minHeight: "14cqh", border: `1px dashed ${alpha("#fff", 0.3)}`, borderRadius: "2px", color: alpha("#fff", 0.6), "&:hover": { color: "#fff", borderColor: alpha("#fff", 0.6) } }}
                  >
                     <RiAddLine size={22} />
                  </ButtonBase>
               )}
            </Box>
         )}
      </Box>
   );
}
