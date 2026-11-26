/*
 * Вкладки: Главная / Стримы / Помойный.
 * Открытая вкладка попадает в адрес (#streams, #auction),
 * так что можно скинуть ссылку сразу на нужный раздел.
 * После переключения на document приходит событие "tabchange" с адресом вкладки.
 */
(function () {
   const nav = document.querySelector(".tabs-nav");
   const tabs = Array.from(nav.querySelectorAll(".tab-button"));
   const panels = document.querySelectorAll(".tab-panel");

   function openTab(tab, updateAddress) {
      const panelId = tab.getAttribute("aria-controls");

      tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      panels.forEach((panel) =>
         panel.setAttribute("aria-hidden", String(panel.id !== panelId))
      );

      if (updateAddress) {
         const hash = tab.dataset.hash;
         const url = hash ? "#" + hash : location.pathname + location.search;
         try {
            history.replaceState(null, "", url);
         } catch (e) {
            // некоторые браузеры не дают менять адрес у файла с компьютера
         }
      }

      document.dispatchEvent(new CustomEvent("tabchange", { detail: tab.dataset.hash }));
   }

   // Старые адреса, которые теперь ведут в другую вкладку
   const ALIASES = { catalog: "streams" };

   // "#streams/-123_456" → вкладка "streams"
   function tabFromAddress() {
      const part = location.hash.slice(1).split("/")[0];
      const hash = ALIASES[part] || part;
      return tabs.find((t) => t.dataset.hash === hash) || tabs[0];
   }

   tabs.forEach((tab) => tab.addEventListener("click", () => openTab(tab, true)));

   // Стрелки влево/вправо переключают вкладки
   nav.addEventListener("keydown", (e) => {
      const index = tabs.indexOf(e.target);
      if (index === -1) return;

      let next = null;
      if (e.key === "ArrowRight") next = tabs[index + 1];
      if (e.key === "ArrowLeft") next = tabs[index - 1];
      if (next) {
         next.click();
         next.focus();
      }
   });

   window.addEventListener("hashchange", () => openTab(tabFromAddress(), false));
   openTab(tabFromAddress(), false);
})();
