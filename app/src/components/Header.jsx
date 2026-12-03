/*
 * Шапка как в lite: слева вкладки (Главная · Каталог · АУК · Колёсный),
 * справа «Стрим ▾», «Донат ▾», поиск и логотип со стикерами.
 * Подчёркивание активной вкладки переезжает (GSAP), при прокрутке вниз шапка прячется.
 * На телефоне — компактная шапка сверху и панель разделов снизу, как в приложении.
 */
import { useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Drawer from "@mui/material/Drawer";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import ListItemText from "@mui/material/ListItemText";
import { alpha } from "@mui/material/styles";
import { href } from "../lib/router.js";
import { gsap, useGSAP, ScrollTrigger, reducedMotion } from "../lib/gsap.js";
import { Btn, IconBtn, LinksDropdown, LinkRow, SectionLabel, Sticker, StreamerAvatar, color, font } from "../kit";
import { RiSearchLine, RiHome5Line, RiHome5Fill, RiMovie2Line, RiAuctionLine, RiApps2Line, RiExternalLinkLine, RiCheckLine } from "../lib/icons.js";

// Лёгкая версия (lite/): собранное app лежит в /app/dist/, значит lite — на два уровня выше
export const LEGACY_URL = import.meta.env.VITE_LEGACY_URL || "../../lite/";
const WHEEL_URL = "https://pointauc.com/";

// Разделы шапки — меняй тут
const NAV = [
   { page: "home", label: "Главная", icon: RiHome5Line, activeIcon: RiHome5Fill },
   { page: "catalog", label: "Каталог", icon: RiMovie2Line },
   { page: "auction", label: "АУК", icon: RiAuctionLine },
];

const activePage = (page) => (page === "watch" || page === "records" ? "catalog" : page);

export default function Header({ streamer, streamers, route, onSearch }) {
   const header = useRef(null);
   const nav = useRef(null);
   const underline = useRef(null);
   const [drawer, setDrawer] = useState(false);
   const [switcher, setSwitcher] = useState(null);
   const active = activePage(route.page);
   const groups = (streamer && streamer.links) || [];
   const many = streamers && streamers.length > 1;

   // Подчёркивание активной вкладки переезжает к ней
   useGSAP(
      () => {
         const target = nav.current && nav.current.querySelector(`[data-page="${active}"]`);
         if (!underline.current) return;
         if (!target) return gsap.to(underline.current, { autoAlpha: 0, duration: 0.2 });
         const props = { x: target.offsetLeft + 8, width: target.offsetWidth - 16, autoAlpha: 1 };
         if (reducedMotion()) gsap.set(underline.current, props);
         else gsap.to(underline.current, { ...props, duration: 0.45, ease: "power3.inOut" });
      },
      { dependencies: [active, streamer && streamer.id], scope: header }
   );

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
         sx={{ alignItems: "center", gap: 0.5, color: "inherit", textDecoration: "none", border: 0, bgcolor: "transparent", p: 0, cursor: "pointer", flex: "none" }}
      >
         <Sticker name="lnr" size={36} sx={{ display: { xs: "none", lg: "block" } }} />
         <Sticker name="dnr" size={36} sx={{ display: { xs: "none", sm: "block" } }} />
         <Typography component="span" sx={{ fontFamily: font.display, fontSize: { xs: 20, md: 28 }, lineHeight: 1, letterSpacing: "1.5px", textTransform: "uppercase", pt: "6px", px: 0.5 }}>
            {streamer.site || streamer.name}
         </Typography>
         <Sticker name="rf" size={36} />
      </Stack>
   );

   return (
      <>
         <Box
            ref={header}
            component="header"
            sx={{
               position: "fixed",
               top: 0,
               left: 0,
               right: 0,
               zIndex: 1100,
               height: "var(--header-h)",
               pl: { xs: 1.5, md: 1.5 },
               pr: { xs: 1, md: 0.5 },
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

            {/* Компьютер: вкладки */}
            <Box ref={nav} component="nav" aria-label="Разделы" sx={{ position: "relative", display: { xs: "none", md: "flex" }, alignItems: "center", height: 1 }}>
               <Box ref={underline} aria-hidden sx={{ position: "absolute", left: 0, bottom: 10, height: 2, bgcolor: "#fff", borderRadius: 1, visibility: "hidden" }} />
               {NAV.map((item) => (
                  <Btn key={item.page} tone="ghost" href={href(streamer.id, item.page)} data-page={item.page} active={active === item.page} aria-current={active === item.page ? "page" : undefined} sx={{ fontSize: 18, px: 1 }}>
                     {item.label}
                  </Btn>
               ))}
               <Btn tone="ghost" href={WHEEL_URL} target="_blank" rel="noopener" sx={{ fontSize: 18, px: 1 }}>
                  Колёсный
               </Btn>
            </Box>

            <Box sx={{ flex: 1 }} />

            <Stack direction="row" sx={{ display: { xs: "none", md: "flex" }, alignItems: "center" }}>
               {["Стрим", "Донат"]
                  .map((title) => groups.find((g) => g.title === title))
                  .filter(Boolean)
                  .map((g) => (
                     <LinksDropdown key={g.title} label={g.title} items={g.items} />
                  ))}
            </Stack>

            <IconBtn tone="ghost" aria-label="Поиск (/)" title="Поиск (/)" onClick={onSearch}>
               <RiSearchLine size={22} />
            </IconBtn>

            <Box sx={{ display: { xs: "none", md: "block" } }}>{brand}</Box>
         </Box>

         {/* Телефон: панель разделов снизу */}
         <Box
            component="nav"
            aria-label="Разделы"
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
