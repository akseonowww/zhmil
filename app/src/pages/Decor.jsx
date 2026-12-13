/*
 * Менеджер оформления — /app/decor, только при разработке (npm start): эмодзи, стикеры и гифки Telegram
 * как лого и узор жанров, разделов каталога, плейлистов и фон аукциона. Сохраняется в public/data/decor.json
 * (lib/decor.js) — после пуша это видят все.
 *
 * Библиотека (public/tg) пополняется отсюда — через бота TG_TOKEN из .env (scripts/lib/tg-dev-api.mjs):
 *   «Забрать из бота»  — что переслал боту: стикеры, гифки, сообщения со своими эмодзи, картинки
 *   «Добавить набор»   — набор стикеров или эмодзи по ссылке t.me/addstickers/… или t.me/addemoji/…
 *   «Наборы из .env»   — все наборы из строки TG_SETS в .env (их же обновляет сборка сайта)
 * Наборы приходят превью; файл целиком качается, когда штуку поставили в оформление.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ButtonBase from "@mui/material/ButtonBase";
import { alpha } from "@mui/material/styles";
import { Btn, Field, Segmented, GenreTile, PlaylistTile, DecorHead, DecorCover, DecorTitle, AuctionBackdrop, TgMedia, color, radius } from "../kit";
import DecorEditor, { Library, useLibraryGroups } from "../components/DecorEditor.jsx";
import { useDecor, decorOf, setDecorLocal, saveDecor, tgApi, SECTIONS, genreKey, hasDecor } from "../lib/decor.js";
import { useTgEmoji, reloadTgEmoji } from "../lib/watching.js";
import { useScopeData } from "../lib/data.js";
import { useTgMap } from "../kit/decor.jsx";
import { DevBadge } from "../lib/dev.js";
import { cx } from "../kit/tokens.js";
import { count } from "../lib/format.js";
import { RiTelegramFill, RiRefreshLine, RiDownload2Line, RiAddLine } from "../lib/icons.js";

const TABS = [
   { value: "genres", label: "Жанры" },
   { value: "sections", label: "Разделы" },
   { value: "playlists", label: "Плейлисты" },
   { value: "auction", label: "Аукцион" },
   { value: "library", label: "Библиотека" },
];

// Плейлисты деревом → плоский список { key: "slug/slug", label: "Имя · Вложенный" }
function flatPlaylists(list, chain = []) {
   return list.flatMap((p) => {
      const path = chain.concat(p);
      return [{ key: path.map((x) => x.slug).join("/"), label: path.map((x) => x.name).join(" · "), cover: p.cover, depth: chain.length }, ...flatPlaylists(p.children || [], path)];
   });
}

export default function Decor({ streamers, playlists = [] }) {
   const query = new URLSearchParams(window.location.search);
   const [tab, setTab] = useState(TABS.some((t) => t.value === query.get("g")) ? query.get("g") : "genres");
   const [picked, setPicked] = useState(() => ({ [query.get("g") || "genres"]: query.get("k") || "" }));
   const decor = useDecor();
   const tg = useTgEmoji();
   const { data } = useScopeData(streamers ? streamers.map((s) => s.id) : []);
   const [status, setStatus] = useState(null);
   const [busy, setBusy] = useState("");
   const [message, setMessage] = useState(null); // { ok, text, sets? }
   const [saving, setSaving] = useState(""); // "" | "saving" | "saved" | текст ошибки
   const timer = useRef(null);

   const loadStatus = () =>
      tgApi("status").then(setStatus, (error) => setStatus({ error: error.message }));
   useEffect(() => {
      loadStatus();
   }, []);

   // Списки того, чему даём оформление
   const targets = useMemo(() => {
      const genres = data ? data.tags.filter((t) => t.group !== "people").sort((a, b) => (b.count || 0) - (a.count || 0)).map((t) => ({ key: genreKey(t.name), label: t.name, count: t.count })) : [];
      // Жанры, у которых оформление есть, а на сайте их сейчас нет — тоже показываем, чтобы можно было убрать
      for (const key of Object.keys(decor.genres || {})) if (!genres.some((g) => g.key === key)) genres.push({ key, label: key, gone: true });
      const lists = flatPlaylists(playlists);
      for (const key of Object.keys(decor.playlists || {})) if (!lists.some((p) => p.key === key)) lists.push({ key, label: key, gone: true, depth: 0 });
      return { genres, sections: SECTIONS, playlists: lists, auction: [{ key: "auction", label: "Фон аукциона" }] };
   }, [data, playlists, decor]);

   const list = targets[tab] || [];
   const selectedKey = tab === "auction" ? "auction" : picked[tab] && list.some((t) => t.key === picked[tab]) ? picked[tab] : list[0] && list[0].key;
   const selected = list.find((t) => t.key === selectedKey) || null;
   const value = tab === "auction" ? decor.auction || null : selected ? decorOf(decor, tab, selected.key) : null;

   // Адрес: /app/decor?g=genres&k=комедии — можно прислать ссылку на нужную штуку
   useEffect(() => {
      const params = new URLSearchParams();
      params.set("g", tab);
      if (selectedKey && tab !== "auction" && tab !== "library") params.set("k", selectedKey);
      const next = window.location.pathname + "?" + params.toString();
      if (next !== window.location.pathname + window.location.search) window.history.replaceState(window.history.state, "", next);
   }, [tab, selectedKey]);

   const change = (next) => {
      const all = { ...decor };
      delete all.updatedAt;
      if (tab === "auction") {
         if (next) all.auction = next;
         else delete all.auction;
      } else {
         const group = { ...(all[tab] || {}) };
         if (next) group[selected.key] = next;
         else delete group[selected.key];
         all[tab] = group;
      }
      setDecorLocal(all);
      setSaving("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
         saveDecor(all).then(
            (result) => {
               setSaving(result.warning || "saved");
               if (result.downloaded) reloadTgEmoji();
            },
            (error) => setSaving(error.message)
         );
      }, 600);
   };
   useEffect(() => () => clearTimeout(timer.current), []);

   // Действия с ботом и наборами
   const run = async (name, task, describe) => {
      setBusy(name);
      setMessage(null);
      try {
         const result = await task();
         await reloadTgEmoji();
         setMessage({ ok: true, ...describe(result) });
         loadStatus();
      } catch (error) {
         setMessage({ ok: false, text: error.message });
      } finally {
         setBusy("");
      }
   };
   const [link, setLink] = useState("");
   const importSet = (target) =>
      run("import:" + target, () => tgApi("import", { link: target }), (r) => ({ text: `Набор «${r.title}»: ${count(r.total, "штука", "штуки", "штук")}, новых ${r.added}` }));
   const inbox = () =>
      run("inbox", () => tgApi("inbox", {}), (r) => ({
         text: r.seen ? `Сообщений боту: ${r.seen}, новых в библиотеке: ${r.added.length}${r.errors.length ? ` · не вышло: ${r.errors.join("; ")}` : ""}` : "Новых сообщений боту нет — перешли ему стикер, гифку или сообщение со своими эмодзи",
         sets: r.sets,
      }));
   /*
    * Наборы из .env — по одному запросу на набор: видно, какой сейчас качается, библиотека пополняется по ходу,
    * один плохой набор не останавливает остальные. only — только эти (новые, которых ещё нет в библиотеке).
    */
   const envSets = async (only) => {
      const names = only || (status && status.envSets) || [];
      if (!names.length) return;
      setBusy("sets");
      const done = [];
      const bad = [];
      for (let i = 0; i < names.length; i++) {
         setMessage({ ok: true, text: `Наборы из .env: ${i + 1} из ${names.length} — ${names[i]}… (большой набор качается до минуты)` });
         try {
            const r = await tgApi("import", { link: names[i] });
            done.push(r);
            await reloadTgEmoji();
         } catch (error) {
            bad.push(`${names[i]} — ${error.message}`);
         }
      }
      const added = done.reduce((n, r) => n + r.added, 0);
      const failed = done.reduce((n, r) => n + (r.failed || 0), 0);
      setMessage({
         ok: !bad.length,
         text:
            `Наборы из .env: готово ${done.length} из ${names.length}, новых штук ${added}` +
            (failed ? `, не скачалось ${failed} (нажми ещё раз — докачает)` : "") +
            (bad.length ? `. Не вышло: ${bad.join("; ")}` : ""),
      });
      setBusy("");
      loadStatus();
   };

   // Открыл менеджер, а в .env есть наборы, которых в библиотеке ещё нет, — качаем их сами
   const autoSets = useRef(false);
   useEffect(() => {
      if (autoSets.current || !status || !status.token || !status.envSets) return;
      const missing = status.envSets.filter((name) => !(status.sets && status.sets[name]));
      if (!missing.length) return;
      autoSets.current = true;
      envSets(missing);
   }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

   return (
      <Box className="z-decor-page" sx={{ px: "var(--page-pad)", pt: { xs: 2.5, md: 4 }, pb: 8 }}>
         <Stack direction={{ xs: "column", md: "row" }} className="z-decor-page__head" sx={{ gap: 2, alignItems: { md: "flex-end" }, mb: 2.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
               <Typography component="h1" sx={{ fontSize: { xs: 28, md: 36 }, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
                  Оформление из Telegram
                  <DevBadge sx={{ verticalAlign: "middle" }} />
               </Typography>
               <Typography sx={{ color: color.muted, fontSize: 14, mt: 0.5 }}>
                  Лого и узор (фон из 2–5 эмодзи, стикеров или гифок) для жанров, разделов, плейлистов и аукциона. Сохраняется в app/public/data/decor.json — после пуша видно всем.
               </Typography>
            </Box>
            <SaveState state={saving} />
         </Stack>

         {/* ---------- откуда брать ---------- */}
         <Box className="z-decor-page__sources" sx={{ border: `1px solid ${color.border}`, borderRadius: `${radius.md}`, p: { xs: 1.5, md: 2 }, mb: 3, display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr 1fr" } }}>
            <Stack sx={{ gap: 1 }}>
               <Typography sx={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 0.75 }}>
                  <RiTelegramFill size={18} /> Бот
               </Typography>
               <Typography sx={{ color: color.muted, fontSize: 13.5 }}>
                  {!status
                     ? "Проверяю…"
                     : status.error
                       ? status.error
                       : !status.token
                         ? "В .env нет TG_TOKEN — токен бота от @BotFather."
                         : status.bot
                           ? `Перешли боту @${status.bot} стикеры, гифки, картинки или сообщение со своими эмодзи — и нажми «Забрать».`
                           : "Токен есть, но бот не ответил — проверь TG_TOKEN."}
               </Typography>
               <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                  <Btn size="sm" tone="tonal" disabled={!status || !status.token || Boolean(busy)} onClick={inbox} startIcon={<RiDownload2Line size={16} />}>
                     {busy === "inbox" ? "Забираю…" : "Забрать из бота"}
                  </Btn>
                  {status && status.bot && (
                     <Btn size="sm" tone="soft" href={`https://t.me/${status.bot}`} target="_blank" rel="noopener">
                        Открыть бота
                     </Btn>
                  )}
               </Stack>
            </Stack>
            <Stack sx={{ gap: 1 }}>
               <Typography sx={{ fontWeight: 700 }}>Набор по ссылке</Typography>
               <Box
                  component="form"
                  onSubmit={(e) => {
                     e.preventDefault();
                     if (link.trim()) importSet(link.trim());
                  }}
                  sx={{ display: "flex", gap: 1 }}
               >
                  <Field size="sm" value={link} onChange={(e) => setLink(e.target.value)} placeholder="t.me/addstickers/… или t.me/addemoji/…" inputProps={{ "aria-label": "Ссылка на набор", spellCheck: false }} sx={{ flex: 1, minWidth: 0, fontSize: 14 }} />
                  <Btn size="sm" tone="tonal" type="submit" disabled={!link.trim() || !status || !status.token || Boolean(busy)} startIcon={<RiAddLine size={16} />}>
                     {busy.startsWith("import:") ? "Качаю…" : "Добавить"}
                  </Btn>
               </Box>
               <Typography sx={{ color: color.muted, fontSize: 12.5 }}>Приходят превью всех штук; файл целиком скачается, когда поставишь штуку в оформление.</Typography>
            </Stack>
            <Stack sx={{ gap: 1 }}>
               <Typography sx={{ fontWeight: 700 }}>Наборы из .env</Typography>
               {status && status.envSets && status.envSets.length ? (
                  <>
                     <Typography sx={{ color: color.muted, fontSize: 13.5 }}>
                        TG_SETS ({status.envSets.length}): {status.envSets.map((name) => (status.sets && status.sets[name] ? `«${status.sets[name]}»` : `${name} (ещё не скачан)`)).join(", ")}
                     </Typography>
                     <Box>
                        <Btn size="sm" tone="soft" disabled={Boolean(busy) || !status.token} onClick={() => envSets()} startIcon={<RiRefreshLine size={16} />}>
                           {busy === "sets" ? "Обновляю…" : "Обновить наборы"}
                        </Btn>
                     </Box>
                  </>
               ) : (
                  <Typography sx={{ color: color.muted, fontSize: 13.5 }}>
                     Допиши в .env строку <Box component="code" sx={{ color: "#fff", wordBreak: "break-all" }}>TG_SETS=https://t.me/addstickers/Step3133, …</Box> — наборы через запятую. Их обновляет и сборка сайта.
                  </Typography>
               )}
            </Stack>
            {message && (
               <Box className={cx("z-decor-page__message", !message.ok && "z-decor-page__message--error")} sx={{ gridColumn: "1 / -1", px: 1.5, py: 1, borderRadius: `${radius.sm}`, bgcolor: alpha(message.ok ? "#fff" : "#ff4d4d", 0.08), color: message.ok ? "#fff" : "#ff8a8a", fontSize: 14 }}>
                  {message.text}
                  {message.sets && message.sets.length > 0 && (
                     <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap", alignItems: "center" }}>
                        <Typography sx={{ fontSize: 13, color: color.muted }}>Наборы этих стикеров:</Typography>
                        {message.sets.map((name) => (
                           <Btn key={name} size="sm" tone="soft" disabled={Boolean(busy)} onClick={() => importSet(name)}>
                              + {name}
                           </Btn>
                        ))}
                     </Stack>
                  )}
               </Box>
            )}
         </Box>

         <Box className="z-decor-page__tabs" sx={{ overflowX: "auto", mb: 2.5, mx: "calc(-1 * var(--page-pad))", px: "var(--page-pad)", scrollbarWidth: "none" }}>
            <Segmented value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, count: t.value === "library" ? (tg ? tg.length : null) : t.value === "auction" ? null : Object.keys(decor[t.value] || {}).length || null }))} sx={{ maxWidth: "none", minWidth: "max-content" }} />
         </Box>

         {tab === "library" ? (
            <LibraryTab />
         ) : (
            <Box className="z-decor-page__body" sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: tab === "auction" ? "minmax(0, 1fr)" : "var(--z-decor-targets-width, 260px) minmax(0, 1fr)" }, gap: { xs: 2, md: 3 }, alignItems: "start" }}>
               {tab !== "auction" && <TargetList items={list} selected={selectedKey} decor={decor} group={tab} onSelect={(key) => setPicked({ ...picked, [tab]: key })} loading={tab === "genres" && !data} />}
               {(selected || tab === "auction") && (
                  <Box className="z-decor-page__editor" sx={{ minWidth: 0 }}>
                     <Typography className="z-decor-page__title" sx={{ fontSize: 22, fontWeight: 700, mb: 1.5 }}>
                        {tab === "auction" ? "Фон аукциона" : selected.label}
                        {tab === "auction" && <Box component="span" sx={{ color: color.muted, fontWeight: 400, fontSize: 14, ml: 1 }}>для всех; в настройках аукциона можно поставить свой</Box>}
                     </Typography>
                     <DecorEditor key={tab + ":" + selectedKey} value={value} onChange={change} preview={(v) => <Preview group={tab} target={selected} decor={v} />} libraryNote="Библиотека пустая — добавь набор по ссылке или забери из бота (сверху)." />
                  </Box>
               )}
            </Box>
         )}
      </Box>
   );
}

function SaveState({ state }) {
   if (!state) return null;
   const text = state === "saving" ? "Сохраняю…" : state === "saved" ? "Сохранено в decor.json" : state;
   const bad = state !== "saving" && state !== "saved";
   return <Typography className={cx("z-decor-page__save", bad && "z-decor-page__save--error")} sx={{ fontSize: 13, color: bad ? "#ff8a8a" : color.muted, flex: "none" }}>{text}</Typography>;
}

// Слева: список жанров / разделов / плейлистов — с маленьким лого, если оформление уже есть
function TargetList({ items, selected, decor, group, onSelect, loading }) {
   const map = useTgMap();
   const [filter, setFilter] = useState("");
   const shown = filter ? items.filter((t) => t.label.toLowerCase().includes(filter.toLowerCase())) : items;
   return (
      <Stack className="z-decor-targets" sx={{ gap: 1, position: { md: "sticky" }, top: { md: "calc(var(--header-h) + 16px)" } }}>
         {items.length > 8 && <Field size="sm" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Найти" inputProps={{ "aria-label": "Найти" }} sx={{ fontSize: 14 }} />}
         <Stack sx={{ gap: 0.25, maxHeight: { xs: 220, md: "calc(100dvh - var(--header-h) - 120px)" }, overflowY: "auto", scrollbarWidth: "thin", border: { xs: `1px solid ${color.border}`, md: 0 }, borderRadius: `${radius.sm}`, p: { xs: 0.5, md: 0 } }}>
            {loading && <Typography sx={{ color: color.muted, fontSize: 14, p: 1 }}>Загружаю…</Typography>}
            {shown.map((t) => {
               const own = decorOf(decor, group, t.key);
               const logo = own && own.logo ? map.get(own.logo) : null;
               const first = own && !logo && own.bg ? map.get(own.bg[0]) : null;
               const on = t.key === selected;
               return (
                  <ButtonBase
                     key={t.key}
                     onClick={() => onSelect(t.key)}
                     aria-pressed={on}
                     className={cx("z-decor-target", on && "z-decor-target--active", own && "z-decor-target--decor")}
                     sx={{ justifyContent: "flex-start", gap: 1.25, px: 1, py: 0.75, pl: 1 + (t.depth || 0) * 2, borderRadius: `${radius.sm}`, textAlign: "left", bgcolor: on ? alpha("#fff", 0.1) : "transparent", "&:hover": { bgcolor: alpha("#fff", on ? 0.12 : 0.05) } }}
                  >
                     <Box className="z-decor-target__thumb" sx={{ width: "var(--z-decor-target-thumb, 36px)", height: "var(--z-decor-target-thumb, 36px)", flex: "none", display: "grid", placeItems: "center", borderRadius: "2px", bgcolor: own ? "transparent" : alpha("#fff", 0.05) }}>
                        {(logo || first) && <TgMedia item={logo || first} still sx={{ width: 1, height: 1 }} />}
                     </Box>
                     <Typography noWrap className="z-decor-target__name" sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: on ? 600 : 400, opacity: t.gone ? 0.5 : 1 }}>
                        {t.label}
                     </Typography>
                     {own && own.bg && <Typography sx={{ fontSize: 12, color: color.muted, flex: "none" }}>{own.bg.length}</Typography>}
                  </ButtonBase>
               );
            })}
         </Stack>
      </Stack>
   );
}

// Как это будет выглядеть на сайте
function Preview({ group, target, decor }) {
   const look = decor && hasDecor(decor) ? decor : null;
   const frame = { border: `1px dashed ${alpha("#fff", 0.16)}`, borderRadius: `${radius.md}`, p: 1.5, minWidth: 0 };
   const caption = (text) => <Typography sx={{ fontSize: 12, color: color.muted, mb: 1 }}>{text}</Typography>;
   if (group === "genres") {
      return (
         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "auto minmax(0, 1fr)" }, gap: 1.5 }}>
            <Box sx={frame}>
               {caption("Плитка в каталоге")}
               <GenreTile name={target.label} count={target.count} decor={look} size={{ xs: 156, md: 200 }} />
            </Box>
            <Box sx={{ ...frame, px: 0 }}>
               <Box sx={{ px: 1.5 }}>{caption("Страница жанра")}</Box>
               {look ? <DecorHead decor={look} kicker="Жанр" title={target.label} sub={target.count ? count(target.count, "запись", "записи", "записей") : ""} sx={{ mb: 0, mx: 1.5 }} /> : <Typography sx={{ px: 1.5, color: color.muted, fontSize: 14 }}>Без оформления — просто заголовок.</Typography>}
            </Box>
         </Box>
      );
   }
   if (group === "sections") {
      return (
         <Stack sx={{ gap: 1.5 }}>
            <Box sx={{ ...frame, px: 0, "--page-pad": "12px" }}>
               <Box sx={{ px: 1.5 }}>{caption("Заголовок ряда в каталоге")}</Box>
               {look ? (
                  <DecorTitle decor={look}>
                     <Typography component="span" sx={{ fontSize: { xs: 20, md: 24 }, fontWeight: 700 }}>
                        {target.label}
                     </Typography>
                  </DecorTitle>
               ) : (
                  <Typography sx={{ px: 1.5, fontSize: { xs: 20, md: 24 }, fontWeight: 700 }}>{target.label}</Typography>
               )}
               <Stack direction="row" sx={{ gap: 1, px: 1.5, mt: 1.5, overflow: "hidden" }}>
                  {Array.from({ length: 8 }, (_, i) => (
                     <Box key={i} sx={{ width: 110, flex: "none", aspectRatio: "2 / 3", borderRadius: `${radius.md}`, bgcolor: color.cover }} />
                  ))}
               </Stack>
            </Box>
            {target.type && (
               <Box sx={{ ...frame, px: 0 }}>
                  <Box sx={{ px: 1.5 }}>{caption("Страница раздела")}</Box>
                  {look ? <DecorHead decor={look} kicker="Раздел" title={target.label} sx={{ mb: 0, mx: 1.5 }} /> : <Typography sx={{ px: 1.5, color: color.muted, fontSize: 14 }}>Без оформления — список с фильтром, как сейчас.</Typography>}
               </Box>
            )}
         </Stack>
      );
   }
   if (group === "playlists") {
      return (
         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "auto minmax(0, 1fr)" }, gap: 1.5 }}>
            <Box sx={frame}>
               {caption("Плитка")}
               <PlaylistTile name={target.label.split(" · ").pop()} cover={target.cover} decor={look} width={150} />
            </Box>
            <Box sx={frame}>
               {caption("Шапка плейлиста")}
               <Stack direction="row" sx={{ gap: 2, alignItems: "center" }}>
                  <Box sx={{ width: { xs: 96, md: 140 }, aspectRatio: "1 / 1", borderRadius: `${radius.lg}`, overflow: "hidden", flex: "none", bgcolor: color.surface }}>{look ? <DecorCover decor={look} sx={{ width: 1, height: 1 }} /> : null}</Box>
                  <Box sx={{ minWidth: 0 }}>
                     <Typography sx={{ color: color.muted, fontSize: 13, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>Плейлист</Typography>
                     <Typography sx={{ fontSize: { xs: 24, md: 32 }, fontWeight: 600, lineHeight: 1.1 }}>{target.label}</Typography>
                  </Box>
               </Stack>
            </Box>
         </Box>
      );
   }
   // Аукцион: весь экран за лотами
   return (
      <Box sx={frame}>
         {caption("Фон под всем аукционом (если в настройках аукциона нет своей картинки или своего узора)")}
         <AuctionBackdrop decor={look} sx={{ position: "relative", aspectRatio: "16 / 9", borderRadius: `${radius.sm}` }}>
            <Box sx={{ position: "absolute", inset: "12% 8%", display: "grid", gridTemplateColumns: "2fr 1fr", gap: 1.5 }}>
               <Box sx={{ bgcolor: alpha("#000", 0.55), border: `1px solid ${color.border}`, borderRadius: `${radius.sm}` }} />
               <Box sx={{ bgcolor: alpha("#000", 0.55), border: `1px solid ${color.border}`, borderRadius: `${radius.sm}` }} />
            </Box>
         </AuctionBackdrop>
      </Box>
   );
}

// Библиотека: всё, что скачано, по наборам; × — убрать из списка (файл остаётся)
function LibraryTab() {
   const items = useTgEmoji();
   const groups = useLibraryGroups(items);
   const [message, setMessage] = useState("");
   const forget = async (item) => {
      try {
         await tgApi("forget", { id: item.id });
         await reloadTgEmoji();
         setMessage("Убрано из библиотеки");
      } catch (error) {
         setMessage(error.message);
      }
   };
   return (
      <Stack sx={{ gap: 2 }}>
         <Typography sx={{ color: color.muted, fontSize: 14 }}>
            {items ? `${count(items.length, "штука", "штуки", "штук")} · ${groups.map((g) => `${g.label} ${g.count}`).join(" · ")}` : "Загружаю…"}
            {message && <Box component="span" sx={{ ml: 1, color: "#fff" }}>{message}</Box>}
         </Typography>
         <Library onForget={forget} height={"none"} note="Пусто — добавь набор по ссылке или забери из бота (сверху)." />
      </Stack>
   );
}
