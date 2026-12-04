/*
 * Схема адресов каталога — тот же файл, что у lite (lite/js/links.js), чтобы адреса в обеих версиях совпадали.
 * Файл обычный (кладёт globalThis.CatLinks), поэтому подключаем его ради побочного эффекта.
 */
import "../../../lite/js/links.js";

const CatLinks = globalThis.CatLinks;
export default CatLinks;
