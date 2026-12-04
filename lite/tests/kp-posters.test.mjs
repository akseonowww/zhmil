import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { savePoster } from "../tools/kp-core.mjs";

const image = (type = "image/jpeg") => async () => ({
   ok: true,
   status: 200,
   headers: new Map([["content-type", type]]),
   arrayBuffer: async () => new Uint8Array([255, 216, 255]).buffer,
});
const tempRoot = () => fs.mkdtempSync(path.join(os.tmpdir(), "zhmil-posters-"));

test("savePoster downloads the image once and switches poster to the local file", async () => {
   const root = tempRoot();
   const entry = { kp: 301, poster: "https://img.example/301.jpg" };

   assert.equal(await savePoster(entry, { root, fs, path, fetchImpl: image() }), "downloaded");
   assert.equal(entry.poster, "./assets/posters/301.jpg");
   assert.equal(entry.posterUrl, "https://img.example/301.jpg");
   assert.ok(fs.existsSync(path.join(root, "assets", "posters", "301.jpg")));

   // Второй раз сеть не нужна: файл уже лежит
   const again = { kp: 301, poster: "https://img.example/301.jpg" };
   const offline = async () => {
      throw new Error("network should not be used");
   };
   assert.equal(await savePoster(again, { root, fs, path, fetchImpl: offline }), "local");
   assert.equal(again.poster, "./assets/posters/301.jpg");
});

test("savePoster keeps webp extension and ignores entries without kp or poster", async () => {
   const root = tempRoot();
   const entry = { kp: 7, poster: "https://img.example/7" };
   await savePoster(entry, { root, fs, path, fetchImpl: image("image/webp") });
   assert.equal(entry.poster, "./assets/posters/7.webp");

   assert.equal(await savePoster({ missing: true }, { root, fs, path, fetchImpl: image() }), null);
   assert.equal(await savePoster({ kp: 8, poster: "" }, { root, fs, path, fetchImpl: image() }), null);
   assert.equal(await savePoster({ kp: 9, poster: "https://x/9.jpg", skip: true }, { root, fs, path, fetchImpl: image() }), null);
});

test("savePoster refuses non-images and keeps the remote link", async () => {
   const root = tempRoot();
   const entry = { kp: 11, poster: "https://img.example/11.jpg" };
   await assert.rejects(savePoster(entry, { root, fs, path, fetchImpl: image("text/html") }), /не картинка/);
   assert.equal(entry.poster, "https://img.example/11.jpg");
   assert.equal(fs.existsSync(path.join(root, "assets", "posters", "11.jpg")), false);
});
