# Жмилевский.РФ — app (React)

React + [MUI](https://mui.com/) + [Remix Icon](https://remixicon.com/) + [GSAP](https://gsap.com/).
Выглядит как lite (чёрный фон, серые плашки, заголовки шрифтом Sexsmith, таймер — Better VCR), но собрано из UI-кита:
разделы те же — Главная, Каталог, АУК, Колёсный.
По умолчанию сайт открывает лёгкую версию `lite/`; эта версия — по адресу `/app/`. Данные (`data/`), картинки (`assets/`) и ключи (`.env`) общие.

## Запуск

Нужен Node.js 20.19+ (или 22.12+).

```bash
cd app
npm install          # один раз
npm run sync:offline # собрать данные из общих data/*.js (без интернета и ключей)
npm run dev          # http://localhost:5173 — и адрес Network для телефона в той же Wi-Fi
```

Публикация: просто пушь в GitHub — Vercel сам соберёт app (см. `vercel.json` и `tools/build-site.mjs` в корне)
и откроет его по адресу `/app/`. Папку `dist` коммитить не нужно.

Собрать у себя: `npm run build` → `app/dist/`. Через Live Server в корне репозитория её видно по адресу `/app/`
(страница-исходник сама перекинет в `./dist/`).

## Данные: `npm run sync`

Скрипт `scripts/sync.mjs` собирает всё в `public/data/` (эти файлы тоже коммитятся):

| Источник | Что даёт | Ключ в `.env` (в корне репозитория) |
|---|---|---|
| общий `data/*.js` (тот же, что у lite) | записи VK, теги, ручной каталог, расписание, выборы | — |
| VK Видео | новые записи, описания с таймкодами, превью | `VK_TOKEN` — пользовательский токен с доступом `video` |
| YouTube | видео канала, длительность, аватарка | `YT_API_KEY` — ключ YouTube Data API v3 |
| Telegram | последние посты канала с картинками | не нужен (берётся t.me/s/канал) |
| Кинопоиск | постер, слоган, описание, фон, логотип, возраст, страны, сезоны и названия серий | `KP_TOKEN` — бот @poiskkinodev_bot |

Всё кэшируется: повторный запуск докачивает только новое. У Кинопоиска 200 запросов в сутки — скрипт идёт
от свежих реакций к старым и останавливается на лимите; завтра продолжит. Флаги:
`--offline`, `--only zhmil`, `--limit 50`, `--no-vk`, `--no-yt`, `--no-tg`, `--no-kp`.

## Другие стримеры

Открой `streamers.config.mjs`, скопируй блок-пример внизу, впиши ссылки и id каналов, `enabled: true`,
затем `npm run sync`. У каждого стримера свой адрес (`#/<id>`), свой цвет сайта и свой каталог.
В карточке тайтла видно, кто ещё из стримеров на него реагировал.

## UI-кит

Все экраны собраны из компонентов в `src/kit/` — витрина со всеми вариантами: `#/zhmil/kit` (ссылка «UI-кит» внизу сайта).

| Файл | Что внутри |
|---|---|
| `kit/tokens.js` | цвета, цвета типов (кино, аниме…), шрифты, скругления — меняешь тут, меняется везде |
| `kit/base.jsx` | `Btn` (accent, red, soft, ghost, danger), `IconBtn`, `Segmented`, `SearchField`, `Field`, `LinksDropdown`, `DisplayTitle`, `SectionLabel`, `Surface`, `Loader`, `EmptyState`, `Column` |
| `kit/media.jsx` | `PosterTile`, `StreamTile`, `GenreTile`, `PersonChip`, `LinkRow`, `Rating` (КП-7 / Ж-8), `ScoreBadge`, `TypeRibbon`, `Row`, `Sticker`, `StreamerAvatar` |
| `theme.js` | тема MUI на этих токенах: шрифты, меню, подсказки, кнопки |

Шрифты и картинки (`fonts/`, `assets/`) общие с lite и лежат в корне репозитория: в `npm run dev` их отдаёт Vite по адресу `/__repo/…`,
в сборке `app/dist` берёт их из `../../`. Стикеры шапки пересжаты в `public/stickers/*.webp` (было 7,4 МБ GIF — стало 160 КБ).

## Где что лежит

```
streamers.config.mjs      стримеры: ссылки, расписание, цвета, картинка и аудиокниги главной, источники данных
scripts/sync.mjs          сбор данных (lib/: vk, youtube, telegram, kinopoisk, catalog)
public/data/              готовые JSON (streamers, <id>/streams, catalog, telegram, vote; kp/<id> — карточки КП)
public/logos/, stickers/  иконки площадок и стикеры шапки (маленькие WebP)
src/kit/                  UI-кит (см. выше)
src/App.jsx               корень: тема, шапка, страницы, карточка тайтла, поиск, подвал
src/components/           Header, TitleDialog, VideoPlayer, SearchDialog, NextStream, BooksCarousel, HomeBlocks
src/pages/                Home, Catalog, Records, Watch, Auction, Kit
src/lib/                  маршруты, данные, расписание, localStorage, общие файлы, иконки, GSAP
```

## Адреса

`#/zhmil` — главная, `#/zhmil/catalog?tag=Аниме`, `#/zhmil/records?year=2026`, `#/zhmil/auction`, `#/zhmil/kit`,
`#/zhmil/watch/-170567511_456247357?at=90` — запись с 90-й секунды, `…?t=казино` — карточка тайтла поверх страницы.
История, места просмотра и статусы хранятся в браузере под теми же ключами, что у lite.

## Аукцион

`#/zhmil/auction` — тот же помойный аукцион, что в lite, и данные у них общие (ключ `zhmil.auction` в браузере):
начал в одной версии — продолжил в другой. Лоты переезжают с анимацией, у лота фоном показана доля от общей суммы,
по окончании таймера крупно появляется победитель. «Разметка» показывает зоны под чат, нейросеть и камеру для OBS.
