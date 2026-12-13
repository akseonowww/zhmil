/*
 * Настройки → «Заставка»: свой слайд «Вы смотрите это на ЖМИЛЕВСКИЙ.РФ».
 * Сверху живой предпросмотр 16:9 — блоки в нём тянутся мышью (порядок) и выбираются нажатием, «+» добавляет блок.
 * Ниже — надписи и выбранный блок: что показывает (записи, кино, аниме, игры… или свой текст), подпись,
 * значок, обычный эмодзи или эмодзи Telegram (скачанные к себе скриптом npm run emoji).
 * Всё хранится в prefs.watching этого браузера (lib/watching.js).
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { Btn, Field, Segmented, color } from "../kit";
import { STATS, statOf, useSiteNumbers, useTgEmoji } from "../lib/watching.js";
import WatchingSlide, { ICONS, EmojiView } from "./WatchingSlide.jsx";
import { RiArrowLeftSLine, RiArrowRightSLine, RiDeleteBin6Line } from "../lib/icons.js";

const QUICK_EMOJI = ["🎬", "🍿", "📺", "🎮", "⚔️", "🔥", "⭐", "🏆", "🎤", "📼", "🕹️", "🧠", "😎", "🤡", "💀", "🥂", "🇷🇺", "❤️"];

export default function IntroEditor({ config, brand, onChange }) {
   const numbers = useSiteNumbers();
   const tg = useTgEmoji();
   const blocks = config.blocks || [];
   const [selectedId, setSelectedId] = useState(() => (blocks[0] ? blocks[0].id : null));
   const selected = blocks.find((b) => b.id === selectedId) || null;

   const update = (patch) => onChange({ ...config, ...patch });
   const setBlocks = (list) => update({ blocks: list });
   const updateBlock = (id, patch) => setBlocks(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));

   // to — место «перед каким блоком» в старом порядке (как показывает полоска при перетаскивании)
   const move = (id, to) => {
      const list = blocks.slice();
      const from = list.findIndex((b) => b.id === id);
      if (from < 0) return;
      const [item] = list.splice(from, 1);
      list.splice(Math.max(0, Math.min(list.length, to > from ? to - 1 : to)), 0, item);
      setBlocks(list);
   };
   const add = () => {
      const used = new Set(blocks.map((b) => b.stat));
      const stat = (STATS.find((s) => s.id !== "custom" && !used.has(s.id)) || STATS.find((s) => s.id === "custom")).id;
      const id = "b" + Date.now().toString(36);
      setBlocks(blocks.concat({ id, stat }));
      setSelectedId(id);
   };
   const remove = (id) => {
      const at = blocks.findIndex((b) => b.id === id);
      const list = blocks.filter((b) => b.id !== id);
      setBlocks(list);
      setSelectedId(list.length ? list[Math.min(at, list.length - 1)].id : null);
   };

   return (
      <Box sx={{ px: { xs: 2, md: 2.5 }, py: 2, display: "grid", gap: 2 }}>
         {/* Предпросмотр: как будет в заставке */}
         <Box>
            <Box sx={{ position: "relative", aspectRatio: "16 / 9", containerType: "size", overflow: "hidden", bgcolor: "#050505", border: `1px solid ${color.border}`, borderRadius: "2px" }}>
               <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "radial-gradient(80% 70% at 50% 50%, rgba(255,255,255,.05), rgba(0,0,0,.85))" }} />
               <WatchingSlide config={config} brand={brand} numbers={numbers} tg={tg} editing selected={selectedId} onSelect={setSelectedId} onMove={move} onAdd={blocks.length < 8 ? add : null} />
            </Box>
            <Typography sx={{ mt: 0.75, fontSize: 12.5, color: color.muted }}>Тяни блоки мышью, чтобы поменять порядок. Нажми на блок — ниже выберешь, что он показывает.</Typography>
         </Box>

         {/* Надписи */}
         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.25 }}>
            <Labeled label="Надпись сверху">
               <Field size="sm" value={config.lead} placeholder="Вы смотрите это на" onChange={(e) => update({ lead: e.target.value })} sx={{ fontSize: 15 }} />
            </Labeled>
            <Labeled label="Название">
               <Field size="sm" value={config.brand} placeholder={brand} onChange={(e) => update({ brand: e.target.value })} sx={{ fontSize: 15 }} />
            </Labeled>
         </Box>

         {selected && <BlockEditor key={selected.id} block={selected} index={blocks.indexOf(selected)} count={blocks.length} tg={tg} onChange={(patch) => updateBlock(selected.id, patch)} onMove={(dir) => move(selected.id, blocks.indexOf(selected) + (dir > 0 ? 2 : -1))} onRemove={() => remove(selected.id)} />}
      </Box>
   );
}

function Labeled({ label, children }) {
   return (
      <Stack sx={{ gap: 0.5, minWidth: 0 }}>
         <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: color.muted }}>{label}</Typography>
         {children}
      </Stack>
   );
}

// Выбранный блок: что показывает, подпись, значок / эмодзи / Telegram, порядок, удалить
function BlockEditor({ block, index, count, tg, onChange, onMove, onRemove }) {
   const stat = statOf(block.stat);
   const [tab, setTab] = useState(block.emoji ? (String(block.emoji).startsWith("tg:") ? "tg" : "emoji") : "icon");

   return (
      <Box sx={{ display: "grid", gap: 1.75, p: { xs: 1.5, md: 2 }, border: `1px solid ${color.border}`, borderRadius: "2px", bgcolor: alpha("#fff", 0.02) }}>
         <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
            <Typography sx={{ flex: 1, fontWeight: 600 }}>Блок {index + 1}</Typography>
            <Btn size="sm" tone="ghost" aria-label="Левее" disabled={index === 0} onClick={() => onMove(-1)} sx={{ minWidth: 36, px: 0.75 }}>
               <RiArrowLeftSLine size={18} />
            </Btn>
            <Btn size="sm" tone="ghost" aria-label="Правее" disabled={index === count - 1} onClick={() => onMove(1)} sx={{ minWidth: 36, px: 0.75 }}>
               <RiArrowRightSLine size={18} />
            </Btn>
            <Btn size="sm" tone="ghost" onClick={onRemove} startIcon={<RiDeleteBin6Line size={16} />} sx={{ color: "#ff6b6b" }}>
               Убрать
            </Btn>
         </Stack>

         <Labeled label="Что показывает">
            <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap" }}>
               {STATS.map((s) => (
                  <Chip key={s.id} selected={s.id === block.stat} onClick={() => onChange({ stat: s.id })}>
                     {s.label}
                  </Chip>
               ))}
            </Stack>
         </Labeled>

         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: stat.id === "custom" ? "1fr 1fr" : "1fr" }, gap: 1.25 }}>
            {stat.id === "custom" && (
               <Labeled label="Число или текст">
                  <Field size="sm" value={block.value || ""} placeholder="∞" onChange={(e) => onChange({ value: e.target.value })} sx={{ fontSize: 15 }} />
               </Labeled>
            )}
            <Labeled label="Подпись">
               <Field size="sm" value={block.label || ""} placeholder={stat.forms ? `как обычно: ${stat.forms[2]}` : "например: лет каналу"} onChange={(e) => onChange({ label: e.target.value })} sx={{ fontSize: 15 }} />
            </Labeled>
         </Box>

         <Labeled label="Значок">
            <Segmented
               size="sm"
               value={tab}
               onChange={setTab}
               options={[
                  { value: "icon", label: "Иконка" },
                  { value: "emoji", label: "Эмодзи" },
                  { value: "tg", label: "Telegram" },
               ]}
               sx={{ alignSelf: "flex-start" }}
            />
            {tab === "icon" && (
               <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
                  {Object.entries(ICONS).map(([key, Icon]) => (
                     <Tile key={key} title={key} selected={!block.emoji && (block.icon || stat.icon) === key} onClick={() => onChange({ icon: key, emoji: "" })}>
                        <Icon size={20} />
                     </Tile>
                  ))}
               </Box>
            )}
            {tab === "emoji" && (
               <Stack sx={{ gap: 0.75, mt: 0.5 }}>
                  <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                     <Field size="sm" value={block.emoji && !String(block.emoji).startsWith("tg:") ? block.emoji : ""} placeholder="Вставь эмодзи (Win + .)" onChange={(e) => onChange({ emoji: e.target.value.trim() })} sx={{ width: 220, fontSize: 18 }} />
                     {block.emoji && (
                        <Btn size="sm" tone="ghost" onClick={() => onChange({ emoji: "" })}>
                           Без эмодзи
                        </Btn>
                     )}
                  </Stack>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                     {QUICK_EMOJI.map((e) => (
                        <Tile key={e} selected={block.emoji === e} onClick={() => onChange({ emoji: e })}>
                           <EmojiView value={e} size={22} />
                        </Tile>
                     ))}
                  </Box>
               </Stack>
            )}
            {tab === "tg" && (
               <Box sx={{ mt: 0.5 }}>
                  {tg === null && <Typography sx={{ fontSize: 13, color: color.muted }}>Загружаю…</Typography>}
                  {tg && !tg.length && (
                     <Typography sx={{ fontSize: 13, color: color.muted }}>
                        Эмодзи Telegram ещё не скачаны. Запусти <code>npm run emoji --prefix app</code> — он сохранит к себе все эмодзи из постов канала (и наборы из
                        настроек стримера), при пуше на Vercel это делается само.
                     </Typography>
                  )}
                  {tg && tg.length > 0 && (
                     <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, maxHeight: 220, overflowY: "auto" }}>
                        {tg.map((item) => (
                           <Tile key={item.id} title={item.emoji || item.id} selected={block.emoji === "tg:" + item.id} onClick={() => onChange({ emoji: "tg:" + item.id })}>
                              <EmojiView value={"tg:" + item.id} tg={tg} size={26} />
                           </Tile>
                        ))}
                     </Box>
                  )}
               </Box>
            )}
         </Labeled>
      </Box>
   );
}

function Chip({ selected, onClick, children }) {
   return (
      <ButtonBase
         onClick={onClick}
         aria-pressed={selected}
         sx={{
            height: 32,
            px: 1.25,
            borderRadius: "2px",
            border: "1px solid",
            borderColor: selected ? "transparent" : "var(--md-sys-color-outline-variant)",
            bgcolor: selected ? "var(--md-sys-color-secondary-container)" : "transparent",
            color: selected ? "var(--md-sys-color-on-secondary-container)" : color.text,
            fontSize: 13.5,
            fontWeight: 600,
            "&:hover": { bgcolor: selected ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.06) },
         }}
      >
         {children}
      </ButtonBase>
   );
}

function Tile({ selected, onClick, title, children }) {
   return (
      <ButtonBase
         onClick={onClick}
         title={title}
         aria-pressed={selected}
         sx={{
            width: 40,
            height: 40,
            borderRadius: "2px",
            border: "1px solid",
            borderColor: selected ? "var(--md-sys-color-primary)" : "transparent",
            bgcolor: selected ? alpha("#fff", 0.08) : alpha("#fff", 0.03),
            color: color.text,
            "&:hover": { bgcolor: alpha("#fff", 0.1) },
         }}
      >
         {children}
      </ButtonBase>
   );
}
