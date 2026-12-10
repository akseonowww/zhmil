/*
 * Окна аукциона: тайтл из каталога и «Где смотреть / ссылка лота».
 */
import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Dialog from "@mui/material/Dialog";
import { alpha } from "@mui/material/styles";
import { Btn, IconBtn, Field, color, radius } from "../../kit";
import { formatDate, count, splitTopic } from "../../lib/format.js";
import { titleHref, streamHref } from "../../lib/router.js";
import { matchTitles, watchedLabel, siteLink, kpSearch, formatSum, digitsOnly } from "./model.js";
import { RiCloseLine, RiExternalLinkLine, RiFilmLine, RiSettings3Line, RiSearch2Line, RiLinkM, RiCheckLine, RiEyeFill, RiAuctionLine } from "../../lib/icons.js";

export const paper = { paper: { sx: { bgcolor: color.elevated, border: `1px solid ${color.border}`, borderRadius: `${radius.xl}` } } };

// Окно тайтла, который уже смотрели: постер, год, оценки и записи (открываются в новой вкладке — аук не теряется)
export function TitleDialog({ title, streamer, onClose, onCinema }) {
   const keep = useRef(title);
   if (title) keep.current = title;
   const t = keep.current;
   return (
      <Dialog open={Boolean(title)} onClose={onClose} fullWidth maxWidth="sm" slotProps={paper}>
         {t && (
            <Box sx={{ p: 2.5 }}>
               <Stack direction="row" sx={{ gap: 2, alignItems: "flex-start" }}>
                  <Box sx={{ width: 96, flex: "none", aspectRatio: "2 / 3", borderRadius: `${radius.md}`, overflow: "hidden", bgcolor: color.cover }}>
                     {t.poster && <Box component="img" src={t.poster} alt="" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                     <Typography sx={{ display: "flex", alignItems: "center", gap: 0.5, color: color.gold, fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        <RiEyeFill size={15} />
                        {watchedLabel(t)}
                     </Typography>
                     <Typography sx={{ fontWeight: 600, fontSize: 26, lineHeight: 1.15, mt: 0.5 }}>{t.title}</Typography>
                     <Typography sx={{ color: color.muted, mt: 0.5 }}>
                        {[t.year, t.rating && `КП ${t.rating}`, t.zhmilRating != null && `${streamer ? streamer.name : "Стример"}: ${t.zhmilRating}`].filter(Boolean).join(" · ")}
                     </Typography>
                  </Box>
                  <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                     <RiCloseLine size={22} />
                  </IconBtn>
               </Stack>
               <Typography sx={{ mt: 2.5, mb: 1, fontWeight: 600 }}>Смотрели на {count(t.watch.length, "стриме", "стримах", "стримах")}</Typography>
               <Stack sx={{ gap: 0.5, maxHeight: 280, overflowY: "auto" }}>
                  {t.watch.map((w, i) => (
                     <Stack
                        key={w.stream.id + i}
                        direction="row"
                        component="a"
                        href={streamHref(w.stream.streamer || (streamer && streamer.id), w.stream.id)}
                        target="_blank"
                        rel="noopener"
                        sx={{ gap: 1.25, alignItems: "center", p: 0.75, borderRadius: `${radius.md}`, color: "inherit", textDecoration: "none", "&:hover": { bgcolor: alpha("#fff", 0.07) } }}
                     >
                        <Box sx={{ width: 96, flex: "none", aspectRatio: "16 / 9", borderRadius: `${radius.sm}`, overflow: "hidden", bgcolor: color.cover }}>
                           {w.stream.image && <Box component="img" src={w.stream.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, height: 1, objectFit: "cover" }} />}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                           <StreamTopic text={w.stream.shortTitle || w.stream.title} name={t.title} />
                           {w.stream.date && <Typography sx={{ fontSize: 12, color: color.muted }}>{formatDate(w.stream.date)}</Typography>}
                        </Box>
                     </Stack>
                  ))}
               </Stack>
               <Stack direction="row" sx={{ gap: 1, mt: 2, flexWrap: "wrap" }}>
                  <Btn tone="soft" href={titleHref(streamer ? streamer.id : "", t)} target="_blank" rel="noopener" endIcon={<RiExternalLinkLine size={16} />}>
                     Открыть в каталоге
                  </Btn>
                  <Btn tone="soft" onClick={() => onCinema(t.title)} startIcon={<RiFilmLine size={16} />}>
                     Где смотреть
                  </Btn>
               </Stack>
            </Box>
         )}
      </Dialog>
   );
}

// Название записи — сначала тема про этот тайтл целиком («сериал Пацаны (4: 4-8)»), жирно, потом остальное через «//»
function StreamTopic({ text, name }) {
   const split = splitTopic(text, name);
   return (
      <Typography className="clamp-2" sx={{ fontSize: 14, fontWeight: 500, lineHeight: 1.3, color: alpha("#fff", 0.7) }}>
         {split ? (
            <>
               <Box component="b" sx={{ color: "#fff", fontWeight: 700 }}>
                  {split[0]}
               </Box>
               {split[1] ? ` // ${split[1]}` : ""}
            </>
         ) : (
            text
         )}
      </Typography>
   );
}

// Логотип сайта — значок с самого сайта (через сервис значков); не загрузился — первая буква
function SiteLogo({ site }) {
   const [failed, setFailed] = useState(false);
   let host = "";
   try {
      host = new URL(site.url.replace(/\{(name|kp)\}/g, "x")).hostname;
   } catch {
      host = "";
   }
   if (!host || failed) {
      return (
         <Box component="span" aria-hidden sx={{ width: 22, height: 22, flex: "none", display: "grid", placeItems: "center", borderRadius: "5px", bgcolor: alpha("#fff", 0.16), fontSize: 13, fontWeight: 800 }}>
            {(site.name || "?").charAt(0).toUpperCase()}
         </Box>
      );
   }
   return <Box component="img" src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`} alt="" aria-hidden onError={() => setFailed(true)} referrerPolicy="no-referrer" sx={{ width: 22, height: 22, flex: "none", borderRadius: "5px", objectFit: "contain", bgcolor: "#fff" }} />;
}

/*
 * «Где смотреть» и ссылка лота. Сверху — кнопки сайтов с их логотипами (сайты — в настройках), ниже — что смотреть:
 * поиск и варианты большими постерами (каталог и Кинопоиск: в лоте часто кусок названия). Ключ Кинопоиска — на
 * компьютере в .env через /api/kp-search, или в настройках. Выбрал постер — кнопки сайтов открывают его.
 * Если окно открыто из лота: «Привязать к лоту» запоминает фильм (номер КП, постер, год) — постер появится у лота
 * и у победителя, «Посмотреть» откроет страницу фильма; «Своя ссылка» — любой адрес для «Посмотреть»;
 * «Выкуп лота» — своя сумма выкупа вместо общей из настроек.
 */
// target — { name, lotId? } (меняется только при открытии), lot — сам лот (живой: после «Привязать» сразу видно)
export function LotDialog({ target, lot = null, titles, settings, onClose, onSettings, onLot }) {
   const open = Boolean(target);
   const keep = useRef(target);
   if (target) keep.current = target;
   const name = (keep.current && keep.current.name) || "";
   const [query, setQuery] = useState("");
   const [results, setResults] = useState([]);
   const [status, setStatus] = useState("");
   const [chosen, setChosen] = useState(null);
   const [url, setUrl] = useState("");
   const [buyout, setBuyout] = useState("");

   useEffect(() => {
      if (!target) return;
      setQuery(target.name);
      setUrl((lot && lot.url) || "");
      setBuyout(lot && lot.buyout > 0 ? String(lot.buyout) : "");
      setChosen(lot && lot.kp ? { name: lot.name, kp: lot.kp, year: lot.year, poster: lot.poster } : null);
      search(target.name, Boolean(lot && lot.kp));
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [target]);

   async function search(text, keepChosen = false) {
      const local = matchTitles(titles, text, 4).map((t) => ({ kp: t.kp || null, name: t.title, year: t.year, poster: t.poster, local: true }));
      setResults(local);
      if (!keepChosen) setChosen(local[0] || { name: text, kp: null });
      setStatus("Ищу на Кинопоиске…");
      const found = await kpSearch(text, settings.kpToken);
      if (found.error) return setStatus(found.error);
      const merged = [...local, ...found.docs.filter((d) => !local.some((l) => l.kp && l.kp === d.kp))].slice(0, 10);
      setResults(merged);
      if (!keepChosen) setChosen((current) => (current && current.kp ? current : merged[0] || { name: text, kp: null }));
      setStatus(found.docs.length ? "" : "На Кинопоиске не нашлось — ищи по названию");
   }

   const pick = chosen || { name, kp: null };
   const linked = lot && lot.kp && chosen && chosen.kp === lot.kp;
   const cleanUrl = url.trim();
   const urlOk = !cleanUrl || /^https?:\/\/\S+$/i.test(cleanUrl);
   const buyoutValue = parseInt(digitsOnly(buyout), 10) || 0;
   const sites = settings.cinemas.map((site) => ({ site, href: siteLink(site, pick) })).filter((x) => x.href);
   const label = { fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted, mb: 1 };

   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" slotProps={paper} scroll="body">
         <Box sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 2 }}>
               <Typography noWrap title={name} sx={{ flex: 1, fontWeight: 600, fontSize: 20, minWidth: 0 }}>
                  Где смотреть «{pick.name || name}»{pick.year ? `, ${pick.year}` : ""}
               </Typography>
               <IconBtn size="sm" tone="ghost" aria-label="Настройки" onClick={onSettings}>
                  <RiSettings3Line size={20} />
               </IconBtn>
               <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
                  <RiCloseLine size={22} />
               </IconBtn>
            </Stack>

            {/* Источники — первыми, с логотипами */}
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 1 }}>
               {sites.map(({ site, href }, i) => (
                  <Btn key={site.name + i} tone="soft" href={href} target="_blank" rel="noopener" startIcon={<SiteLogo site={site} />} endIcon={<RiExternalLinkLine size={15} />} sx={{ justifyContent: "flex-start", "& .MuiButton-endIcon": { ml: "auto" } }}>
                     {site.name}
                  </Btn>
               ))}
               {!sites.length && <Typography sx={{ color: color.muted, fontSize: 14 }}>Сайтов нет — добавь их в настройках.</Typography>}
            </Box>

            {/* Что смотреть — большими постерами */}
            <Typography sx={{ ...label, mt: 3 }}>Что смотреть</Typography>
            <Box component="form" onSubmit={(e) => (e.preventDefault(), search(query))} sx={{ display: "flex", gap: 1 }}>
               <Field value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Название фильма" inputProps={{ "aria-label": "Название фильма" }} sx={{ flex: 1 }} />
               <IconBtn type="submit" aria-label="Искать">
                  <RiSearch2Line size={20} />
               </IconBtn>
            </Box>
            {status && <Typography sx={{ color: color.muted, fontSize: 13, mt: 1 }}>{status}</Typography>}
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, minmax(0, 1fr))", sm: "repeat(auto-fill, minmax(128px, 1fr))" }, gap: { xs: 1, md: 1.5 }, mt: 1.5 }}>
               {results.map((r, i) => {
                  const on = chosen && chosen.name === r.name && chosen.kp === r.kp;
                  return (
                     <Box
                        key={(r.kp || r.name) + i}
                        component="button"
                        type="button"
                        onClick={() => setChosen(r)}
                        aria-pressed={on}
                        sx={{ p: 0, border: 0, bgcolor: "transparent", color: "inherit", font: "inherit", textAlign: "left", cursor: "pointer", minWidth: 0, "&:hover .poster": { transform: "translateY(-2px)" } }}
                     >
                        <Box
                           className="poster"
                           sx={{ position: "relative", aspectRatio: "2 / 3", borderRadius: `${radius.md}`, overflow: "hidden", bgcolor: color.cover, display: "grid", placeItems: "center", outline: on ? "3px solid" : "1px solid", outlineColor: on ? "primary.main" : alpha("#fff", 0.1), outlineOffset: on ? 2 : 0, transition: "transform .2s, outline-color .2s" }}
                        >
                           {r.poster ? <Box component="img" src={r.poster} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ position: "absolute", inset: 0, width: 1, height: 1, objectFit: "cover" }} /> : <RiFilmLine size={32} color={alpha("#fff", 0.3)} />}
                           {on && (
                              <Box sx={{ position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: "50%", display: "grid", placeItems: "center", bgcolor: "primary.main", color: "primary.contrastText" }}>
                                 <RiCheckLine size={18} />
                              </Box>
                           )}
                        </Box>
                        <Typography className="clamp-2" sx={{ fontWeight: 600, fontSize: 14, lineHeight: 1.25, mt: 0.75 }}>
                           {r.name}
                        </Typography>
                        <Typography sx={{ color: color.muted, fontSize: 12 }}>{[r.year, r.local ? "в каталоге" : r.kp && "Кинопоиск", lot && lot.kp && r.kp === lot.kp && "привязан"].filter(Boolean).join(" · ")}</Typography>
                     </Box>
                  );
               })}
            </Box>

            {lot && (
               <>
                  <Stack direction="row" sx={{ gap: 1, mt: 2, flexWrap: "wrap", alignItems: "center" }}>
                     <Btn tone="tonal" size="sm" disabled={!pick.kp || linked} startIcon={linked ? <RiCheckLine size={16} /> : <RiLinkM size={16} />} onClick={() => onLot(lot.id, { kp: pick.kp, poster: pick.poster || undefined, year: pick.year || undefined })}>
                        {linked ? "Привязан к лоту" : "Привязать к лоту"}
                     </Btn>
                     {lot.kp && (
                        <Btn tone="ghost" size="sm" onClick={() => onLot(lot.id, { kp: undefined, poster: undefined, year: undefined })}>
                           Отвязать
                        </Btn>
                     )}
                     <Typography sx={{ color: color.muted, fontSize: 12, flexBasis: "100%" }}>Привязка даёт лоту постер, а «Посмотреть» у победителя открывает страницу этого фильма.</Typography>
                  </Stack>

                  <Typography sx={{ ...label, mt: 3 }}>Лот «{lot.name}»</Typography>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "minmax(0, 1fr) 260px" }, gap: 2 }}>
                     <Box
                        component="form"
                        onSubmit={(e) => {
                           e.preventDefault();
                           if (urlOk) onLot(lot.id, { url: cleanUrl || undefined });
                        }}
                     >
                        <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 0.5 }}>Своя ссылка для «Посмотреть»</Typography>
                        <Stack direction="row" sx={{ gap: 1 }}>
                           <Field value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://… (пусто — сайт из настроек)" inputProps={{ "aria-label": "Своя ссылка лота", spellCheck: false }} sx={{ flex: 1, minWidth: 0, borderColor: urlOk ? undefined : color.red }} />
                           <Btn type="submit" tone="soft" disabled={!urlOk || cleanUrl === (lot.url || "")}>
                              Сохранить
                           </Btn>
                        </Stack>
                        {!urlOk && <Typography sx={{ color: "#ff6b6b", fontSize: 13, mt: 0.5 }}>Ссылка должна начинаться с http:// или https://</Typography>}
                     </Box>
                     <Box
                        component="form"
                        onSubmit={(e) => {
                           e.preventDefault();
                           onLot(lot.id, { buyout: buyoutValue > 0 ? buyoutValue : undefined });
                        }}
                     >
                        <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 0.5, display: "flex", alignItems: "center", gap: 0.5 }}>
                           <RiAuctionLine size={15} /> Выкуп лота, ₽
                        </Typography>
                        <Stack direction="row" sx={{ gap: 1 }}>
                           <Field value={buyout ? formatSum(buyoutValue) : ""} onChange={(e) => setBuyout(digitsOnly(e.target.value))} placeholder={settings.buyout ? `${formatSum(settings.buyout)} (общий)` : "без выкупа"} inputProps={{ inputMode: "numeric", "aria-label": "Выкуп лота" }} sx={{ flex: 1, minWidth: 0 }} />
                           <Btn type="submit" tone="soft" disabled={buyoutValue === (lot.buyout || 0)}>
                              OK
                           </Btn>
                        </Stack>
                     </Box>
                  </Box>
               </>
            )}
         </Box>
      </Dialog>
   );
}
