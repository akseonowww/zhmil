/*
 * Вкладки: Главная / Помойный. Каталога в лёгкой версии больше нет — его адреса (/cat/…, #streams)
 * открывают каталог новой версии сайта (/app/cat/…).
 * Открытая вкладка попадает в адрес (#streams, #auction),
 * так что можно скинуть ссылку сразу на нужный раздел.
 * Адреса /cat/… (каталог, см. js/links.js) всегда открывают «Каталог».
 * После переключения на document приходит событие "tabchange" с адресом вкладки.
 */
(function () {
   // Каталог переехал в новую версию: /cat/… → /app/cat/…, #streams… → /app/cat
   if (/^\/cat(\/|$)/.test(location.pathname)) return location.replace("/app" + location.pathname + location.search);
   if (/^#(streams|catalog)\b/.test(location.hash)) return location.replace("/app/cat");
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
         let url = hash ? "#" + hash : location.pathname + location.search;
         if (onCat()) {
            // На /cat/… «Каталог» — это сам адрес, «Главная» — /lite/, остальное — /lite/#вкладка
            if (hash === "streams") url = location.pathname + location.search;
            else {
               location.href = "/lite/" + (hash ? "#" + hash : "");
               return;
            }
         }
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

   const onCat = () => /^\/cat(\/|$)/.test(decodeURI(location.pathname));

   // "#streams/-123_456" → вкладка "streams"; /cat/… → «Каталог»
   function tabFromAddress() {
      if (onCat()) return tabs.find((t) => t.dataset.hash === "streams") || tabs[0];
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
   // Переходы внутри каталога (history.pushState + событие popstate из js/content.js)
   window.addEventListener("popstate", () => openTab(tabFromAddress(), false));
   openTab(tabFromAddress(), false);
})();
