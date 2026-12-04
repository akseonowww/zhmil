/*
 * Цифры как на iPhone: старая цифра уезжает вниз и заваливается назад (3D), новая приходит сверху.
 * Каждая цифра стоит в своей ячейке постоянной ширины — соседние цифры не «гуляют».
 *
 *   const roll = createRoller(element);
 *   roll.set("09:59.123", { slow: [0, 1, 3, 4], fast: [6] });  // индексы символов
 *     slow — обычная анимация (минуты, секунды), fast — короткая (сотни миллисекунд),
 *     остальные цифры меняются без анимации (десятки и единицы миллисекунд — слишком быстро).
 *   Без второго аргумента анимируются все цифры.
 * Стили — в src/styles.css (.roll-*). Ширина ячейки: CSS-переменная --roll-w (по умолчанию 0.62em).
 */
const DIGIT = /\d/;

export function createRoller(root) {
   let shape = "";
   let slots = [];

   const build = (text) => {
      root.textContent = "";
      slots = [...text].map((char) => {
         const slot = document.createElement("span");
         if (DIGIT.test(char)) {
            slot.className = "roll-slot";
            const cur = document.createElement("span");
            cur.textContent = char;
            slot.appendChild(cur);
         } else {
            slot.className = "roll-sep";
            slot.textContent = char;
         }
         root.appendChild(slot);
         return { slot, char };
      });
      shape = text.replace(/\d/g, "0");
   };

   const reduce = () => document.documentElement.classList.contains("reduce-motion");

   return {
      root,
      set(text, { slow = null, fast = [] } = {}) {
         if (text.replace(/\d/g, "0") !== shape) return build(text);
         [...text].forEach((char, i) => {
            const item = slots[i];
            if (!item || item.char === char) return;
            item.char = char;
            if (!DIGIT.test(char)) {
               item.slot.textContent = char;
               return;
            }
            const kind = slow === null || slow.includes(i) ? "slow" : fast.includes(i) ? "fast" : null;
            const old = item.slot.lastChild;
            if (!kind || reduce()) {
               // Без анимации: просто меняем цифру (и убираем недоигравшие)
               item.slot.textContent = "";
               const cur = document.createElement("span");
               cur.textContent = char;
               item.slot.appendChild(cur);
               return;
            }
            const next = document.createElement("span");
            next.textContent = char;
            next.className = "roll-in roll-" + kind;
            if (old) {
               old.className = "roll-out roll-" + kind;
               setTimeout(() => old.remove(), kind === "fast" ? 120 : 420);
            }
            item.slot.appendChild(next);
         });
      },
   };
}
