/*
 * Ссылки на другие сайты — сначала спрашиваем: «Открыть внешний сайт?» с адресом.
 * «Больше не спрашивать для сайта» запоминается в браузере (zhmil.trustedHosts).
 * Ссылки внутри сайта, mailto/tel и ссылки с data-no-confirm — без вопроса.
 */
import { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import { alpha } from "@mui/material/styles";
import { Btn, color } from "../kit";

const STORE = "zhmil.trustedHosts";

function trusted() {
   try {
      return JSON.parse(localStorage.getItem(STORE) || "[]");
   } catch {
      return [];
   }
}

function trust(host) {
   try {
      localStorage.setItem(STORE, JSON.stringify([...new Set([...trusted(), host])]));
   } catch {
      /* приватный режим — просто не запомним */
   }
}

export default function ExternalGuard() {
   const [url, setUrl] = useState(null);
   const [remember, setRemember] = useState(false);

   useEffect(() => {
      const onClick = (event) => {
         if (event.defaultPrevented || event.button > 1) return;
         const link = event.target.closest && event.target.closest("a[href]");
         if (!link || link.hasAttribute("data-no-confirm")) return;
         let target;
         try {
            target = new URL(link.href, window.location.href);
         } catch {
            return;
         }
         if (!/^https?:$/.test(target.protocol) || target.origin === window.location.origin) return;
         if (trusted().includes(target.hostname)) return;
         event.preventDefault();
         event.stopPropagation();
         setRemember(false);
         setUrl(target);
      };
      // Раньше всех остальных обработчиков (захват), иначе карточки успевают открыть ссылку сами
      document.addEventListener("click", onClick, true);
      document.addEventListener("auxclick", onClick, true);
      return () => {
         document.removeEventListener("click", onClick, true);
         document.removeEventListener("auxclick", onClick, true);
      };
   }, []);

   const close = () => setUrl(null);
   const open = () => {
      if (remember) trust(url.hostname);
      window.open(url.href, "_blank", "noopener,noreferrer");
      close();
   };

   return (
      <Dialog open={!!url} onClose={close} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { bgcolor: color.elevated, border: `1px solid ${alpha("#fff", 0.08)}`, p: 2.5 } } }}>
         {url && (
            <>
               <Typography sx={{ fontWeight: 700, fontSize: 18 }}>Открыть внешний сайт?</Typography>
               <Typography sx={{ mt: 1, fontSize: 14, color: alpha("#fff", 0.6) }}>Ссылка ведёт за пределы Жмилевского.РФ:</Typography>
               <Typography sx={{ mt: 0.5, fontSize: 14, wordBreak: "break-all" }}>
                  <b>{url.hostname}</b>
                  {(url.pathname + url.search).length > 1 && <span style={{ opacity: 0.55 }}>{(url.pathname + url.search).slice(0, 120)}</span>}
               </Typography>
               <FormControlLabel
                  sx={{ mt: 1, ml: -1, "& .MuiFormControlLabel-label": { fontSize: 14, color: alpha("#fff", 0.7) } }}
                  control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)} />}
                  label={`Больше не спрашивать для ${url.hostname}`}
               />
               <Stack direction="row" sx={{ mt: 2, gap: 1, justifyContent: "flex-end" }}>
                  <Btn tone="ghost" onClick={close}>
                     Отмена
                  </Btn>
                  <Btn tone="accent" autoFocus onClick={open}>
                     Открыть
                  </Btn>
               </Stack>
            </>
         )}
      </Dialog>
   );
}
