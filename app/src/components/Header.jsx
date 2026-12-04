/*
 * Шапка: слева вкладки (Главная · Каталог · АУК · Другое ▾), справа поиск и логотип.
 * «Другое» — меню с разделами: Стрим, Донат, Колёсный, лёгкая версия. Выбранная вкладка — просто белая, без подчёркивания.
 * Логотип — 3D-параллелепипед: раз в 10 секунд переворачивается и показывает слово (Каталог, Фильмы, Подкасты…),
 * потом возвращается. Ширина не меняется. При прокрутке вниз шапка прячется.
 * Класс mui-fixed: когда открыто окно и скролл страницы выключен, шапка не сдвигается.
 * На телефоне — компактная шапка сверху и панель разделов снизу, как в приложении.
 */
import { useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Drawer from "@mui/material/Drawer";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import { alpha } from "@mui/material/styles";
import { href } from "../lib/router.js";
import { gsap, useGSAP, ScrollTrigger, reducedMotion } from "../lib/gsap.js";
import { Btn, IconBtn, LinkRow, LinkIcon, SectionLabel, StreamerAvatar, color, font } from "../kit";
import { RiSearchLine, RiHome5Line, RiHome5Fill, RiMovie2Line, RiAuctionLine, RiApps2Line, RiExternalLinkLine, RiCheckLine, RiArrowDownSLine, RiLinksLine } from "../lib/icons.js";

// Лёгкая версия (lite/): собранное app лежит в /app/dist/, значит lite — на два уровня выше
export const LEGACY_URL = import.meta.env.VITE_LEGACY_URL || "/lite/";
const WHEEL_URL = "https://pointauc.com/";

// Разделы шапки — меняй тут
const NAV = [
   { page: "home", label: "Главная", icon: RiHome5Line, activeIcon: RiHome5Fill },
   { page: "catalog", label: "Каталог", icon: RiMovie2Line },
   { page: "auction", label: "АУК", icon: RiAuctionLine },
];

const activePage = (page) => (page === "watch" || page === "records" || page === "history" ? "catalog" : page);

// Слова, которые по очереди «заезжают» в логотип. Своё — brandWords в streamers.config.mjs
const BRAND_WORDS = ["Каталог", "Фильмы", "Подкасты", "Обзоры", "Игры"];
const BRAND_EVERY = 10; // секунд

export default function Header({ streamer, streamers, route, onSearch }) {
   const header = useRef(null);
   const [drawer, setDrawer] = useState(false);
   const [other, setOther] = useState(null);
   const [switcher, setSwitcher] = useState(null);
   const active = activePage(route.page);
   const groups = (streamer && streamer.links) || [];
   const many = streamers && streamers.length > 1;

   // Прячем шапку при прокрутке вниз (на аукционе не прячем — он на весь экран для OBS)
   useGSAP(
      () => {
         if (reducedMotion() || !header.current) return;
         const show = gsap.quickTo(header.current, "yPercent", { duration: 0.35, ease: "power3.out" });
         ScrollTrigger.create({
            start: 0,
            end: "max",
            onUpdate: (self) => show(self.direction === 1 && self.scroll() > 160 && route.page !== "auction" ? -100 : 0),
         });
      },
      { scope: header, dependencies: [Boolean(streamer), route.page] }
   );

   if (!streamer) return null;

   const brand = (
      <Stack
         direction="row"
         component={many ? "button" : "a"}
         href={many ? undefined : href(streamer.id)}
         onClick={many ? (e) => setSwitcher(e.currentTarget) : undefined}
         aria-label={many ? "Сменить стримера" : "На главную"}
         sx={{ alignItems: "center", height: 1, px: 1.5, color: "inherit", textDecoration: "none", border: 0, bgcolor: "transparent", cursor: "pointer", flex: "none" }}
      >
         <BrandText text={streamer.site || streamer.name} words={streamer.brandWords || BRAND_WORDS} />
      </Stack>
   );

   return (
      <>
         <Box
            ref={header}
            component="header"
            className="mui-fixed"
            sx={{
               position: "fixed",
               top: 0,
               left: 0,
               right: 0,
               zIndex: 1100,
               height: "var(--header-h)",
               pl: { xs: 1.5, md: 1.5 },
               pr: { xs: "1px", md: "1px" },
               display: "flex",
               alignItems: "center",
               gap: 1,
               bgcolor: alpha("#000", 0.86),
               backdropFilter: "blur(12px)",
               borderBottom: `1px solid ${color.border}`,
            }}
         >
            {/* Телефон: логотип слева */}
            <Box sx={{ display: { xs: "block", md: "none" }, minWidth: 0 }}>{brand}</Box>

            {/* Компьютер: вкладки. Выбранная — белая, остальные серые, без подчёркивания */}
            <Box component="nav" aria-label="Разделы" sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", height: 1, gap: 0.5 }}>
               {NAV.map((item) => (
                  <Btn
                     key={item.page}
                     tone="ghost"
                     href={href(streamer.id, item.page)}
                     aria-current={active === item.page ? "page" : undefined}
                     sx={{ fontSize: 18, px: 1, color: active === item.page ? "#fff" : color.dim, bgcolor: "transparent", "&:hover": { color: "#fff", bgcolor: "transparent" } }}
                  >
                     {item.label}
                  </Btn>
               ))}
               <Btn
                  tone="ghost"
                  onClick={(e) => setOther(e.currentTarget)}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(other)}
                  endIcon={<RiArrowDownSLine size={18} />}
                  sx={{ fontSize: 18, px: 1, color: other ? "#fff" : color.dim, bgcolor: "transparent", "&:hover": { color: "#fff", bgcolor: "transparent" } }}
               >
                  Другое
               </Btn>
            </Box>

            <Box sx={{ flex: 1 }} />

            <IconBtn tone="ghost" aria-label="Поиск (/)" title="Поиск (/)" onClick={onSearch}>
               <RiSearchLine size={22} />
            </IconBtn>

            <Box sx={{ display: { xs: "none", md: "block" } }}>{brand}</Box>
         </Box>

         {/* Телефон: панель разделов снизу */}
         <Box
            component="nav"
            aria-label="Разделы"
            className="mui-fixed"
            sx={{
               display: { xs: "flex", md: "none" },
               position: "fixed",
               left: 0,
               right: 0,
               bottom: 0,
               zIndex: 1100,
               height: "var(--bottom-nav-h)",
               pb: "env(safe-area-inset-bottom)",
               bgcolor: alpha("#000", 0.92),
               backdropFilter: "blur(12px)",
               borderTop: `1px solid ${color.border}`,
            }}
         >
            {NAV.map((item) => {
               const isActive = active === item.page;
               const Icon = isActive && item.activeIcon ? item.activeIcon : item.icon;
               return <BottomButton key={item.page} href={href(streamer.id, item.page)} active={isActive} icon={<Icon size={22} />} label={item.label} />;
            })}
            <BottomButton onClick={() => setDrawer(true)} icon={<RiApps2Line size={22} />} label="Ещё" />
         </Box>

         {/* «Ещё» на телефоне: все ссылки */}
         <Drawer
            anchor="bottom"
            open={drawer}
            onClose={() => setDrawer(false)}
            slotProps={{ paper: { sx: { bgcolor: color.bg, borderTop: `1px solid ${color.border}`, borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: "82vh", pb: "env(safe-area-inset-bottom)" } } }}
         >
            <Box sx={{ width: 40, height: 4, borderRadius: 2, bgcolor: alpha("#fff", 0.2), mx: "auto", mt: 1.5 }} />
            <Box sx={{ px: 2, pb: 3, overflowY: "auto" }}>
               <Stack sx={{ gap: 0.5, mt: 2 }}>
                  <LinkRow href={WHEEL_URL} icon="link">
                     Колёсный
                  </LinkRow>
                  <Btn tone="soft" href={href(streamer.id, "records")} onClick={() => setDrawer(false)} sx={{ justifyContent: "flex-start", height: 52, fontSize: 17 }}>
                     Все записи стримов
                  </Btn>
                  <Btn tone="soft" href={LEGACY_URL} endIcon={<RiExternalLinkLine size={16} />} sx={{ justifyContent: "flex-start", height: 52, fontSize: 17 }}>
                     Лёгкая версия сайта
                  </Btn>
               </Stack>
               {groups.map((group) => (
                  <Box key={group.title}>
                     <SectionLabel>{group.title}</SectionLabel>
                     <Stack sx={{ gap: 0.5 }}>
                        {group.items.map((link) => (
                           <LinkRow key={link.url + link.name} href={link.url} icon={link.icon} note={link.note}>
                              {link.name}
                           </LinkRow>
                        ))}
                     </Stack>
                  </Box>
               ))}
            </Box>
         </Drawer>

         {/* «Другое»: разделы Стрим и Донат (ссылки), Колёсный, лёгкая версия */}
         <Menu anchorEl={other} open={Boolean(other)} onClose={() => setOther(null)} slotProps={{ paper: { sx: { minWidth: 280, maxHeight: "80vh" } } }}>
            {[
               ...["Стрим", "Донат"]
                  .map((title) => groups.find((g) => g.title === title))
                  .filter(Boolean)
                  .flatMap((g) => [
                     <ListSubheader key={"h:" + g.title} sx={{ bgcolor: "transparent", lineHeight: "32px", fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted }}>
                        {g.title}
                     </ListSubheader>,
                     ...g.items.map((link) => (
                        <MenuItem key={g.title + link.url + link.name} component="a" href={link.url} target="_blank" rel="noopener" onClick={() => setOther(null)} sx={{ opacity: link.note ? 0.55 : 1 }}>
                           <LinkIcon icon={link.icon} size={20} />
                           <ListItemText primary={link.name} secondary={link.note} slotProps={{ primary: { sx: { fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }} />
                        </MenuItem>
                     )),
                  ]),
               <ListSubheader key="h:other" sx={{ bgcolor: "transparent", lineHeight: "32px", fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: color.muted }}>
                  Ещё
               </ListSubheader>,
               <MenuItem key="wheel" component="a" href={WHEEL_URL} target="_blank" rel="noopener" onClick={() => setOther(null)}>
                  <RiLinksLine size={20} />
                  <ListItemText primary="Колёсный" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
               </MenuItem>,
               <MenuItem key="lite" component="a" href={LEGACY_URL} onClick={() => setOther(null)}>
                  <RiExternalLinkLine size={20} />
                  <ListItemText primary="Лёгкая версия сайта" slotProps={{ primary: { sx: { fontSize: 14 } } }} />
               </MenuItem>,
            ]}
         </Menu>

         {/* Выбор стримера (если их несколько) */}
         <Menu anchorEl={switcher} open={Boolean(switcher)} onClose={() => setSwitcher(null)}>
            {(streamers || []).map((s) => (
               <MenuItem key={s.id} component="a" href={href(s.id)} onClick={() => setSwitcher(null)} selected={s.id === streamer.id} sx={{ minWidth: 240 }}>
                  <StreamerAvatar streamer={s} size={28} />
                  <ListItemText primary={s.name} secondary={s.counts ? `${s.counts.streams} записей` : s.handle} />
                  {s.id === streamer.id && <RiCheckLine size={18} />}
               </MenuItem>
            ))}
         </Menu>
      </>
   );
}

/*
 * Логотип «ЖМИЛЕВСКИЙ.РФ» — 3D-параллелепипед: спереди логотип, снизу — грань со словом.
 * Раз в BRAND_EVERY секунд брусок переворачивается вперёд (слово встаёт лицом), держится пару секунд
 * и переворачивается обратно. Ширина всегда как у логотипа: длинное слово чуть уменьшается.
 */
function BrandText({ text, words }) {
   const box = useRef(null);

   useLayoutEffect(() => {
      const el = box.current;
      if (!el || reducedMotion() || !words.length) return;
      const prism = el.querySelector("[data-prism]");
      const logo = el.querySelector("[data-brand-logo]");
      const word = el.querySelector("[data-brand-word]");
      let n = 0;
      let tl = null;
      const play = () => {
         const half = el.offsetHeight / 2;
         el.style.setProperty("--half", half + "px");
         word.firstChild.textContent = words[n++ % words.length];
         const fit = Math.min(1, (logo.offsetWidth - 8) / Math.max(1, word.firstChild.offsetWidth));
         word.firstChild.style.transform = `scale(${fit})`;
         tl = gsap
            .timeline()
            .set(prism, { z: -half, transformOrigin: "50% 50%" })
            .to(prism, { rotationX: 90, duration: 0.9, ease: "power3.inOut" })
            .to(prism, { rotationX: 0, duration: 0.9, ease: "power3.inOut" }, "+=2")
            .set(prism, { clearProps: "transform" });
      };
      const timer = setInterval(play, BRAND_EVERY * 1000);
      return () => {
         clearInterval(timer);
         if (tl) tl.kill();
         gsap.set(prism, { clearProps: "transform" });
      };
   }, [words]);

   const face = { fontFamily: font.display, fontSize: { xs: 20, md: 28 }, lineHeight: 1, letterSpacing: "1.5px", textTransform: "uppercase", whiteSpace: "nowrap", pt: "6px", pb: "2px" };
   return (
      <Box ref={box} component="span" sx={{ position: "relative", display: "block", perspective: "600px", flex: "none" }}>
         <Box data-prism component="span" sx={{ position: "relative", display: "block", transformStyle: "preserve-3d" }}>
            <Typography component="span" data-brand-logo sx={{ ...face, display: "block", transform: "translateZ(var(--half, 0px))", backfaceVisibility: "hidden" }}>
               {text}
            </Typography>
            <Typography
               component="span"
               aria-hidden
               data-brand-word
               sx={{ ...face, position: "absolute", inset: 0, display: "flex", justifyContent: "center", transform: "rotateX(-90deg) translateZ(var(--half, 0px))", backfaceVisibility: "hidden", color: "primary.main" }}
            >
               <span style={{ display: "inline-block", transformOrigin: "50% 60%" }}>{words[0]}</span>
            </Typography>
         </Box>
      </Box>
   );
}

function BottomButton({ href: link, onClick, active, icon, label }) {
   return (
      <Box
         component={link ? "a" : "button"}
         href={link}
         onClick={onClick}
         aria-current={active ? "page" : undefined}
         sx={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 0.25,
            border: 0,
            bgcolor: "transparent",
            font: "inherit",
            fontSize: 11,
            fontWeight: 600,
            textDecoration: "none",
            color: active ? color.text : color.muted,
            cursor: "pointer",
            WebkitTapHighlightColor: "transparent",
            "&:active": { transform: "scale(0.94)" },
            transition: "transform .1s, color .2s",
         }}
      >
         {icon}
         {label}
      </Box>
   );
}
