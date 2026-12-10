/*
 * Presence — плавное закрытие блока (инлайн-карточки под рядом).
 */
import { useLayoutEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import { gsap, reducedMotion } from "../lib/gsap.js";

/*
 * Плавное закрытие: children стали null — последнее содержимое сворачивается по высоте и тает, потом исчезает.
 * (Открывается блок сам — InlinePanel ниже раскрывается по высоте.)
 */
export function Presence({ children, sx }) {
   const ref = useRef(null);
   const [state, setState] = useState({ node: children, leaving: false });
   if (children && state.node !== children) setState({ node: children, leaving: false });
   else if (!children && state.node && !state.leaving) setState({ node: state.node, leaving: true });

   useLayoutEffect(() => {
      if (!state.leaving) return;
      const el = ref.current;
      const done = () => setState({ node: null, leaving: false });
      if (!el || reducedMotion()) return done();
      gsap.set(el, { height: el.offsetHeight, overflow: "hidden" });
      const tween = gsap.to(el, { height: 0, autoAlpha: 0, marginTop: 0, marginBottom: 0, duration: 0.5, ease: "power3.inOut", onComplete: done });
      return () => {
         tween.kill();
         gsap.set(el, { clearProps: "height,opacity,visibility,overflow,marginTop,marginBottom" });
      };
   }, [state.leaving]);

   const node = children || state.node;
   if (!node) return null;
   return (
      <Box ref={ref} inert={state.leaving || undefined} sx={sx}>
         {node}
      </Box>
   );
}

