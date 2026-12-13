/*
 * Настройки — /app/settings. Как «Обои и стиль» в Android 16: цвет (цвет стримера или свой), стиль палитры,
 * контраст, фон, формы; ниже — движение, видео и интерфейс. Всё хранится в этом браузере (zhmil.prefs)
 * и применяется сразу: тема пересчитывается библиотекой Material (lib/m3.js).
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import { Segmented, Switch, color, radius } from "../kit";
import { PIP_WINDOW } from "../lib/pip.js";
import { useStore, KEYS, setPref, updateStore } from "../lib/store.js";
import { href } from "../lib/router.js";
import { reducedMotion, setMotion } from "../lib/gsap.js";
import { buildScheme, PALETTES, SEEDS, DEFAULT_PREFS } from "../lib/m3.js";
import { RiCheckLine, RiPaletteLine, RiDatabase2Line, RiArrowRightSLine, RiArrowGoBackLine, RiLayoutGridLine, RiFilmLine } from "../lib/icons.js";
import { DEV, DevBadge, devMark } from "../lib/dev.js";
import { watchingConfig } from "../lib/watching.js";
import IntroEditor from "../components/IntroEditor.jsx";

export default function Settings({ streamer }) {
   const prefs = useStore(KEYS.prefs);
   const p = { ...DEFAULT_PREFS, ...prefs };
   if (!(prefs && prefs.paletteSet)) p.palette = DEFAULT_PREFS.palette;
   const [motion, setMotionState] = useState(() => !reducedMotion());
   const streamerColor = streamer.color || color.accent;
   const current = buildScheme(streamerColor, p);
   const custom = p.seed && !SEEDS.some((s) => s.hex === p.seed) ? p.seed : "";
   const watching = watchingConfig(prefs);
   const brand = String(streamer.site || streamer.name).toUpperCase();

   const reset = () => {
      updateStore(KEYS.prefs, () => ({}));
      setMotion(true);
      setMotionState(true);
   };

   return (
      <Box sx={{ px: "var(--page-pad)", pt: { xs: 2.5, md: 4 }, pb: 6, maxWidth: 820, width: 1, mx: "auto" }}>
         <Stack direction="row" sx={{ alignItems: "flex-end", justifyContent: "space-between", gap: 2, mb: 3 }}>
            <Box>
               <Typography component="h1" sx={{ fontSize: { xs: 28, md: 36 }, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
                  Настройки
               </Typography>
               <Typography sx={{ color: color.muted, fontSize: 14, mt: 0.5 }}>В этом браузере · Material 3, как в Android 16</Typography>
            </Box>
            <Button onClick={reset} startIcon={<RiArrowGoBackLine size={18} />} sx={{ flex: "none", color: "primary.main" }}>
               Сбросить
            </Button>
         </Stack>

         {/* ---------- Цвет и стиль ---------- */}
         <Group title="Цвет и стиль" icon={<RiPaletteLine size={20} />}>
            <Preview roles={current.roles} />

            <Row label="Цвет" note={p.palette === "mono" ? "В чёрно-белой палитре цвет не используется — сайт только чёрный, белый и серый" : "Из него библиотека Material рассчитывает все цвета сайта"} stacked>
               <Stack direction="row" sx={{ gap: 1.25, flexWrap: "wrap" }}>
                  <ColorOption label={`Как у ${streamer.name}`} seed={streamerColor} palette={p.palette} selected={!p.seed} onClick={() => setPref("seed", "")} badge />
                  {SEEDS.map((s) => (
                     <ColorOption key={s.id} label={s.label} seed={s.hex} palette={p.palette} selected={p.seed === s.hex} onClick={() => setPref("seed", s.hex)} />
                  ))}
                  <CustomColor value={custom || streamerColor} selected={Boolean(custom)} palette={p.palette} onChange={(hex) => setPref("seed", hex)} />
               </Stack>
            </Row>

            <Row label="Палитра" note="Как «стиль обоев» в Android" stacked>
               <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                  {PALETTES.map((x) => (
                     <PaletteChip key={x.id} palette={x} seed={p.seed || streamerColor} selected={p.palette === x.id} onClick={() => (setPref("palette", x.id), setPref("paletteSet", true))} />
                  ))}
               </Stack>
            </Row>

            <Row label="Контраст">
               <Segmented
                  value={Number(p.contrast)}
                  onChange={(value) => setPref("contrast", value)}
                  options={[
                     { value: 0, label: "Обычный" },
                     { value: 0.5, label: "Средний" },
                     { value: 1, label: "Высокий" },
                  ]}
               />
            </Row>

            <Row label="Фон" note="Графит — почти чёрный, карточки слоями; чёрный — как в кино и на AMOLED; тёмно-серый — как в Android">
               <Segmented
                  value={p.surface}
                  onChange={(value) => setPref("surface", value)}
                  options={[
                     { value: "zinc", label: "Графит" },
                     { value: "black", label: "Чёрный" },
                     { value: "material", label: "Тёмно-серый" },
                  ]}
               />
            </Row>
         </Group>

         {/* ---------- Движение и видео ---------- */}
         <Group title="Движение и видео">
            <Toggle
               label="Анимации"
               note="Плавные появления, пружины и перетекания блоков"
               checked={motion}
               onChange={(on) => {
                  setMotion(on);
                  setMotionState(on);
               }}
            />
            <Toggle label="Слайдер листается сам" note="Главный слайдер каталога меняет фильм каждые 9 секунд" checked={p.slides !== false} onChange={(on) => setPref("slides", on)} />
            <Toggle label="Превью включается само" note="В открытой карточке через 5 секунд картинка сменяется видео без звука" checked={p.autoplay !== false} onChange={(on) => setPref("autoplay", on)} />
            {PIP_WINDOW && (
               <Toggle
                  label="Поверх окон — отдельным окном"
                  note="Кнопка «Поверх окон» (или P) открывает видео в окне поверх всех программ. Выключи — окно будет плавать внутри сайта"
                  checked={p.pipWindow !== false}
                  onChange={(on) => setPref("pipWindow", on)}
               />
            )}
         </Group>

         {/* ---------- Заставка перед видео ---------- */}
         <Group title="Заставка" icon={<RiFilmLine size={20} />}>
            <Toggle label="Заставка перед просмотром" note="Логотип ЖМИЛЕВСКИЙ.РФ, источник и предупреждения — перед «Смотреть»" checked={p.intro !== false} onChange={(on) => setPref("intro", on)} />
            <Toggle label="Звук заставки" note="«Та-дам» под логотип — свой, синтезируется в браузере" checked={p.introSound !== false} onChange={(on) => setPref("introSound", on)} />
            <Toggle
               label="Слайд «Вы смотрите это на…»"
               note="После логотипа: название сайта и блоки с цифрами — сколько записей, кино, аниме, игр. Настраивается ниже"
               checked={watching.on}
               onChange={(on) => setPref("watching", { ...watching, on })}
            />
            {watching.on && <IntroEditor config={watching} brand={brand} onChange={(next) => setPref("watching", next)} />}
         </Group>

         {/* ---------- Интерфейс ---------- */}
         <Group title="Интерфейс">
            <Toggle label="Прятать шапку при прокрутке" note="Вниз — шапка уезжает, вверх — возвращается" checked={p.hideHeader !== false} onChange={(on) => setPref("hideHeader", on)} />
            <Toggle label="Полоса прокрутки поверх сайта" note="Тонкая, как в Android; контент не сдвигается" checked={p.overlayScroll !== false} onChange={(on) => setPref("overlayScroll", on)} />
            <Toggle label="Мягкая прокрутка" note="Колесом мыши страница доезжает плавно" checked={p.smoothScroll !== false} onChange={(on) => setPref("smoothScroll", on)} />
            <Row label="«Где смотрели» в карточке">
               <Segmented
                  value={p.details === "cards" ? "cards" : "table"}
                  onChange={(value) => setPref("details", value)}
                  options={[
                     { value: "table", label: "Таблица" },
                     { value: "cards", label: "Карточки" },
                  ]}
               />
            </Row>
         </Group>

         {/* ---------- Ещё: только в разработке (lib/dev.js) ---------- */}
         {DEV && (
            <Box sx={{ ...devMark, p: 0.5 }}>
               <Group title={<>Для разработки<DevBadge /></>}>
                  <LinkRow href={href(streamer.id, "base")} icon={<RiDatabase2Line size={22} />} label="База — таблица каталога" note="Править данные и отправлять в Google Таблицу" />
                  <LinkRow href={href(streamer.id, "kit")} icon={<RiLayoutGridLine size={22} />} label="UI-кит" note="Все компоненты и цвета Material 3 на одной странице" />
                  <LinkRow href={href(streamer.id, "decor")} icon={<RiPaletteLine size={22} />} label="Оформление из Telegram" note="Лого и узор из эмодзи, стикеров и гифок — жанрам, разделам, плейлистам, аукциону" />
               </Group>
            </Box>
         )}
      </Box>
   );
}

// Группа настроек — плашка surface-container с крупными углами
function Group({ title, icon, children }) {
   return (
      <Box component="section" sx={{ mb: 2.5 }}>
         <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 0.5, mb: 1, color: "primary.main", fontSize: 14, fontWeight: 700 }}>
            {icon}
            {title}
         </Stack>
         <Box sx={{ bgcolor: color.elevated, borderRadius: radius.lg, overflow: "hidden", "& > * + *": { borderTop: `1px solid ${color.border}` } }}>{children}</Box>
      </Box>
   );
}

// Строка: подпись слева, управление справа (stacked — управление под подписью)
function Row({ label, note, stacked = false, children }) {
   return (
      <Stack direction={{ xs: "column", sm: stacked ? "column" : "row" }} sx={{ px: { xs: 2, md: 2.5 }, py: 2, gap: stacked ? 1.5 : { xs: 1.25, sm: 2 }, alignItems: { xs: "flex-start", sm: stacked ? "flex-start" : "center" }, justifyContent: "space-between" }}>
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 500 }}>{label}</Typography>
            {note && <Typography sx={{ fontSize: 13, color: color.muted, mt: 0.25 }}>{note}</Typography>}
         </Box>
         {children}
      </Stack>
   );
}

// Переключатель M3 на всю строку: нажатие по строке тоже переключает
function Toggle({ label, note, checked, onChange }) {
   return (
      <Box component="label" sx={{ width: 1, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, px: { xs: 2, md: 2.5 }, py: 2, cursor: "pointer", "&:hover": { bgcolor: alpha("#fff", 0.03) } }}>
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 500 }}>{label}</Typography>
            {note && <Typography sx={{ fontSize: 13, color: color.muted, mt: 0.25 }}>{note}</Typography>}
         </Box>
         <Switch checked={checked} onChange={onChange} />
      </Box>
   );
}

function LinkRow({ href: to, icon, label, note }) {
   return (
      <ButtonBase component="a" href={to} sx={{ width: 1, display: "flex", justifyContent: "flex-start", textAlign: "left", gap: 2, px: { xs: 2, md: 2.5 }, py: 1.75, color: "inherit", "&:hover": { bgcolor: alpha("#fff", 0.03) } }}>
         <Box sx={{ color: color.muted, display: "grid" }}>{icon}</Box>
         <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontSize: 16, fontWeight: 500 }}>{label}</Typography>
            {note && <Typography sx={{ fontSize: 13, color: color.muted, mt: 0.25 }}>{note}</Typography>}
         </Box>
         <RiArrowRightSLine size={22} />
      </ButtonBase>
   );
}

// Как выглядит тема: кнопки и плашки в текущих цветах
function Preview({ roles }) {
   const chip = (bg, fg, text) => (
      <Box sx={{ height: 40, px: 2, display: "inline-flex", alignItems: "center", borderRadius: radius.btn, bgcolor: bg, color: fg, fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>{text}</Box>
   );
   return (
      <Box sx={{ p: { xs: 2, md: 2.5 }, display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1.2fr 1fr" }, gap: 2, alignItems: "center" }}>
         <Box sx={{ p: 2, borderRadius: radius.lg, bgcolor: roles.surfaceContainerHigh, display: "flex", flexDirection: "column", gap: 1.25 }}>
            <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
               {chip(roles.primary, roles.onPrimary, "▶ Смотреть")}
               {chip(roles.secondaryContainer, roles.onSecondaryContainer, "Буду смотреть")}
            </Stack>
            <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
               <Box sx={{ width: 44, height: 44, borderRadius: radius.md, bgcolor: roles.tertiaryContainer, color: roles.onTertiaryContainer, display: "grid", placeItems: "center", fontWeight: 800 }}>Ж</Box>
               <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box sx={{ height: 10, width: "70%", borderRadius: "2px", bgcolor: roles.onSurface, opacity: 0.85 }} />
                  <Box sx={{ height: 8, width: "45%", borderRadius: "2px", bgcolor: roles.onSurfaceVariant, opacity: 0.6, mt: 0.75 }} />
               </Box>
               <Box sx={{ width: 52, height: 32, borderRadius: "2px", bgcolor: roles.primary, position: "relative", flex: "none" }}>
                  <Box sx={{ position: "absolute", right: 4, top: 4, width: 24, height: 24, borderRadius: "50%", bgcolor: roles.onPrimary }} />
               </Box>
            </Stack>
         </Box>
         <Box sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 0.75 }}>
            {[
               ["primary", "Primary"],
               ["secondary", "Secondary"],
               ["tertiary", "Tertiary"],
               ["primaryContainer", "Контейнер"],
               ["secondaryContainer", "Контейнер"],
               ["tertiaryContainer", "Контейнер"],
            ].map(([role, text]) => (
               <Tooltip key={role} title={`${role} · ${roles[role]}`}>
                  <Box sx={{ height: 44, borderRadius: radius.sm, bgcolor: roles[role], display: "flex", alignItems: "flex-end", p: 0.75, fontSize: 11, fontWeight: 600, color: roles["on" + role[0].toUpperCase() + role.slice(1)] }}>{text}</Box>
               </Tooltip>
            ))}
         </Box>
      </Box>
   );
}

// Круг цвета как в Android 16: сверху primary, снизу secondary и tertiary
function ColorOption({ label, seed, palette, selected, onClick, badge }) {
   const { roles } = buildScheme(seed, { palette });
   return (
      <Tooltip title={label}>
         <ButtonBase
            onClick={onClick}
            aria-label={label}
            aria-pressed={selected}
            sx={{
               position: "relative",
               width: 56,
               height: 56,
               borderRadius: selected ? "var(--r-lg)" : "50%",
               bgcolor: selected ? alpha("#fff", 0.1) : "transparent",
               transition: "border-radius 350ms var(--md-sys-motion-spring-fast), background-color .2s",
               "&:hover": { bgcolor: alpha("#fff", 0.08) },
            }}
         >
            <Box sx={{ width: 44, height: 44, borderRadius: "50%", overflow: "hidden", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr" }}>
               <Box sx={{ gridColumn: "1 / -1", bgcolor: roles.primary }} />
               <Box sx={{ bgcolor: roles.secondary }} />
               <Box sx={{ bgcolor: roles.tertiary }} />
            </Box>
            {selected && (
               <Box sx={{ position: "absolute", width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: roles.primaryContainer, color: roles.onPrimaryContainer }}>
                  <RiCheckLine size={15} />
               </Box>
            )}
            {badge && <Box sx={{ position: "absolute", right: 2, bottom: 2, width: 14, height: 14, borderRadius: "50%", bgcolor: seed, border: `2px solid ${color.elevated}` }} />}
         </ButtonBase>
      </Tooltip>
   );
}

// Свой цвет — системная палитра браузера
function CustomColor({ value, selected, palette, onChange }) {
   const { roles } = buildScheme(value, { palette });
   return (
      <Tooltip title="Свой цвет">
         <Box
            component="label"
            sx={{
               position: "relative",
               width: 56,
               height: 56,
               display: "grid",
               placeItems: "center",
               cursor: "pointer",
               borderRadius: selected ? "var(--r-lg)" : "50%",
               bgcolor: selected ? alpha("#fff", 0.1) : "transparent",
               "&:hover": { bgcolor: alpha("#fff", 0.08) },
            }}
         >
            <Box sx={{ width: 44, height: 44, borderRadius: "50%", background: selected ? roles.primary : "conic-gradient(#f44, #fd0, #4d4, #4cf, #64f, #f4c, #f44)", border: `3px solid ${color.elevated}`, boxShadow: `0 0 0 1px ${alpha("#fff", 0.2)}` }} />
            {selected && <RiCheckLine size={16} style={{ position: "absolute", color: roles.onPrimary }} />}
            <Box component="input" type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label="Свой цвет" sx={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer", width: 1, height: 1, border: 0, p: 0 }} />
         </Box>
      </Tooltip>
   );
}

// Стиль палитры: название и три цвета, которые получатся
function PaletteChip({ palette, seed, selected, onClick }) {
   const { roles } = buildScheme(seed, { palette: palette.id });
   return (
      <ButtonBase
         onClick={onClick}
         aria-pressed={selected}
         sx={{
            height: 40,
            pl: 0.75,
            pr: 1.75,
            gap: 1,
            borderRadius: radius.xs,
            border: "1px solid",
            borderColor: selected ? "transparent" : "var(--md-sys-color-outline-variant)",
            bgcolor: selected ? "var(--md-sys-color-secondary-container)" : "transparent",
            color: selected ? "var(--md-sys-color-on-secondary-container)" : color.text,
            fontSize: 14,
            fontWeight: 600,
            "&:hover": { bgcolor: selected ? "var(--md-sys-color-secondary-container)" : alpha("#fff", 0.06) },
         }}
      >
         <Stack direction="row" sx={{ gap: "2px", borderRadius: "50%", overflow: "hidden", width: 26, height: 26, flex: "none" }}>
            {[roles.primary, roles.secondary, roles.tertiary].map((c, i) => (
               <Box key={i} sx={{ flex: 1, bgcolor: c }} />
            ))}
         </Stack>
         {selected && <RiCheckLine size={16} />}
         {palette.label}
      </ButtonBase>
   );
}
