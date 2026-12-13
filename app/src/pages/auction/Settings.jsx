/*
 * Настройки аукциона — одно окно, все настройки общие (zhmil.auction-settings, фон — zhmil.auction-bg):
 *   Таймер (длительность по умолчанию, размер) · Лоты (сколько строк, выкуп) · Комментарий (размер текста, строки,
 *   выравнивание — от размера таймера не зависит) · Правила (текст, «Вывести» — рядом с комментарием) · Фон ·
 *   Ссылки на сайты (адреса видны целиком, какой открывает «Посмотреть») · Ключ Кинопоиска ·
 *   Экспорт и импорт — файлом или текстом.
 */
import { useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import Dialog from "@mui/material/Dialog";
import useMediaQuery from "@mui/material/useMediaQuery";
import { Btn, IconBtn, Field, Segmented, Switch, AuctionBackdrop, color, radius } from "../../kit";
import { DecorDialog } from "../../components/DecorEditor.jsx";
import { CINEMAS, DEFAULT_SETTINGS, exportSettings, importSettings, formatSum } from "./model.js";
import { paper } from "./Dialogs.jsx";
import { RiCloseLine, RiAddLine, RiEyeLine, RiEyeOffLine, RiDownload2Line, RiUpload2Line, RiFileCopyLine, RiCheckLine, RiImageAddLine, RiDeleteBin6Line } from "../../lib/icons.js";

function Section({ title, note, children }) {
   return (
      <Box component="section" sx={{ py: 2.5, borderTop: `1px solid ${color.border}`, "&:first-of-type": { borderTop: 0, pt: 1 } }}>
         <Typography sx={{ fontWeight: 700, fontSize: 17 }}>{title}</Typography>
         {note && <Typography sx={{ color: color.muted, fontSize: 13, mt: 0.25 }}>{note}</Typography>}
         <Stack sx={{ gap: 1.5, mt: 1.5 }}>{children}</Stack>
      </Box>
   );
}

// Строка: подпись слева, управление справа (на телефоне — под подписью)
function Line({ label, note, children }) {
   return (
      <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: { xs: 0.75, sm: 2 }, alignItems: { xs: "stretch", sm: "center" }, justifyContent: "space-between" }}>
         <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 15, fontWeight: 500 }}>{label}</Typography>
            {note && <Typography sx={{ color: color.muted, fontSize: 12.5 }}>{note}</Typography>}
         </Box>
         <Box sx={{ flex: "none", display: "flex", justifyContent: { xs: "flex-start", sm: "flex-end" } }}>{children}</Box>
      </Stack>
   );
}

// Число со стрелками − / +. Впечатать можно любое — границы применяются, когда уходишь из поля (или Enter)
function Stepper({ value, min, max, step = 1, unit, onChange, label, wide = false }) {
   const [draft, setDraft] = useState(null);
   const set = (v) => onChange(Math.min(max, Math.max(min, v)));
   const show = (v) => (wide ? formatSum(v) : String(v));
   const commit = () => {
      if (draft === null) return;
      const n = parseInt(draft.replace(/\D/g, ""), 10);
      if (Number.isFinite(n)) set(n);
      setDraft(null);
   };
   return (
      <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
         <IconBtn size="sm" aria-label={`${label}: меньше`} disabled={value <= min} onClick={() => set(value - step)}>
            −
         </IconBtn>
         <Field
            size="sm"
            value={draft ?? show(value)}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d\s ]/g, ""))}
            onBlur={commit}
            onKeyDown={(e) => e.key === "Enter" && commit()}
            inputProps={{ inputMode: "numeric", "aria-label": label, style: { textAlign: "center" } }}
            sx={{ width: wide ? 104 : 64, px: 0.5, fontVariantNumeric: "tabular-nums" }}
         />
         <IconBtn size="sm" aria-label={`${label}: больше`} disabled={value >= max} onClick={() => set(value + step)}>
            +
         </IconBtn>
         {unit && <Typography sx={{ color: color.muted, fontSize: 14, ml: 0.5 }}>{unit}</Typography>}
      </Stack>
   );
}

// Многострочное поле — длинные адреса видны целиком, переносятся
function TextArea({ value, onChange, placeholder, label, rows = 1, mono = false, sx }) {
   return (
      <InputBase
         value={value}
         onChange={(e) => onChange(e.target.value)}
         placeholder={placeholder}
         multiline
         minRows={rows}
         fullWidth
         slotProps={{ input: { "aria-label": label, spellCheck: false } }}
         sx={{
            px: 1.5,
            py: 1,
            bgcolor: color.surface,
            border: `2px solid ${color.surface}`,
            borderRadius: `${radius.sm}`,
            color: color.textSoft,
            fontSize: 14,
            lineHeight: 1.4,
            wordBreak: "break-all",
            fontFamily: mono ? "ui-monospace, SFMono-Regular, Consolas, monospace" : "inherit",
            "&.Mui-focused": { borderColor: "primary.main" },
            ...sx,
         }}
      />
   );
}

// Картинка → JPEG до 1920 px (data URL), чтобы влезла в память браузера
function shrinkImage(file) {
   return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
         const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
         const canvas = document.createElement("canvas");
         canvas.width = Math.round(image.width * scale);
         canvas.height = Math.round(image.height * scale);
         canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
         URL.revokeObjectURL(image.src);
         resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = () => reject(new Error("Это не картинка"));
      image.src = URL.createObjectURL(file);
   });
}

// Пока открыты настройки, аукцион за окном размыт и затемнён — как в онлайн-кинотеатрах
const BLUR_BACKDROP = { bgcolor: "rgba(0, 0, 0, 0.55)", backdropFilter: "blur(28px) saturate(0.6)", WebkitBackdropFilter: "blur(28px) saturate(0.6)" };

export default function SettingsDialog({ open, settings, background, decor, siteDecor, onChange, onBackground, onDecor, onClose }) {
   const mobile = useMediaQuery("(max-width:600px)");
   const [showKey, setShowKey] = useState(false);
   const [bgUrl, setBgUrl] = useState("");
   const [bgError, setBgError] = useState("");
   const [importText, setImportText] = useState("");
   const [importOpen, setImportOpen] = useState(false);
   const [message, setMessage] = useState(null); // { ok, text } — итог экспорта/импорта
   const [decorOpen, setDecorOpen] = useState(false);
   const fileInput = useRef(null);
   const imageInput = useRef(null);

   const set = (changes) => onChange({ ...settings, ...changes });
   const setComment = (changes) => set({ comment: { ...settings.comment, ...changes } });
   const sites = settings.cinemas;
   const setSite = (i, changes) => set({ cinemas: sites.map((c, j) => (j === i ? { ...c, ...changes } : c)) });
   const openSite = sites.some((c) => c.name === settings.openSite) ? settings.openSite : sites[0] && sites[0].name;

   const saveBackground = (value) => {
      const ok = onBackground(value);
      setBgError(ok === false ? "Картинка не поместилась в память браузера — возьми поменьше" : "");
   };
   const pickImage = async (file) => {
      if (!file) return;
      try {
         saveBackground(await shrinkImage(file));
      } catch (error) {
         setBgError(error.message);
      }
   };

   const exported = () => exportSettings(settings, background, decor);
   const download = () => {
      const blob = new Blob([exported()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `zhmil-auction-settings-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setMessage({ ok: true, text: "Файл с настройками скачан" });
   };
   const copy = async () => {
      try {
         await navigator.clipboard.writeText(exported());
         setMessage({ ok: true, text: "Настройки скопированы текстом — вставь их в «Импорт» на другом компьютере" });
      } catch {
         setImportOpen(true);
         setImportText(exported());
         setMessage({ ok: false, text: "Браузер не дал скопировать — текст ниже, скопируй его сам" });
      }
   };
   const apply = (source) => {
      const result = importSettings(source, settings);
      if (result.error) return setMessage({ ok: false, text: result.error });
      onChange(result.settings);
      if (result.background !== undefined) onBackground(result.background);
      if (result.decor !== undefined) onDecor(result.decor);
      setImportText("");
      setImportOpen(false);
      setMessage({ ok: true, text: "Настройки загружены" });
   };
   const readFile = (file) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => apply(String(reader.result || ""));
      reader.onerror = () => setMessage({ ok: false, text: "Файл не прочитался" });
      reader.readAsText(file);
   };

   return (
      <Dialog open={open} onClose={onClose} fullWidth maxWidth="md" fullScreen={mobile} slotProps={{ ...paper, backdrop: { sx: BLUR_BACKDROP } }} scroll="paper">
         <Stack direction="row" sx={{ alignItems: "center", px: 2.5, py: 1.75, borderBottom: `1px solid ${color.border}` }}>
            <Typography sx={{ flex: 1, fontWeight: 700, fontSize: 20 }}>Настройки аукциона</Typography>
            <IconBtn size="sm" tone="ghost" aria-label="Закрыть" onClick={onClose}>
               <RiCloseLine size={22} />
            </IconBtn>
         </Stack>
         <Box sx={{ px: 2.5, pb: 3, overflowY: "auto" }}>
            <Section title="Таймер">
               <Line label="Длительность по умолчанию" note="С неё начинается новый аук, к ней возвращает «Сброс»">
                  <Stepper label="Минут" value={settings.durationMin} min={1} max={600} unit="мин" onChange={(durationMin) => set({ durationMin })} />
               </Line>
               <Line label="Размер таймера" note="Только цифры таймера — комментарий не меняется">
                  <Segmented size="sm" value={settings.timerScale} onChange={(timerScale) => set({ timerScale })} options={[70, 85, 100, 120, 140].map((v) => ({ value: v, label: `${v}%` }))} />
               </Line>
            </Section>

            <Section title="Лоты">
               <Line label="Пустых лотов" note="Сколько строк видно, пока лотов меньше. Одна пустая строка для нового лота есть всегда">
                  <Stepper label="Пустых лотов" value={settings.blankLots} min={1} max={30} onChange={(blankLots) => set({ blankLots })} />
               </Line>
               <Line label="Выкуп" note={settings.buyout ? `Лот, набравший ${formatSum(settings.buyout)} ₽, сразу побеждает. Свой выкуп лота — в 🎞 у лота` : "Выкупа нет — побеждает тот, кто первый, когда кончится таймер"}>
                  <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
                     <Switch checked={settings.buyout > 0} onChange={(on) => set({ buyout: on ? DEFAULT_SETTINGS.buyout : 0 })} aria-label="Выкуп" />
                     {settings.buyout > 0 && <Stepper label="Выкуп, ₽" value={settings.buyout} min={100} max={10000000} step={1000} unit="₽" wide onChange={(buyout) => set({ buyout })} />}
                  </Stack>
               </Line>
            </Section>

            <Section title="Комментарий над таймером">
               <Line label="Размер текста">
                  <Segmented size="sm" value={settings.comment.size} onChange={(size) => setComment({ size })} options={[18, 22, 28, 34, 40].map((v) => ({ value: v, label: `${v}` }))} />
               </Line>
               <Line label="Строк, не больше">
                  <Segmented size="sm" value={settings.comment.lines} onChange={(lines) => setComment({ lines })} options={[1, 2, 3, 4].map((v) => ({ value: v, label: String(v) }))} />
               </Line>
               <Line label="Выравнивание">
                  <Segmented
                     size="sm"
                     value={settings.comment.align}
                     onChange={(align) => setComment({ align })}
                     options={[
                        { value: "center", label: "По центру" },
                        { value: "left", label: "Слева" },
                     ]}
                  />
               </Line>
            </Section>

            <Section title="Правила аукциона" note="«Вывести» — правила встают рядом с комментарием, над таймером (кнопка есть и в блоке «Камера и настройки»). В окне «ПРАВИЛ НЕ ЗНАЛ» они видны всегда">
               <TextArea value={settings.rules} onChange={(rules) => set({ rules })} placeholder={"Например:\n1 ₽ = 1 голос · донат после конца таймера не считается · один фильм — один лот"} label="Правила аукциона" rows={3} />
               <Box>
                  <Btn size="sm" tone={settings.showRules ? "tonal" : "soft"} disabled={!settings.rules.trim()} aria-pressed={settings.showRules} onClick={() => set({ showRules: !settings.showRules })}>
                     {settings.showRules ? "Убрать с экрана" : "Вывести"}
                  </Btn>
               </Box>
            </Section>

            <Section title="Фон" note="Картинка или узор из Telegram под всем аукционом, приглушённые. Хранится в этом браузере">
               <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, alignItems: { xs: "stretch", sm: "flex-start" } }}>
                  <Box sx={{ width: { xs: 1, sm: 200 }, flex: "none", aspectRatio: "16 / 9", borderRadius: `${radius.md}`, overflow: "hidden", bgcolor: color.surface, display: "grid", placeItems: "center", border: `1px solid ${color.border}` }}>
                     {background ? <Box component="img" src={background} alt="Фон аукциона" sx={{ width: 1, height: 1, objectFit: "cover" }} /> : <Typography sx={{ color: color.muted, fontSize: 13 }}>Без картинки</Typography>}
                  </Box>
                  <Stack sx={{ gap: 1, flex: 1, minWidth: 0 }}>
                     <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                        <input ref={imageInput} type="file" accept="image/*" hidden onChange={(e) => (pickImage(e.target.files[0]), (e.target.value = ""))} />
                        <Btn size="sm" tone="soft" startIcon={<RiImageAddLine size={16} />} onClick={() => imageInput.current.click()}>
                           {background ? "Другая картинка" : "Загрузить картинку"}
                        </Btn>
                        {background && (
                           <Btn size="sm" tone="danger" startIcon={<RiDeleteBin6Line size={16} />} onClick={() => saveBackground("")}>
                              Убрать
                           </Btn>
                        )}
                     </Stack>
                     <Box
                        component="form"
                        onSubmit={(e) => {
                           e.preventDefault();
                           if (!/^https?:\/\/\S+$/i.test(bgUrl.trim())) return setBgError("Нужна ссылка на картинку: https://…");
                           saveBackground(bgUrl.trim());
                           setBgUrl("");
                        }}
                        sx={{ display: "flex", gap: 1 }}
                     >
                        <Field size="sm" value={bgUrl} onChange={(e) => setBgUrl(e.target.value)} placeholder="или ссылка на картинку https://…" inputProps={{ "aria-label": "Ссылка на картинку фона", spellCheck: false }} sx={{ flex: 1 }} />
                        <Btn size="sm" tone="soft" type="submit" disabled={!bgUrl.trim()}>
                           Поставить
                        </Btn>
                     </Box>
                     {bgError && <Typography sx={{ color: "#ff6b6b", fontSize: 13 }}>{bgError}</Typography>}
                  </Stack>
               </Stack>
               {/* Узор из Telegram: лого в центре и 2–5 эмодзи, стикеров или гифок кольцами (lib/decor.js) */}
               <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, mt: 2, alignItems: { xs: "stretch", sm: "center" } }}>
                  <AuctionBackdrop decor={decor || siteDecor} sx={{ width: { xs: 1, sm: 200 }, flex: "none", aspectRatio: "16 / 9", borderRadius: `${radius.md}`, border: `1px solid ${color.border}`, display: "grid", placeItems: "center" }}>
                     {!decor && !siteDecor && <Typography sx={{ color: color.muted, fontSize: 13, position: "relative" }}>Без узора</Typography>}
                  </AuctionBackdrop>
                  <Stack sx={{ gap: 1, flex: 1, minWidth: 0 }}>
                     <Typography sx={{ fontWeight: 600, fontSize: 15 }}>Узор из Telegram</Typography>
                     <Typography sx={{ color: color.muted, fontSize: 13 }}>
                        {background ? "Сейчас стоит картинка — она главнее узора. " : ""}
                        {decor ? "Свой узор — в этом браузере." : siteDecor ? "Сейчас — общий узор сайта. Можно поставить свой." : "Лого и 2–5 эмодзи, стикеров или гифок кольцами вокруг него."}
                     </Typography>
                     <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                        <Btn size="sm" tone="soft" onClick={() => setDecorOpen(true)}>
                           {decor ? "Поменять узор…" : "Свой узор…"}
                        </Btn>
                        {decor && (
                           <Btn size="sm" tone="danger" startIcon={<RiDeleteBin6Line size={16} />} onClick={() => onDecor(null)}>
                              Убрать
                           </Btn>
                        )}
                     </Stack>
                  </Stack>
               </Stack>
               <DecorDialog open={decorOpen} title="Узор для фона аукциона" value={decor} onChange={onDecor} onClose={() => setDecorOpen(false)} preview={(value) => <AuctionBackdrop decor={value} sx={{ aspectRatio: "16 / 9", borderRadius: `${radius.sm}`, border: `1px solid ${color.border}` }} />} />
            </Section>

            <Section title="Ссылки на сайты" note={"Где смотреть лоты. {name} — название лота, {kp} — номер на Кинопоиске; второй адрес — когда номер известен. Отмеченный сайт открывает кнопка «Посмотреть» у победителя"}>
               {sites.map((site, i) => {
                  const main = site.name === openSite;
                  return (
                     <Box key={i} sx={{ p: 1.5, borderRadius: `${radius.md}`, border: `1px solid ${main ? "var(--md-sys-color-primary)" : color.border}`, bgcolor: main ? "color-mix(in srgb, var(--md-sys-color-primary) 7%, transparent)" : "transparent" }}>
                        <Stack direction="row" sx={{ gap: 1, alignItems: "center", mb: 1 }}>
                           <Field size="sm" value={site.name} onChange={(e) => set({ cinemas: sites.map((c, j) => (j === i ? { ...c, name: e.target.value } : c)), ...(main ? { openSite: e.target.value } : {}) })} inputProps={{ "aria-label": "Название сайта" }} sx={{ width: { xs: 1, sm: 200 }, flex: { xs: 1, sm: "none" } }} />
                           <Btn size="sm" tone={main ? "tonal" : "ghost"} startIcon={main ? <RiCheckLine size={16} /> : null} onClick={() => set({ openSite: site.name })} aria-pressed={main} sx={{ flex: "none" }}>
                              {main ? "Для «Посмотреть»" : "Сделать основным"}
                           </Btn>
                           <Box sx={{ flex: 1, display: { xs: "none", sm: "block" } }} />
                           <IconBtn size="sm" tone="ghost" aria-label={`Убрать ${site.name}`} onClick={() => set({ cinemas: sites.filter((_, j) => j !== i) })}>
                              <RiCloseLine size={18} />
                           </IconBtn>
                        </Stack>
                        <Stack sx={{ gap: 0.75 }}>
                           <TextArea value={site.url} onChange={(url) => setSite(i, { url })} placeholder="https://site.ru/search?q={name}" label={`${site.name}: адрес по названию`} mono />
                           <TextArea value={site.kpUrl || ""} onChange={(kpUrl) => setSite(i, { kpUrl: kpUrl || undefined })} placeholder="необязательно: адрес по номеру КП, https://…/{kp}/" label={`${site.name}: адрес по номеру Кинопоиска`} mono sx={{ fontSize: 13, opacity: site.kpUrl ? 1 : 0.75 }} />
                        </Stack>
                     </Box>
                  );
               })}
               <Stack direction="row" sx={{ gap: 1 }}>
                  <Btn size="sm" tone="soft" startIcon={<RiAddLine size={16} />} onClick={() => set({ cinemas: [...sites, { name: "Другой сайт", url: "https://" }] })}>
                     Добавить сайт
                  </Btn>
                  <Btn size="sm" tone="ghost" onClick={() => set({ cinemas: CINEMAS, openSite: DEFAULT_SETTINGS.openSite })}>
                     Вернуть как было
                  </Btn>
               </Stack>
            </Section>

            <Section title="Ключ Кинопоиска" note="Нужен для поиска фильмов в «Где смотреть», если сайт открыт не через npm start (там ключ берётся из .env). Бот @poiskkinodev_bot. Хранится только в этом браузере и в экспорт не попадает">
               <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                  <Field
                     type={showKey ? "text" : "password"}
                     value={settings.kpToken}
                     onChange={(e) => set({ kpToken: e.target.value.trim() })}
                     placeholder="XXXXXXX-XXXXXXX-XXXXXXX-XXXXXXX"
                     inputProps={{ "aria-label": "Ключ Кинопоиска", autoComplete: "off", spellCheck: false }}
                     sx={{ flex: 1 }}
                  />
                  <IconBtn aria-label={showKey ? "Скрыть ключ" : "Показать ключ"} onClick={() => setShowKey(!showKey)}>
                     {showKey ? <RiEyeOffLine size={20} /> : <RiEyeLine size={20} />}
                  </IconBtn>
               </Stack>
            </Section>

            <Section title="Экспорт и импорт" note="Все настройки выше (и фон) — файлом или текстом: перенести на другой компьютер, поделиться, вернуть свои">
               <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
                  <Btn size="sm" tone="soft" startIcon={<RiDownload2Line size={16} />} onClick={download}>
                     Скачать файл
                  </Btn>
                  <Btn size="sm" tone="soft" startIcon={<RiFileCopyLine size={16} />} onClick={copy}>
                     Скопировать текстом
                  </Btn>
                  <input ref={fileInput} type="file" accept=".json,application/json,text/plain" hidden onChange={(e) => (readFile(e.target.files[0]), (e.target.value = ""))} />
                  <Btn size="sm" tone="soft" startIcon={<RiUpload2Line size={16} />} onClick={() => fileInput.current.click()}>
                     Загрузить файл
                  </Btn>
                  <Btn size="sm" tone={importOpen ? "tonal" : "soft"} onClick={() => setImportOpen(!importOpen)} aria-expanded={importOpen}>
                     Вставить текст
                  </Btn>
               </Stack>
               {importOpen && (
                  <Stack sx={{ gap: 1 }}>
                     <TextArea value={importText} onChange={setImportText} placeholder='{ "type": "zhmil-auction-settings", … }' label="Текст настроек" rows={5} mono sx={{ fontSize: 12.5 }} />
                     <Stack direction="row" sx={{ gap: 1 }}>
                        <Btn size="sm" tone="accent" disabled={!importText.trim()} onClick={() => apply(importText)}>
                           Применить
                        </Btn>
                        <Btn size="sm" tone="ghost" onClick={() => (setImportOpen(false), setImportText(""))}>
                           Отмена
                        </Btn>
                     </Stack>
                  </Stack>
               )}
               {message && (
                  <Typography role="status" sx={{ fontSize: 13.5, color: message.ok ? "#4ade80" : "#ff6b6b" }}>
                     {message.text}
                  </Typography>
               )}
               <Box>
                  <Btn
                     size="sm"
                     tone="ghost"
                     onClick={() => {
                        onChange({ ...DEFAULT_SETTINGS, kpToken: settings.kpToken });
                        setMessage({ ok: true, text: "Настройки сброшены (ключ Кинопоиска и фон не тронуты)" });
                     }}
                  >
                     Сбросить настройки
                  </Btn>
               </Box>
            </Section>
         </Box>
      </Dialog>
   );
}
