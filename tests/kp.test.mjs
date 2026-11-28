import test from "node:test";
import assert from "node:assert/strict";
import { pendingTitles, searchTitle } from "../tools/kp-core.mjs";

const Parser = {
   simplify(value) {
      return String(value || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
   },
};

const title = { key: "матрица", name: "Матрица", type: "film", year: 1999 };

test("pendingTitles skips results and misses already saved in the cache", () => {
   const titles = [title, { ...title, key: "unknown" }, { ...title, key: "skip" }];
   const posters = { матрица: { poster: "poster.jpg" }, skip: { skip: true } };

   assert.deepEqual(pendingTitles(titles, posters), [{ ...title, key: "unknown" }]);
});

test("pendingTitles only rechecks cached entries when explicitly requested", () => {
   const cached = { ...title, key: "cached" };
   const skipped = { ...title, key: "skip" };

   assert.deepEqual(
      pendingTitles([title, cached, skipped], { cached: { missing: true }, skip: { skip: true } }, true),
      [title, cached]
   );
});

test("searchTitle returns a poster match and sends the API token", async () => {
   let requestedUrl;
   let requestHeaders;
   const result = await searchTitle(title, {
      api: "https://api.example.test/search",
      token: "test-token",
      Parser,
      fetchImpl: async (url, options) => {
         requestedUrl = url;
         requestHeaders = options.headers;
         return {
            status: 200,
            ok: true,
            json: async () => ({
               docs: [{
                  id: 603,
                  name: "Матрица",
                  year: 1999,
                  type: "movie",
                  genres: [{ name: "фантастика" }],
                  rating: { kp: 8.5 },
                  poster: { previewUrl: "https://example.test/poster.jpg" },
               }],
            }),
         };
      },
   });

   assert.equal(new URL(requestedUrl).searchParams.get("query"), "Матрица");
   assert.equal(requestHeaders["X-API-KEY"], "test-token");
   assert.equal(result.kp, 603);
   assert.equal(result.poster, "https://example.test/poster.jpg");
   assert.equal(result.rating, 8.5);
   assert.equal(result.doubt, undefined);
});

test("searchTitle chooses the matching type and title over a more popular mismatch", async () => {
   const result = await searchTitle(title, {
      api: "https://api.example.test/search",
      token: "test-token",
      Parser,
      fetchImpl: async () => ({
         status: 200,
         ok: true,
         json: async () => ({
            docs: [
               { id: 1, name: "Матрица", type: "movie", votes: { kp: 2 } },
               { id: 2, name: "Матрица", type: "tv-series", votes: { kp: 100000 } },
            ],
         }),
      }),
   });

   assert.equal(result.kp, 1);
});

test("searchTitle treats an empty successful result as cacheable not-found", async () => {
   const result = await searchTitle(title, {
      api: "https://api.example.test/search",
      token: "test-token",
      Parser,
      fetchImpl: async () => ({ status: 200, ok: true, json: async () => ({ docs: [] }) }),
   });

   assert.equal(result, null);
});

test("searchTitle does not turn API or network errors into not-found results", async () => {
   const options = { api: "https://api.example.test/search", token: "test-token", Parser };
   await assert.rejects(
      searchTitle(title, { ...options, fetchImpl: async () => ({ status: 503, ok: false }) }),
      /HTTP 503/
   );
   await assert.rejects(
      searchTitle(title, { ...options, fetchImpl: async () => { throw new Error("network down"); } }),
      /network down/
   );
});
