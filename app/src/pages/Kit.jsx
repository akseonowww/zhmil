/*
 * Витрина UI-кита: все компоненты на одной странице — /app/kit.
 * Удобно проверять вид и собирать новые экраны: всё берётся из src/kit.
 */
import { useState } from "react";
import { useTheme } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {
   Btn,
   IconBtn,
   Segmented,
   Switch,
   SectionLabel,
   DisplayTitle,
   Surface,
   Field,
   SearchField,
   LinksDropdown,
   LinkRow,
   Rating,
   ScoreBadge,
   TypeRibbon,
   PosterTile,
   StreamTile,
   GenreTile,
   PersonChip,
   Row,
   TopTile,
   FranchiseTile,
   ChronoTile,
   MediaCounts,
   SourceChips,
   EmptyState,
   color,
   font,
   radius,
   typeColor,
   typeLabel,
} from "../kit";
import { RiSearchLine, RiPlayFill, RiBookmarkLine } from "../lib/icons.js";

const SAMPLE_TITLES = [
   { key: "a", title: "Пираты 3", type: "film", rating: 7.1, zhmilRating: 8 },
   { key: "b", title: "Клетки за работой", type: "anime", rating: 7.9 },
   { key: "c", title: "Игра престолов", type: "series", rating: 9, zhmilRating: 6 },
   { key: "d", title: "Смешарики. Начало", type: "cartoon" },
   { key: "e", title: "Южный парк", type: "animated", rating: 8.4 },
];

export default function Kit({ streamer, data }) {
   const [segment, setSegment] = useState("all");
   const [search, setSearch] = useState("");
   const [toggle, setToggle] = useState(true);
   const roles = useTheme().m3 || {};
   const stream = data && data.streams.find((s) => s.image && /х\/ф|аниме/i.test(s.title));
   const groups = streamer.links || [];

   return (
      <Box sx={{ px: "var(--page-pad)", py: { xs: 3, md: 5 }, maxWidth: 1200, mx: "auto" }}>
         <DisplayTitle size={{ xs: 40, md: 56 }}>UI-кит</DisplayTitle>
         <Typography sx={{ color: color.muted, mt: 1, maxWidth: 640 }}>
            Из этих деталей собраны все экраны. Основа — Material 3 Expressive (Android 16): цвета считает библиотека Google <code>@material/material-color-utilities</code> (<code>src/lib/m3.js</code>), токены — <code>src/kit/tokens.js</code>, компоненты — <code>src/kit/base.jsx</code> и <code>src/kit/media.jsx</code>, тема MUI — <code>src/theme.js</code>. Цвет, палитра и формы меняются в настройках.
         </Typography>

         <Block title="Цвета Material 3">
            <Typography sx={{ color: color.muted, fontSize: 14, mb: 2 }}>
               Исходный цвет — {streamer.color} ({streamer.name}). В стилях: <code>var(--md-sys-color-primary)</code> или <code>md.primary</code> из кита.
            </Typography>
            <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap" }}>
               {Object.entries(roles).map(([name, value]) => (
                  <Swatch key={name} name={name} value={value} />
               ))}
            </Stack>
            <SectionLabel>Типы контента</SectionLabel>
            <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap" }}>
               {Object.entries(typeColor).map(([type, value]) => (
                  <Swatch key={type} name={typeLabel[type]} value={value} />
               ))}
            </Stack>
         </Block>

         <Block title="Формы">
            <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", alignItems: "flex-end" }}>
               {Object.entries(radius).map(([name, value]) => (
                  <Box key={name} sx={{ width: 96 }}>
                     <Box sx={{ height: 64, borderRadius: value, bgcolor: "var(--md-sys-color-secondary-container)" }} />
                     <Typography sx={{ fontSize: 13, fontWeight: 600, mt: 0.75 }}>radius.{name}</Typography>
                     <Typography sx={{ fontSize: 12, color: color.muted }}>{value}</Typography>
                  </Box>
               ))}
            </Stack>
         </Block>

         <Block title="Шрифты">
            <DisplayTitle size={56}>Sexsmith — заголовки</DisplayTitle>
            <Typography sx={{ fontFamily: font.mono, fontSize: 48, mt: 1 }}>10:00.000 — Better VCR</Typography>
            <Typography sx={{ fontSize: 20, mt: 1 }}>Golos Text — основной текст, кнопки, подписи</Typography>
         </Block>

         <Block title="Кнопки — Btn, IconBtn">
            {["accent", "tonal", "red", "soft", "ghost", "danger"].map((tone) => (
               <Stack key={tone} direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", mb: 1 }}>
                  <Typography sx={{ width: 72, color: color.muted, fontSize: 13 }}>{tone}</Typography>
                  <Btn tone={tone} size="sm">
                     Маленькая
                  </Btn>
                  <Btn tone={tone}>Обычная</Btn>
                  <Btn tone={tone} size="lg" startIcon={tone === "accent" ? <RiPlayFill /> : null}>
                     {tone === "accent" ? "Смотреть" : "Большая"}
                  </Btn>
                  <Btn tone={tone} disabled>
                     Неактивна
                  </Btn>
               </Stack>
            ))}
            <Stack direction="row" sx={{ gap: 1, mt: 1 }}>
               <IconBtn size="sm" aria-label="Пример">
                  <RiSearchLine size={18} />
               </IconBtn>
               <IconBtn aria-label="Пример">
                  <RiBookmarkLine size={20} />
               </IconBtn>
               <IconBtn size="lg" aria-label="Пример">
                  <RiPlayFill size={24} />
               </IconBtn>
            </Stack>
         </Block>

         <Block title="Переключатели, поиск, поля, меню">
            <Stack sx={{ gap: 2, maxWidth: 520 }}>
               <Stack direction="row" sx={{ gap: 2, alignItems: "center" }}>
                  <Switch checked={toggle} onChange={setToggle} aria-label="Пример" />
                  <Switch checked={!toggle} onChange={(v) => setToggle(!v)} aria-label="Пример" />
                  <Switch checked disabled aria-label="Пример" />
               </Stack>
               <Segmented
                  value={segment}
                  onChange={setSegment}
                  options={[
                     { value: "all", label: "Всё" },
                     { value: "mine", label: "Моё", count: 12 },
                     { value: "other", label: "Другие" },
                  ]}
               />
               <SearchField value={search} onChange={setSearch} />
               <Stack direction="row" sx={{ gap: 1 }}>
                  <Field placeholder="Название лота" sx={{ flex: 1 }} />
                  <Btn tone="red" size="lg">
                     Добавить
                  </Btn>
               </Stack>
               <Stack direction="row" sx={{ gap: 1 }}>
                  {groups.slice(0, 2).map((g) => (
                     <LinksDropdown key={g.title} label={g.title} items={g.items} tone="soft" />
                  ))}
               </Stack>
            </Stack>
         </Block>

         <Block title="Бейджи — Rating, ScoreBadge, TypeRibbon">
            <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap" }}>
               <Rating kind="kp" value={7.1} />
               <Rating kind="streamer" value={8} letter={streamer.ratingLetter} />
               <ScoreBadge kind="kp" value={7.1} />
               <ScoreBadge kind="streamer" value={8} letter={streamer.ratingLetter} />
               <ScoreBadge kind="kp" value={4.2} size="sm" />
            </Stack>
            <Stack direction="row" sx={{ gap: 1, mt: 2, flexWrap: "wrap" }}>
               {Object.keys(typeColor).map((type) => (
                  <Box key={type} sx={{ position: "relative", width: 120, height: 24, borderRadius: `${radius.xs}`, overflow: "hidden" }}>
                     <TypeRibbon type={type} />
                  </Box>
               ))}
            </Stack>
         </Block>

         <Block title="Ссылки — LinkRow">
            <Stack sx={{ gap: 0.5, maxWidth: 680 }}>
               <SectionLabel sx={{ mt: 0 }}>Донат</SectionLabel>
               {(groups[0] ? groups[0].items : []).slice(0, 3).map((link) => (
                  <LinkRow key={link.url} href={link.url} icon={link.icon} note={link.note}>
                     {link.name}
                  </LinkRow>
               ))}
            </Stack>
         </Block>

         <Block title="Постеры — PosterTile" flush>
            <Row>
               {SAMPLE_TITLES.map((t, i) => (
                  <PosterTile key={t.key} title={{ ...t, watch: [] }} letter={streamer.ratingLetter} progress={i === 1 ? 46 : 0} status={i === 2 ? "watchlist" : ""} onClick={(e) => e.preventDefault()} href="#" />
               ))}
            </Row>
         </Block>

         {stream && (
            <Block title="Записи — StreamTile" flush>
               <Row>
                  <StreamTile stream={stream} href="#" meta="19 ноября 2026" position={stream.duration * 0.4} />
                  <StreamTile stream={stream} href="#" meta="без прогресса" />
               </Row>
            </Block>
         )}

         <Block title="Топ, франшизы, хронологии — TopTile, FranchiseTile, ChronoTile" flush>
            <Row gap={2.5}>
               {SAMPLE_TITLES.map((t, i) => (
                  <TopTile key={t.key} rank={i + 1} title={{ ...t, watch: [] }} href="#" onClick={(e) => e.preventDefault()} />
               ))}
            </Row>
            <Row gap={2}>
               <FranchiseTile franchise={{ key: "f", name: "Шрек", titles: SAMPLE_TITLES, videos: 6, posters: [], years: [2001, 2010] }} href="#" />
               {stream && <ChronoTile chrono={{ id: "c", kind: "cycle", name: "Волков у Дудя", note: "4 из 4 частей", items: [1, 2, 3, 4].map(() => ({ stream })) }} span="2025" href="#" />}
            </Row>
         </Block>

         <Block title="Счётчики и источники — MediaCounts, SourceChips">
            <Stack sx={{ gap: 2 }}>
               <MediaCounts videos={12} pieces={18} sources={3} />
               <SourceChips
                  sources={[
                     { url: "https://vkvideo.ru/", icon: "vk", name: "VK Видео" },
                     { url: "https://youtube.com/", icon: "yt", name: "YouTube", who: "Маркин" },
                     { url: "https://rutube.ru/", icon: "rt", name: "Rutube" },
                  ]}
               />
            </Stack>
         </Block>

         <Block title="Жанры и персоны — GenreTile, PersonChip" flush>
            <Row>
               {["Аниме", "Кино", "Сериалы", "Мультфильмы", "Комедии", "Фэнтези", "Драмы", "Ужасы", "Про спорт", "Подкаст"].map((name, i) => (
                  <GenreTile key={name} name={name} count={100 - i * 7} index={i} />
               ))}
            </Row>
            <Row>
               {["Стас", "Штефанов", "Кац", "Дудь"].map((name, i) => (
                  <PersonChip key={name} name={name} count={80 - i * 10} active={i === 0} />
               ))}
            </Row>
         </Block>

         <Block title="Плашки">
            <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2 }}>
               <Surface sx={{ p: 2, flex: 1 }}>Surface — серая плашка</Surface>
               <Surface glass sx={{ p: 2, flex: 1 }}>
                  Surface glass — для аукциона поверх фона
               </Surface>
            </Stack>
            <EmptyState title="EmptyState">Пустой список или «ничего не нашлось».</EmptyState>
         </Block>
      </Box>
   );
}

function Block({ title, children, flush }) {
   return (
      <Box component="section" sx={{ mt: 6, mx: flush ? "calc(var(--page-pad) * -1)" : 0 }}>
         <Typography component="h2" sx={{ fontSize: 22, fontWeight: 700, mb: 2, px: flush ? "var(--page-pad)" : 0 }}>
            {title}
         </Typography>
         {children}
      </Box>
   );
}

function Swatch({ name, value }) {
   return (
      <Box sx={{ width: 120 }}>
         <Box sx={{ height: 56, borderRadius: `${radius.md}`, bgcolor: value, border: `1px solid ${color.border}` }} />
         <Typography sx={{ fontSize: 13, fontWeight: 600, mt: 0.75 }}>{name}</Typography>
         <Typography sx={{ fontSize: 12, color: color.muted }}>{value}</Typography>
      </Box>
   );
}
