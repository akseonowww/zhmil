/*
 * Блоки главной: лента Telegram, «выборы», ссылки стримера.
 */
import { useRef } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import { alpha } from "@mui/material/styles";
import { Row, LinkIcon } from "../kit";
import { useJson } from "../lib/data.js";
import { gsap, useGSAP, reducedMotion } from "../lib/gsap.js";
import { RiEyeLine, RiBarChart2Line } from "../lib/icons.js";
import { BrandIcon } from "../kit/brand.jsx";

export function TelegramFeed({ streamer }) {
   const { data } = useJson(streamer.has && streamer.has.telegram ? `${streamer.id}/telegram.json` : null);
   if (!data || !data.posts || !data.posts.length) return null;
   return (
      <Row
         title={
            <Stack direction="row" component="span" sx={{ alignItems: "center", gap: 1 }}>
               <BrandIcon name="tg" size={22} /> {data.title || "Telegram"}
            </Stack>
         }
         href={`https://t.me/${data.channel}`}
      >
         {data.posts.map((post) => (
            <Box
               key={post.id}
               component="a"
               href={post.url}
               target="_blank"
               rel="noopener"
               data-card
               sx={{
                  width: { xs: 260, md: 300 },
                  borderRadius: "var(--r-xl)",
                  overflow: "hidden",
                  bgcolor: alpha("#fff", 0.05),
                  color: "inherit",
                  textDecoration: "none",
                  display: "flex",
                  flexDirection: "column",
                  "&:hover": { bgcolor: alpha("#fff", 0.08) },
               }}
            >
               {post.image && (
                  <Box component="img" src={post.image} alt="" loading="lazy" referrerPolicy="no-referrer" sx={{ width: 1, aspectRatio: "16 / 9", objectFit: "cover" }} />
               )}
               <Box sx={{ p: 1.5, flex: 1, display: "flex", flexDirection: "column", gap: 1 }}>
                  <Typography sx={{ fontSize: 14, lineHeight: 1.45, whiteSpace: "pre-line" }} className={post.image ? "clamp-3" : undefined} style={post.image ? undefined : { display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                     {post.text}
                  </Typography>
                  <Stack direction="row" sx={{ mt: "auto", gap: 1.5, color: "text.secondary", fontSize: 12 }}>
                     <span>{post.date ? new Date(post.date).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</span>
                     {post.views && (
                        <Stack direction="row" component="span" sx={{ alignItems: "center", gap: 0.5 }}>
                           <RiEyeLine size={14} /> {post.views}
                        </Stack>
                     )}
                  </Stack>
               </Box>
            </Box>
         ))}
      </Row>
   );
}

/*
 * «Выборы» как бюллетень: белый лист, квадратики, полоски с процентами.
 * Голосуют в Telegram-опросе (там один голос с аккаунта), числа приносит sync / GitHub Action.
 */
export function VoteCard({ streamer }) {
   const root = useRef(null);
   const { data } = useJson(streamer.has && streamer.has.vote ? `${streamer.id}/vote.json` : null);

   const results = data && data.results && Array.isArray(data.results.options) ? data.results : null;
   const total = results ? results.total || results.options.reduce((n, o) => n + (o.votes || 0), 0) : 0;
   const candidates = ((data && data.candidates) || []).map((c, i) => {
      const option = results && (results.options.find((o) => new RegExp(c.short || c.surname, "i").test(o.text)) || results.options[i]);
      const votes = option ? option.votes || 0 : 0;
      return { ...c, votes, pct: total ? Math.round((votes / total) * 1000) / 10 : 0 };
   });

   useGSAP(
      () => {
         if (!data || reducedMotion()) return;
         gsap.from("[data-bar]", {
            scaleX: 0,
            transformOrigin: "left center",
            duration: 1.2,
            ease: "power4.out",
            stagger: 0.15,
            scrollTrigger: { trigger: root.current, start: "top 80%", once: true },
         });
      },
      { scope: root, dependencies: [Boolean(data)] }
   );

   if (!data) return null;
   const colors = [streamer.color, "#FF5500", "#3BB33B", "#2AABEE"];

   return (
      <Box component="section" className="lazy-section" data-reveal sx={{ px: "var(--page-pad)", mb: { xs: 4, md: 6 } }}>
         <Box
            ref={root}
            sx={{
               maxWidth: 760,
               mx: "auto",
               p: { xs: 2.5, md: 4 },
               borderRadius: "var(--r-sm)",
               bgcolor: "#f6f3ea",
               color: "#111",
               boxShadow: `0 30px 80px ${alpha("#000", 0.6)}`,
               transform: "rotate(-0.6deg)",
               backgroundImage: "repeating-linear-gradient(0deg, transparent 0 31px, rgba(0,0,0,0.04) 31px 32px)",
            }}
         >
            <Typography sx={{ textAlign: "center", fontWeight: 600, letterSpacing: "0.12em", fontSize: { xs: 16, md: 20 } }}>ИЗБИРАТЕЛЬНЫЙ БЮЛЛЕТЕНЬ</Typography>
            <Typography sx={{ textAlign: "center", fontSize: 13, color: "#555", mb: 2 }}>{data.subtitle}</Typography>
            <Typography sx={{ fontWeight: 600, fontSize: { xs: 22, md: 28 }, mb: 2, textAlign: "center" }}>{data.question}</Typography>

            <Stack sx={{ border: "2px solid #111" }}>
               {candidates.map((c, i) => (
                  <Box key={c.surname} sx={{ position: "relative", p: 2, borderTop: i ? "2px solid #111" : 0, overflow: "hidden" }}>
                     <Box data-bar sx={{ position: "absolute", inset: 0, width: `${c.pct}%`, bgcolor: alpha(colors[i % colors.length], 0.22) }} />
                     <Stack direction="row" sx={{ position: "relative", alignItems: "center", gap: 2 }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                           <Typography sx={{ fontWeight: 600, fontSize: { xs: 18, md: 22 }, textTransform: "uppercase" }}>
                              {c.surname} <Box component="span" sx={{ fontWeight: 500, textTransform: "none" }}>{c.name}</Box>
                           </Typography>
                           <Typography sx={{ fontSize: 13, color: "#555" }}>{c.about}</Typography>
                        </Box>
                        {results && <Typography sx={{ fontWeight: 600, fontSize: { xs: 22, md: 30 }, fontVariantNumeric: "tabular-nums" }}>{c.pct}%</Typography>}
                        <Box sx={{ width: 36, height: 36, border: "2px solid #111", flex: "none" }} />
                     </Stack>
                  </Box>
               ))}
            </Stack>

            <Stack direction={{ xs: "column", sm: "row" }} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between", gap: 1.5, mt: 2 }}>
               <Typography sx={{ fontSize: 13, color: "#555", display: "flex", alignItems: "center", gap: 0.75 }}>
                  <RiBarChart2Line size={16} />
                  {results ? `Проголосовало ${total.toLocaleString("ru-RU")}` : "Голосование идёт в Telegram — один голос с аккаунта"}
               </Typography>
               <Button variant="contained" href={data.telegramPost || data.channel} target="_blank" rel="noopener" startIcon={<BrandIcon name="tg" size={18} />}>
                  Голосовать в Telegram
               </Button>
            </Stack>
         </Box>
      </Box>
   );
}

export function LinkGroups({ streamer }) {
   return (
      <Box component="section" className="lazy-section" data-reveal sx={{ px: "var(--page-pad)", mb: 6 }}>
         <Typography variant="h5" component="h2" sx={{ mb: 2 }}>
            Ссылки
         </Typography>
         <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" }, gap: 2 }}>
            {(streamer.links || []).map((group) => (
               <Box key={group.title} sx={{ p: 2, borderRadius: "var(--r-xl)", bgcolor: alpha("#fff", 0.04) }}>
                  <Typography variant="overline" sx={{ color: "text.secondary", fontWeight: 700 }}>
                     {group.title}
                  </Typography>
                  <Stack sx={{ mt: 0.5 }}>
                     {group.items.map((link) => (
                        <Button
                           key={link.url + link.name}
                           href={link.url}
                           target="_blank"
                           rel="noopener"
                           startIcon={<LinkIcon icon={link.icon} />}
                           sx={{ justifyContent: "flex-start", color: "text.primary", fontWeight: 600, opacity: link.note ? 0.5 : 1 }}
                           title={link.note}
                        >
                           {link.name}
                        </Button>
                     ))}
                  </Stack>
               </Box>
            ))}
         </Box>
      </Box>
   );
}

