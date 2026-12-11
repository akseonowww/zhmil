// Окно расширения: статус открытого видео, список каналов и кнопки запуска сбора, вход в «Базу».
// Каналы хранятся в chrome.storage.sync — синхронизируются между твоими компьютерами с одним аккаунтом Chrome.
// База записей — chrome.storage.local (её пишет сборщик через bridge.js).

const DEFAULT_CHANNELS = [{ handle: "@karelian_balsam", name: "Жмиль" }];
const PALETTE = ["#7dd3fc", "#f9a8d4", "#86efac", "#fcd34d", "#c4b5fd", "#fdba74", "#5eead4", "#bef264", "#f0abfc", "#a5b4fc"];
const Titles = window.ZhmilTitles;

const list = document.getElementById("channels");
const form = document.getElementById("add");
const channelInput = document.getElementById("channel");
const nameInput = document.getElementById("name");
const errorEl = document.getElementById("error");

init();

async function init() {
   document.getElementById("openDb").onclick = () => openDb();
   const db = await chrome.storage.local.get(null);
   render(await loadChannels(), db);
   const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
   const url = (tab && tab.url) || "";
   // Открыто видео — показываем, есть ли оно в базе и сколько таймкодов
   const video = url.match(/vkvideo\.ru\/video(-?\d+_\d+)/);
   if (video) showVideo(tab, video[1], db);
   // Открыт канал VK Видео — сразу подставим его в поле
   const handle = parseHandle(url);
   const channels = await loadChannels();
   if (handle && !channels.some((c) => c.handle === handle)) channelInput.value = handle;
}

function openDb(handle) {
   chrome.tabs.create({ url: chrome.runtime.getURL("db.html") + (handle ? "#" + encodeURIComponent(handle) : "") });
   window.close();
}

// ---------- Открытое видео ----------

async function showVideo(tab, id, db) {
   const section = document.getElementById("video");
   const syncButton = document.getElementById("sync");
   section.hidden = false;

   // Сначала — что знает база (быстро и без страницы), потом спрашиваем страницу: сколько таймкодов на VK сейчас
   const handle = Object.keys(db).find((key) => key.startsWith("@") && db[key] && db[key].streams && db[key].streams[id]);
   const entry = handle ? db[handle].streams[id] : null;
   paint({ inDb: Boolean(entry), title: entry ? entry.title : "", dbChapters: entry ? entry.chapters.length : 0, vkChapters: null, ready: false }, "Спрашиваю страницу VK…");

   const status = await ask(tab.id, "status");
   if (status && status.page === "video") paint(status);
   else paint({ inDb: Boolean(entry), title: entry ? entry.title : "", dbChapters: entry ? entry.chapters.length : 0, vkChapters: null, ready: false }, "Страница VK не отвечает — обнови её (F5).");

   syncButton.onclick = async () => {
      syncButton.disabled = true;
      syncButton.textContent = "Сохраняю…";
      const result = await ask(tab.id, "sync");
      if (result && result.page === "video") paint(result, result.inDb ? "Сохранено в базе " + result.handle + "." : "");
      else paint({ inDb: false, title: "", dbChapters: 0, vkChapters: null, ready: false }, "Не получилось — обнови страницу VK (F5).");
   };
}

function paint(status, note) {
   const titleEl = document.getElementById("videoTitle");
   const chips = document.getElementById("videoChips");
   const syncButton = document.getElementById("sync");
   const noteEl = document.getElementById("videoNote");

   // Название по частям — теми же цветами, что в «Базе»
   titleEl.textContent = "";
   const topics = Titles.hasTopics(status.title);
   titleEl.className = "video-title" + (status.title && !topics ? " bad" : "");
   if (status.title && topics) {
      Titles.split(status.title).parts.forEach((part, i) => {
         if (i) titleEl.append(el("span", "sep", ", "));
         const span = el("span", "", part);
         span.style.color = PALETTE[i % PALETTE.length];
         titleEl.append(span);
      });
   } else titleEl.textContent = status.title || "Видео ещё нет в базе";

   chips.textContent = "";
   chips.append(chip(status.inDb ? "В базе" + (status.handle ? " " + status.handle : "") : "Нет в базе", status.inDb ? "ok" : ""));
   const counts = (status.inDb ? status.dbChapters + " ТК в базе" : "ТК в базе нет") + (status.vkChapters != null ? " · на VK " + status.vkChapters : "");
   chips.append(chip(counts, status.outdated ? "warn" : status.inDb && status.dbChapters ? "ok" : status.vkChapters ? "bad" : ""));
   if (status.title && !topics) chips.append(chip("Название без тем", "bad"));

   syncButton.disabled = !status.ready;
   syncButton.textContent = status.inDb ? "Обновить из VK" : "Добавить в базу";
   noteEl.textContent =
      note ||
      (status.outdated ? "Описание на VK новее, чем в базе." : !status.ready ? "Жду, пока VK покажет описание…" : status.inDb ? "" : "Возьмёт описание с таймкодами.");
}

function chip(text, kind) {
   const node = el("span", "chip" + (kind ? " " + kind : ""));
   node.append(el("i"), text);
   return node;
}

function el(tag, className, text) {
   const node = document.createElement(tag);
   if (className) node.className = className;
   if (text) node.textContent = text;
   return node;
}

// Команда сборщику на странице (через bridge.js): "status" или "sync"
function ask(tabId, command) {
   return chrome.tabs.sendMessage(tabId, { zhmil: "popup", command }).catch(() => null);
}

// ---------- Каналы ----------

async function loadChannels() {
   const { channels } = await chrome.storage.sync.get("channels");
   return Array.isArray(channels) && channels.length ? channels : DEFAULT_CHANNELS;
}

function saveChannels(channels) {
   return chrome.storage.sync.set({ channels });
}

// «https://vkvideo.ru/@karelian_balsam/all», «vkvideo.ru/@karelian_balsam», «@karelian_balsam» → «@karelian_balsam»
function parseHandle(text) {
   const value = String(text || "").trim();
   const fromUrl = value.match(/vkvideo\.ru\/(@[\w.-]+)/i);
   if (fromUrl) return fromUrl[1];
   const bare = value.match(/^@?([\w.-]+)$/);
   return bare ? "@" + bare[1] : null;
}

function render(channels, db) {
   list.innerHTML = "";
   channels.forEach((channel) => {
      const item = document.createElement("li");

      const title = document.createElement("div");
      title.className = "title";
      const name = document.createElement("strong");
      name.textContent = channel.name || channel.handle;
      const handle = document.createElement("span");
      const streams = Object.values((db && db[channel.handle] && db[channel.handle].streams) || {});
      const withChapters = streams.filter((s) => s.chapters && s.chapters.length).length;
      handle.textContent = streams.length ? "в базе " + streams.length + " · с ТК " + withChapters : channel.handle;
      title.title = channel.handle;
      title.append(name, handle);
      if (streams.length) {
         title.style.cursor = "pointer";
         title.title = channel.handle + " — открыть в «Базе»";
         title.onclick = () => openDb(channel.handle);
      }

      item.append(
         title,
         button("Обновить", () => start(channel.handle, "update"), "accent"),
         button("Всё", () => start(channel.handle, "full")),
         button("Тест", () => start(channel.handle, "test"), "", "Первые 40 видео: показать, что сохранится, ничего не запоминая"),
         button("✕", () => remove(channel.handle), "remove", "Убрать из списка")
      );
      list.appendChild(item);
   });
}

function button(label, onClick, className, title) {
   const b = document.createElement("button");
   b.type = "button";
   b.textContent = label;
   if (className) b.className = className;
   if (title) b.title = title;
   b.addEventListener("click", onClick);
   return b;
}

// Открываем «Все видео» канала с меткой — дальше работает collector.js на странице
async function start(handle, mode) {
   await chrome.tabs.create({ url: "https://vkvideo.ru/" + handle + "/all#zhmil=" + mode });
   window.close();
}

async function remove(handle) {
   const channels = (await loadChannels()).filter((c) => c.handle !== handle);
   await saveChannels(channels.length ? channels : DEFAULT_CHANNELS);
   render(await loadChannels(), await chrome.storage.local.get(null));
}

form.addEventListener("submit", async (event) => {
   event.preventDefault();
   const handle = parseHandle(channelInput.value);
   if (!handle) {
      showError("Не понял канал. Вставь ссылку вида vkvideo.ru/@имя или просто @имя.");
      return;
   }
   const channels = await loadChannels();
   if (channels.some((c) => c.handle === handle)) {
      showError("Этот канал уже в списке.");
      return;
   }
   channels.push({ handle, name: nameInput.value.trim() });
   await saveChannels(channels);
   channelInput.value = "";
   nameInput.value = "";
   showError("");
   render(channels, await chrome.storage.local.get(null));
});

function showError(text) {
   errorEl.textContent = text;
   errorEl.hidden = !text;
}
