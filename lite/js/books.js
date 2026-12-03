/*
 * Слайдер аудиокниг на главной.
 * Библиотека Swiper подключается в index.html.
 */
(function () {
   if (!window.Swiper) return;

   new Swiper(".swiper", {
      cssMode: true,
      loop: true,
      mousewheel: true,
      keyboard: true,
      navigation: {
         nextEl: ".swiper-button-next",
         prevEl: ".swiper-button-prev",
      },
      pagination: {
         el: ".swiper-pagination",
      },
   });
})();
