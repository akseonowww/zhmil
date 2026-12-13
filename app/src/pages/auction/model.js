/*
 * Аукцион: данные и настройки без интерфейса.
 *
 *   Состояние аука — zhmil.auction (тот же ключ, что в lite: начал в одной версии — продолжил в другой).
 *     lots: [{ id, name, sum, url?, kp?, poster?, year? }] — url своя ссылка лота, kp/poster — если лот привязан
 *     к фильму на Кинопоиске («Где смотреть» → «Привязать»).
 *     lots[].buyout — свой выкуп лота (без него — выкуп из настроек).
 *     timer: { ms, endsAt } — ms сколько осталось на паузе; endsAt когда закончится по часам, если идёт.
 *   Разметка — zhmil.auction-layout: { left, right, split, order, camTop } (см. DEFAULT_LAYOUT).
 *   Настройки — zhmil.auction-settings, одни на всё (см. DEFAULT_SETTINGS). Фон — отдельно (zhmil.auction-bg):
 *     картинка большая, держим её отдельно от остального.
 *   Экспорт / импорт — файл или текст JSON { type: "zhmil-auction-settings", version, settings, background }.
 *     Ключ Кинопоиска в экспорт не попадает (это секрет), при импорте свой ключ остаётся.
 */
import { simplify } from "../../lib/format.js";

export const STORAGE_KEY = "zhmil.auction";
export const BACKGROUND_KEY = "zhmil.auction-bg";
// Свой узор из Telegram (лого + 2–5 штук, формат — lib/decor.js) — когда своей картинки нет
export const DECOR_KEY = "zhmil.auction-decor";
export const LAYOUT_KEY = "zhmil.auction-layout";
export const SETTINGS_KEY = "zhmil.auction-settings";
export const HISTORY_LIMIT = 100;
export const EXPORT_TYPE = "zhmil-auction-settings";

// Сайты по умолчанию: {name} — название, {kp} — номер на Кинопоиске (второй адрес — если номер известен)
export const CINEMAS = [
   { name: "Кинопоиск", url: "https://www.kinopoisk.ru/index.php?kp_query={name}", kpUrl: "https://www.kinopoisk.ru/film/{kp}/" },
   { name: "Start", url: "https://start.ru/search?query={name}" },
   { name: "Иви", url: "https://www.ivi.ru/search/?q={name}" },
   { name: "Premier", url: "https://premier.one/search?query={name}" },
   { name: "Яндекс", url: "https://yandex.ru/search/?text={name} смотреть" },
];

export const DEFAULT_SETTINGS = {
   durationMin: 10, // таймер по умолчанию и кнопка «Сброс»
   timerScale: 100, // размер таймера, % (на комментарий не влияет)
   blankLots: 7, // сколько строк лотов показывать, пока настоящих меньше (одна пустая есть всегда)
   buyout: 20000, // выкуп: лот, набравший столько, сразу побеждает (0 — без выкупа); у лота может быть свой
   comment: { size: 22, lines: 2, align: "center" },
   rules: "",
   showRules: false, // правила под таймером
   cinemas: CINEMAS, // ссылки на внешние сайты
   openSite: "Кинопоиск", // какой сайт открывает «Посмотреть» у победителя
   kpToken: "",
};

const clampNumber = (value, min, max, fallback) => {
   const n = Number(value);
   return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const text = (value, fallback = "", max = 4000) => (typeof value === "string" ? value.slice(0, max) : fallback);

// Любой объект → правильные настройки (старые сохранения, импорт, мусор)
export function cleanSettings(raw = {}) {
   const d = DEFAULT_SETTINGS;
   const comment = raw.comment && typeof raw.comment === "object" ? raw.comment : {};
   const cinemas = Array.isArray(raw.cinemas)
      ? raw.cinemas
           .filter((c) => c && typeof c === "object" && typeof c.url === "string")
           .slice(0, 30)
           .map((c) => ({ name: text(c.name, "Сайт", 60) || "Сайт", url: text(c.url, "", 1000), ...(typeof c.kpUrl === "string" && c.kpUrl ? { kpUrl: text(c.kpUrl, "", 1000) } : {}) }))
      : d.cinemas;
   return {
      durationMin: clampNumber(raw.durationMin, 1, 600, d.durationMin),
      timerScale: clampNumber(raw.timerScale, 50, 200, d.timerScale),
      blankLots: clampNumber(raw.blankLots, 1, 30, d.blankLots),
      buyout: clampNumber(raw.buyout, 0, 1e10, d.buyout),
      comment: {
         size: clampNumber(comment.size, 12, 64, d.comment.size),
         lines: clampNumber(comment.lines, 1, 6, d.comment.lines),
         align: comment.align === "left" ? "left" : "center",
      },
      rules: text(raw.rules, d.rules),
      showRules: Boolean(raw.showRules),
      cinemas,
      openSite: text(raw.openSite, d.openSite, 60),
      kpToken: text(raw.kpToken, "", 200).trim(),
   };
}

export function readJson(key, fallback) {
   try {
      const value = JSON.parse(localStorage.getItem(key));
      return value && typeof value === "object" ? { ...fallback, ...value } : fallback;
   } catch {
      return fallback;
   }
}
export function writeJson(key, value) {
   try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
   } catch {
      return false; // без хранилища — до перезагрузки
   }
}
export function readText(key) {
   try {
      return localStorage.getItem(key) || "";
   } catch {
      return "";
   }
}
export function writeText(key, value) {
   try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      return true;
   } catch {
      return false;
   }
}

export const loadSettings = () => cleanSettings(readJson(SETTINGS_KEY, {}));

export function loadState(settings) {
   const fresh = { lots: [], nextId: 1, timer: { ms: settings.durationMin * 60000, endsAt: null, speed: 1 }, history: [[]], historyIndex: 0, comment: "", startedAt: null, endedAt: null };
   const saved = readJson(STORAGE_KEY, fresh);
   const timer = saved.timer && typeof saved.timer === "object" ? { ...saved.timer } : { ...fresh.timer };
   if (timer.ms === undefined) timer.ms = (timer.seconds || 0) * 1000; // старый формат lite
   delete timer.seconds;
   // Ускорения больше нет: идущий ускоренный таймер продолжается с тем же остатком, но обычным темпом
   if (timer.speed && timer.speed !== 1 && timer.endsAt) timer.endsAt = Date.now() + Math.max(0, (timer.endsAt - Date.now()) * timer.speed);
   delete timer.speed;
   return { ...saved, timer, lots: Array.isArray(saved.lots) ? saved.lots : [], history: Array.isArray(saved.history) && saved.history.length ? saved.history : [[]] };
}

// ---------- экспорт / импорт ----------

export function exportSettings(settings, background, decor) {
   const { kpToken, ...rest } = settings; // eslint-disable-line no-unused-vars
   return JSON.stringify({ type: EXPORT_TYPE, version: 1, exportedAt: new Date().toISOString(), settings: rest, ...(background ? { background } : {}), ...(decor ? { decor } : {}) }, null, 2);
}

// Текст или файл → { settings, background, decor } или { error }. Свой ключ Кинопоиска сохраняется
export function importSettings(source, current) {
   let data;
   try {
      data = JSON.parse(String(source || "").trim());
   } catch {
      return { error: "Это не похоже на настройки: нужен текст JSON из «Экспорта»" };
   }
   if (!data || typeof data !== "object") return { error: "Пустые настройки" };
   const raw = data.type === EXPORT_TYPE && data.settings ? data.settings : data;
   if (!["durationMin", "cinemas", "rules", "comment", "blankLots", "timerScale", "openSite", "buyout"].some((k) => k in raw)) return { error: "В тексте нет настроек аукциона" };
   const settings = cleanSettings({ ...raw, kpToken: current.kpToken });
   const background = typeof data.background === "string" && /^(data:image\/|https?:\/\/)/.test(data.background) ? data.background : undefined;
   const decor = cleanDecor(data.decor);
   return { settings, background, decor };
}

// Узор из файла настроек: только tg:<id>, фон — до 5 штук
export function cleanDecor(value) {
   if (!value || typeof value !== "object") return undefined;
   const tg = (x) => typeof x === "string" && x.startsWith("tg:");
   const logo = tg(value.logo) ? value.logo : "";
   const bg = (Array.isArray(value.bg) ? value.bg : []).filter(tg).slice(0, 5);
   return logo || bg.length ? { ...(logo ? { logo } : {}), ...(bg.length ? { bg } : {}), ...(value.tint === "color" ? { tint: "color" } : {}) } : undefined;
}

// ---------- лоты ----------

export const round = (n) => Math.round(n * 100) / 100;
export const formatSum = (n) => Number(n || 0).toLocaleString("ru-RU");
export const digitsOnly = (value) => String(value).replace(/\D/g, "");
export const parseSum = (value) => {
   const number = parseInt(digitsOnly(value), 10);
   return number > 0 ? number : null;
};
export const sortedLots = (lots) => lots.slice().sort((a, b) => b.sum - a.sum || a.id - b.id);

// Коротко, без секунд: "2 мин", "1 ч 5 мин", меньше минуты — "<1 мин"
export function formatMinutes(ms) {
   const total = Math.floor(Math.max(0, ms) / 60000);
   if (!total) return "<1 мин";
   const h = Math.floor(total / 60);
   return h ? `${h} ч${total % 60 ? ` ${total % 60} мин` : ""}` : `${total} мин`;
}

// Выкуп лота: свой или из настроек (0 — выкупа нет)
export const buyoutOf = (lot, settings) => (lot && lot.buyout > 0 ? lot.buyout : settings.buyout || 0);

// Размер шрифта, чтобы число влезло в ширину: 4 445 555 554 ₽ не ломает строку, а становится мельче
export function fitFont(text, width, max, min = 11) {
   const chars = String(text).length || 1;
   return Math.max(min, Math.min(max, Math.floor(width / (chars * 0.58))));
}

// ---------- разметка под OBS ----------
// Колонки: Чат, Аук и правая (Нейросеть + Камера и настройки). order — их порядок слева направо, camTop — камера сверху.
// left — ширина Чата, right — ширина правой колонки (в %), split — высота верхнего блока правой колонки (в %)
export const DEFAULT_LAYOUT = { left: 24, right: 24, split: 50, order: ["chat", "auc", "side"], camTop: false };
export function cleanLayout(raw = {}) {
   const d = DEFAULT_LAYOUT;
   const order = Array.isArray(raw.order) && raw.order.length === 3 && d.order.every((c) => raw.order.includes(c)) ? raw.order.slice() : d.order.slice();
   return {
      left: clampNumber(raw.left, 8, 40, d.left),
      right: clampNumber(raw.right, 10, 40, d.right),
      split: clampNumber(raw.split, 15, 85, d.split),
      order,
      camTop: Boolean(raw.camTop),
   };
}
export const isDefaultLayout = (l) => l.left === DEFAULT_LAYOUT.left && l.right === DEFAULT_LAYOUT.right && l.split === DEFAULT_LAYOUT.split && !l.camTop && l.order.join() === DEFAULT_LAYOUT.order.join();

// 1100000 → "18 мин 20 с"
export function formatSpan(ms) {
   const total = Math.max(0, Math.round(ms / 1000));
   const h = Math.floor(total / 3600);
   const m = Math.floor((total % 3600) / 60);
   const s = total % 60;
   return [h && `${h} ч`, (h || m) && `${m} мин`, `${s} с`].filter(Boolean).join(" ");
}

// Тайтлы каталога по началу/куску названия: точное совпадение и начало — выше
export function matchTitles(titles, query, limit = 6) {
   const q = simplify(query);
   if (!titles || q.length < 2) return [];
   const rank = (t) => (simplify(t.title) === q ? 0 : simplify(t.title).startsWith(q) ? 1 : 2);
   return titles
      .filter((t) => t.search.includes(q))
      .sort((a, b) => rank(a) - rank(b) || String(b.lastDate || "").localeCompare(String(a.lastDate || "")))
      .slice(0, limit);
}
export const findTitle = (titles, name) => (simplify(name).length >= 3 ? matchTitles(titles, name, 1)[0] || null : null);

// «смотрели в 2021» — год последнего просмотра (и для этого года тоже)
export function watchedLabel(title) {
   const year = String(title.lastDate || "").slice(0, 4);
   return year ? `смотрели в ${year}` : "смотрели на стриме";
}

// Адрес сайта для названия / номера на Кинопоиске
export function siteLink(site, target) {
   if (!site || !site.url) return "";
   const template = target.kp && site.kpUrl ? site.kpUrl : site.url;
   return template.replace(/\{kp\}/g, target.kp || "").replace(/\{name\}/g, encodeURIComponent(target.name || ""));
}

// «Посмотреть» у лота: своя ссылка лота → сайт из настроек (по номеру КП, если знаем) → ничего
export function lotLink(lot, title, settings) {
   if (lot.url) return lot.url;
   const sites = settings.cinemas || [];
   const site = sites.find((c) => c.name === settings.openSite) || sites[0];
   return siteLink(site, { name: lot.name, kp: lot.kp || (title && title.kp) || null });
}

// Откуда сведения о лоте: привязанный фильм на Кинопоиске или каталог сайта
export function lotSource(lot, title) {
   const kp = lot.kp || (title && title.kp);
   if (kp) return { label: "Кинопоиск", url: `https://www.kinopoisk.ru/film/${kp}/` };
   if (title) return { label: "Каталог Жмилевский.РФ", url: null };
   return null;
}

const KP_API = "https://api.poiskkino.dev/v1.5/movie/search";

// Поиск на Кинопоиске: сначала через сервер сайта (ключ из .env не уходит в браузер), иначе — ключом из настроек
export async function kpSearch(query, token) {
   try {
      const response = await fetch("/api/kp-search?q=" + encodeURIComponent(query));
      if (response.ok) return { docs: (await response.json()).docs || [] };
   } catch {
      // сервера нет (Vercel) — пробуем напрямую
   }
   if (!token) return { error: "Нет ключа Кинопоиска — добавь его в настройках или KP_TOKEN в .env", docs: [] };
   try {
      const response = await fetch(KP_API + "?page=1&limit=8&query=" + encodeURIComponent(query), { headers: { "X-API-KEY": token, accept: "application/json" } });
      if (response.status === 401 || response.status === 403) return { error: "Ключ Кинопоиска не подошёл", docs: [] };
      if (!response.ok) return { error: "Кинопоиск ответил " + response.status, docs: [] };
      const docs = ((await response.json()).docs || []).map((d) => ({ kp: d.id, name: d.name || d.alternativeName || d.enName || query, year: d.year || null, poster: (d.poster && (d.poster.previewUrl || d.poster.url)) || null }));
      return { docs };
   } catch {
      return { error: "Кинопоиск не отвечает", docs: [] };
   }
}
