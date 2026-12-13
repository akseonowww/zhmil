import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { registerServiceWorker } from "./lib/pwa.js";
import "./styles.css";
// Свои стили (src/custom.css) — текстом, чтобы держать их последними в <head>: главнее стилей компонентов (Emotion
// дописывает свои <style> в конец <head> по ходу работы — свои стили каждый раз уезжают за них)
import customCss from "./custom.css?inline";

const custom = document.createElement("style");
custom.id = "zhmil-custom-css";
custom.textContent = customCss;
document.head.appendChild(custom);
new MutationObserver(() => document.head.lastElementChild !== custom && document.head.appendChild(custom)).observe(document.head, { childList: true });

// Сайт ставится приложением (PWA)
registerServiceWorker();

// Битые картинки (обложки, превью, постеры) не показывают значок «нет картинки» — просто прячутся;
// у той же картинки загрузилась новая — снова видна
document.addEventListener("error", (e) => e.target && e.target.tagName === "IMG" && (e.target.style.visibility = "hidden"), true);
document.addEventListener("load", (e) => e.target && e.target.tagName === "IMG" && e.target.style.visibility === "hidden" && (e.target.style.visibility = ""), true);

createRoot(document.getElementById("root")).render(
   <StrictMode>
      <App />
   </StrictMode>
);
