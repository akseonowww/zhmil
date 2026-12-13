/*
 * «Спутники»: логотипы площадок летают вокруг блока по наклонной орбите — как кольцо вокруг планеты.
 * Сзади (верхняя половина орбиты) они меньше, тусклее и уходят за блок, спереди — крупнее и поверх него.
 *
 * Разметка (её рисует React, здесь только движение):
 *   <блок style="position:relative; isolation:isolate">   ← сам блок; лицо блока — z-index 1
 *     <div data-orbit>                                     ← position:absolute; inset:0
 *       <svg data-ring="back"/> <svg data-ring="front"/>   ← пунктир орбиты: задняя половина под блоком, передняя над ним
 *       <span data-sat>логотип</span> …                    ← спутники, из центра блока
 *
 * startOrbit(orbitEl, { period, tilt, reduced }) → функция остановки.
 * Наведение на блок замедляет спутники; вне экрана и на скрытой вкладке цикл стоит.
 */
const BACK = 0; // под лицом блока (у лица z-index 1)
const FRONT = 3; // над лицом и текстом

export function startOrbit(orbit, { period = 18, tilt = -8, reduced = false } = {}) {
   const box = orbit.parentElement;
   const sats = [...orbit.querySelectorAll("[data-sat]")];
   const rings = { back: orbit.querySelector('[data-ring="back"]'), front: orbit.querySelector('[data-ring="front"]') };
   if (!box || !sats.length) return () => {};

   const angle = (tilt * Math.PI) / 180;
   const cos = Math.cos(angle);
   const sin = Math.sin(angle);
   let geo = { rx: 0, ry: 0, dy: 0 };

   // Точка орбиты для угла t (от центра блока). sin(t) > 0 — передняя, нижняя половина
   const point = (t) => {
      const x = geo.rx * Math.cos(t);
      const y = geo.ry * Math.sin(t);
      return [x * cos - y * sin, x * sin + y * cos + geo.dy];
   };

   // Размер орбиты — от размера блока: чуть шире него, по высоте — ровно по краям,
   // чтобы сзади спутник выглядывал из-за верхнего края, а спереди шёл по нижнему
   const measure = () => {
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      geo = { rx: w / 2 + Math.max(12, w * 0.07), ry: h / 2, dy: Math.max(2, h * 0.035) };
      drawRings();
   };

   const drawRings = () => {
      const pad = 4;
      const W = Math.ceil(2 * (Math.hypot(geo.rx * cos, geo.ry * sin) + pad));
      const H = Math.ceil(2 * (Math.hypot(geo.rx * sin, geo.ry * cos) + Math.abs(geo.dy) + pad));
      const deg = tilt.toFixed(2);
      const f = (p) => p[0].toFixed(1) + " " + p[1].toFixed(1);
      const arcs = {
         front: `M ${f(point(0))} A ${geo.rx.toFixed(1)} ${geo.ry.toFixed(1)} ${deg} 0 1 ${f(point(Math.PI))}`,
         back: `M ${f(point(Math.PI))} A ${geo.rx.toFixed(1)} ${geo.ry.toFixed(1)} ${deg} 0 1 ${f(point(0))}`,
      };
      Object.entries(rings).forEach(([side, svg]) => {
         if (!svg) return;
         svg.setAttribute("viewBox", `${-W / 2} ${-H / 2} ${W} ${H}`);
         svg.setAttribute("width", W);
         svg.setAttribute("height", H);
         svg.style.left = `calc(50% - ${W / 2}px)`;
         svg.style.top = `calc(50% - ${H / 2}px)`;
         svg.style.zIndex = side === "front" ? FRONT : BACK;
         const path = svg.querySelector("path");
         if (path) path.setAttribute("d", arcs[side]);
      });
   };

   // Спутники равномерно по орбите; phase — сколько оборотов пройдено
   const place = (phase) => {
      sats.forEach((el, i) => {
         const t = (phase + i / sats.length) * 2 * Math.PI;
         const [x, y] = point(t);
         const depth = (Math.sin(t) + 1) / 2; // 0 — дальше всего, 1 — ближе всего
         el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(0.78 + 0.26 * depth).toFixed(3)})`;
         el.style.opacity = (0.45 + 0.55 * depth).toFixed(3);
         el.style.zIndex = Math.sin(t) > 0 ? FRONT : BACK;
      });
   };

   let phase = 0.08;
   measure();
   const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => (measure(), place(phase))) : null;
   if (resize) resize.observe(box);

   if (reduced) {
      place(phase);
      return () => resize && resize.disconnect();
   }

   // Скорость: обычная 1, при наведении плавно падает до 0.2
   let speed = 1;
   let target = 1;
   let last = 0;
   let frame = 0;
   let visible = true;
   const loop = (now) => {
      frame = 0;
      if (!visible) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      speed += (target - speed) * Math.min(1, dt * 4);
      phase = (phase + (dt * speed) / period) % 1;
      place(phase);
      frame = requestAnimationFrame(loop);
   };
   const run = () => {
      if (!frame && visible) {
         last = 0;
         frame = requestAnimationFrame(loop);
      }
   };
   const watch = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => ((visible = entry.isIntersecting), run())) : null;
   if (watch) watch.observe(box);
   const slow = () => (target = 0.2);
   const fast = () => (target = 1);
   box.addEventListener("pointerenter", slow);
   box.addEventListener("pointerleave", fast);
   place(phase);
   run();

   return () => {
      cancelAnimationFrame(frame);
      frame = -1;
      visible = false;
      if (resize) resize.disconnect();
      if (watch) watch.disconnect();
      box.removeEventListener("pointerenter", slow);
      box.removeEventListener("pointerleave", fast);
   };
}
