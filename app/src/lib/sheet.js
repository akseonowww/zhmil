/*
 * Помощники Google Таблицы — тот же файл, что у lite (lite/js/sheet.js): площадка ссылки, ник из ссылки, время.
 * Файл обычный (кладёт window.SheetCatalog), подключаем ради побочного эффекта. Строки таблицы сюда не грузятся —
 * их уже учёл sync (app/public/data/<id>/catalog.json).
 */
import "../../../lite/js/sheet.js";

const SheetCatalog = window.SheetCatalog;
export default SheetCatalog;
