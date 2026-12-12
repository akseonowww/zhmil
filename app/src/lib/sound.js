/*
 * Звук заставки «та-дам» — свой, бесплатный: не файл, а синтез прямо в браузере (Web Audio API),
 * поэтому никаких лицензий. Похож по духу на заставку Netflix: два глухих удара и раскрывающийся аккорд с хвостом.
 *
 *   primeSound()  — вызвать в обработчике нажатия («Смотреть»): браузер разрешает звук только после нажатия
 *   playTadum()   — сам звук (~3 с); вернёт длительность в секундах или 0, если звук выключен / не получился
 *   soundOn()     — включён ли звук заставки (настройки: «Звук заставки»)
 */
import { peekStore, KEYS } from "./store.js";

let ctx = null;

function audio() {
   if (ctx) return ctx;
   const Ctx = window.AudioContext || window.webkitAudioContext;
   if (!Ctx) return null;
   try {
      ctx = new Ctx();
   } catch {
      ctx = null;
   }
   return ctx;
}

export const soundOn = () => peekStore(KEYS.prefs).introSound !== false;

// Разбудить звук в момент нажатия — потом заставка сможет играть
export function primeSound() {
   if (!soundOn()) return;
   const a = audio();
   if (a && a.state === "suspended") a.resume().catch(() => {});
}

// Хвост, как в зале: импульс реверберации из затухающего шума (генерируется, а не грузится)
let reverbBuffer = null;
function reverb(a) {
   if (!reverbBuffer) {
      const seconds = 2.6;
      const length = Math.floor(a.sampleRate * seconds);
      reverbBuffer = a.createBuffer(2, length, a.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
         const data = reverbBuffer.getChannelData(ch);
         for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
      }
   }
   const node = a.createConvolver();
   node.buffer = reverbBuffer;
   return node;
}

// Удар: низкий синус с падением высоты + короткий шум «тела»
function thump(a, out, at, { freq = 58, gain = 0.9, decay = 0.7 } = {}) {
   const osc = a.createOscillator();
   const g = a.createGain();
   osc.type = "sine";
   osc.frequency.setValueAtTime(freq * 1.6, at);
   osc.frequency.exponentialRampToValueAtTime(freq, at + 0.08);
   osc.frequency.exponentialRampToValueAtTime(freq * 0.72, at + decay);
   g.gain.setValueAtTime(0.0001, at);
   g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
   g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
   osc.connect(g).connect(out);
   osc.start(at);
   osc.stop(at + decay + 0.05);

   const noise = a.createBufferSource();
   const len = Math.floor(a.sampleRate * 0.18);
   const buf = a.createBuffer(1, len, a.sampleRate);
   const d = buf.getChannelData(0);
   for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
   noise.buffer = buf;
   const lp = a.createBiquadFilter();
   lp.type = "lowpass";
   lp.frequency.value = 700;
   const ng = a.createGain();
   ng.gain.value = gain * 0.35;
   noise.connect(lp).connect(ng).connect(out);
   noise.start(at);
}

// Аккорд, который раскрывается: расстроенные «пилы» через фильтр, открывающийся снизу вверх
function bloom(a, out, at, { length = 2.6, gain = 0.16 } = {}) {
   const notes = [55, 82.41, 110, 138.59, 164.81, 220]; // ля минор-мажорное «кино»: A1 E2 A2 C#3 E3 A3
   const filter = a.createBiquadFilter();
   filter.type = "lowpass";
   filter.Q.value = 0.8;
   filter.frequency.setValueAtTime(180, at);
   filter.frequency.exponentialRampToValueAtTime(2600, at + 0.9);
   filter.frequency.exponentialRampToValueAtTime(900, at + length);
   const g = a.createGain();
   g.gain.setValueAtTime(0.0001, at);
   g.gain.exponentialRampToValueAtTime(gain, at + 0.35);
   g.gain.setValueAtTime(gain, at + 0.9);
   g.gain.exponentialRampToValueAtTime(0.0001, at + length);
   filter.connect(g).connect(out);
   for (const f of notes) {
      for (const detune of [-8, 7]) {
         const osc = a.createOscillator();
         osc.type = "sawtooth";
         osc.frequency.value = f;
         osc.detune.value = detune;
         osc.connect(filter);
         osc.start(at);
         osc.stop(at + length + 0.1);
      }
   }
}

// «Та-дам»: удар, второй удар сильнее, сразу аккорд с хвостом. delay — через сколько секунд начать
export function playTadum({ delay = 0 } = {}) {
   if (!soundOn()) return 0;
   const a = audio();
   if (!a) return 0;
   if (a.state === "suspended") a.resume().catch(() => {});
   try {
      const at = a.currentTime + 0.05 + delay;
      const master = a.createGain();
      master.gain.value = 0.55;
      const comp = a.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      master.connect(comp).connect(a.destination);
      const wet = a.createGain();
      wet.gain.value = 0.35;
      const room = reverb(a);
      room.connect(wet).connect(master);
      const bus = a.createGain();
      bus.connect(master);
      bus.connect(room);

      thump(a, bus, at, { freq: 62, gain: 0.7, decay: 0.45 }); // «та»
      thump(a, bus, at + 0.34, { freq: 52, gain: 1, decay: 1.4 }); // «дам»
      bloom(a, bus, at + 0.36, { length: 2.8 });
      return 0.4 + 2.8;
   } catch {
      return 0;
   }
}
