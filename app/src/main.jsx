import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { registerServiceWorker } from "./lib/pwa.js";
import "./styles.css";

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
