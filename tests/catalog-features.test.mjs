import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const window = {};
runInNewContext(readFileSync(new URL("../lite/js/utils.js", import.meta.url), "utf8"), {
   window,
   localStorage: { getItem: () => null, setItem: () => {} },
});

test("description parser recognizes labeled VK chapter timestamps", () => {
   assert.deepEqual(
      JSON.parse(JSON.stringify(window.Zhmil.parseTimestampLines("Вводный текст\n00:00 Начало\n1:23:45 — Фильм\n23:10 | Финал"))),
      [
         { text: "Вводный текст" },
         { seconds: 0, label: "Начало" },
         { seconds: 5025, label: "Фильм" },
         { seconds: 1390, label: "Финал" },
      ]
   );
});

test("description parser ignores blank lines and preserves plain text", () => {
   assert.deepEqual(
      JSON.parse(JSON.stringify(window.Zhmil.parseTimestampLines("\nОбычное описание\n\n"))),
      [{ text: "Обычное описание" }]
   );
});
