/**
 * Синхронизация сайта с Google Таблицей «ЖМ.РФ / cat / DATA».
 * Сайт (база /app/base и «Править» в карточке) шлёт сюда правки ячеек — скрипт вписывает их в таблицу.
 *
 * Как подключить (один раз, ~3 минуты):
 *   1. Открой таблицу → Расширения → Apps Script. Удали всё в Code.gs и вставь этот файл целиком.
 *   2. Слева «Настройки проекта» (шестерёнка) → «Свойства скрипта» → Добавить:
 *        SECRET = любой длинный пароль (его же введёшь на сайте)
 *        SHEET  = название листа с каталогом (если не первый лист; например DATA)
 *   3. Справа вверху «Начать развёртывание» → «Новое развёртывание» → тип «Веб-приложение»:
 *        Запуск от имени: «Я», У кого есть доступ: «Все» → Развернуть → разреши доступ → скопируй URL (…/exec).
 *   4. На сайте: /app/base → «Подключить таблицу» → вставь URL и пароль из шага 2.
 *   Поменял этот код — «Управление развёртываниями» → карандаш → Версия: новая → Развернуть (URL тот же).
 *
 * Что приходит: { secret, updates: [{ row: 12, values: { "С": "1:23:45", "Ж": "8" } }], appends: [{ values: {…} }] }
 * Колонки ищутся по названию в первой строке; если колонки нет (например «Предупреждения») — она добавляется в конец.
 */
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || "{}");
    var props = PropertiesService.getScriptProperties();
    var secret = props.getProperty("SECRET");
    if (!secret || body.secret !== secret) return reply({ ok: false, error: "Неверный пароль (SECRET в свойствах скрипта)" });

    var book = SpreadsheetApp.getActiveSpreadsheet();
    var name = props.getProperty("SHEET");
    var sheet = name ? book.getSheetByName(name) : book.getSheets()[0];
    if (!sheet) return reply({ ok: false, error: "Нет листа «" + name + "»" });

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var header = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0].map(String);
      var columnOf = function (title) {
        var t = String(title).trim().toLowerCase();
        for (var i = 0; i < header.length; i++) if (String(header[i]).trim().toLowerCase() === t) return i + 1;
        header.push(title);
        sheet.getRange(1, header.length).setValue(title);
        return header.length;
      };
      var updated = 0;
      (body.updates || []).forEach(function (u) {
        var row = Number(u.row);
        if (!row || row < 2) return;
        Object.keys(u.values || {}).forEach(function (title) {
          sheet.getRange(row, columnOf(title)).setValue(u.values[title]);
          updated++;
        });
      });
      var appended = [];
      (body.appends || []).forEach(function (a) {
        var row = sheet.getLastRow() + 1;
        Object.keys(a.values || {}).forEach(function (title) {
          sheet.getRange(row, columnOf(title)).setValue(a.values[title]);
        });
        appended.push({ id: a.id, row: row });
      });
      SpreadsheetApp.flush();
      return reply({ ok: true, updated: updated, appended: appended, at: new Date().toISOString() });
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    return reply({ ok: false, error: String(error) });
  }
}

// Проверка из браузера: открой URL — должно ответить { ok: true }
function doGet() {
  return reply({ ok: true, sheet: SpreadsheetApp.getActiveSpreadsheet().getName() });
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
