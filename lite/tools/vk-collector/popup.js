// Окно расширения: список каналов и кнопки запуска сбора.
// Каналы хранятся в chrome.storage.sync — синхронизируются между твоими компьютерами с одним аккаунтом Chrome.

const DEFAULT_CHANNELS = [{ handle: "@karelian_balsam", name: "Жмиль" }];

const list = document.getElementById("channels");
const form = document.getElementById("add");
const channelInput = document.getElementById("channel");
const nameInput = document.getElementById("name");
const errorEl = document.getElementById("error");

init();

async function init() {
   render(await loadChannels());
   // Если открыт канал VK Видео — сразу подставим его в поле
   const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
   const handle = tab && parseHandle(tab.url || "");
   const channels = await loadChannels();
   if (handle && !channels.some((c) => c.handle === handle)) channelInput.value = handle;
}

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

function render(channels) {
   list.innerHTML = "";
   channels.forEach((channel) => {
      const item = document.createElement("li");

      const title = document.createElement("div");
      title.className = "title";
      const name = document.createElement("strong");
      name.textContent = channel.name || channel.handle;
      const handle = document.createElement("span");
      handle.textContent = channel.handle;
      title.append(name, handle);

      item.append(
         title,
         button("Обновить", () => start(channel.handle, "update"), "accent"),
         button("Всё", () => start(channel.handle, "full")),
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
   render(await loadChannels());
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
   render(channels);
});

function showError(text) {
   errorEl.textContent = text;
   errorEl.hidden = !text;
}
