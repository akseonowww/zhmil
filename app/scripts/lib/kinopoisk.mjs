/*
 * ПоискКино API (api.poiskkino.dev, ключ KP_TOKEN от бота @poiskkinodev_bot).
 *
 * Поиск тайтла берём из общего tools/kp-core.mjs, здесь — полная карточка и сезоны:
 * слоган, описание, фон, логотип, возраст, страны, длительность, серии с названиями.
 * Бесплатный ключ даёт 200 запросов в сутки, поэтому всё кэшируется в файлы.
 */
import { request, compact } from "./util.mjs";

const API = "https://api.poiskkino.dev/v1.5";

export class KpLimitError extends Error {}

async function get(pathname, token) {
   const response = await request(API + pathname, { headers: { "X-API-KEY": token, accept: "application/json" } });
   if (response.status === 401 || response.status === 403) throw new KpLimitError("ключ не подошёл (401/403)");
   if (response.status === 402 || response.status === 429) throw new KpLimitError("лимит запросов на сегодня");
   if (response.status === 404) return null;
   if (!response.ok) throw new Error("Кинопоиск API вернул HTTP " + response.status);
   return response.json();
}

// Полная карточка фильма/сериала
export async function fetchMovie(kp, token) {
   const doc = await get(`/movie/${kp}`, token);
   if (!doc) return null;
   const trailer = ((doc.videos && doc.videos.trailers) || []).find((t) => /youtube|youtu\.be/.test(t.url || ""));
   return compact({
      kp: doc.id,
      name: doc.name || doc.alternativeName || doc.enName,
      original: doc.alternativeName || doc.enName || "",
      type: doc.type,
      isSeries: doc.isSeries || undefined,
      year: doc.year,
      releaseYears: (doc.releaseYears || []).map((r) => compact({ start: r.start, end: r.end })),
      status: doc.status,
      slogan: doc.slogan,
      shortDescription: doc.shortDescription,
      description: doc.description,
      ageRating: doc.ageRating,
      genres: (doc.genres || []).map((g) => g.name).filter(Boolean),
      countries: (doc.countries || []).map((c) => c.name).filter(Boolean),
      rating: doc.rating && doc.rating.kp ? Math.round(doc.rating.kp * 10) / 10 : null,
      imdb: doc.rating && doc.rating.imdb ? Math.round(doc.rating.imdb * 10) / 10 : null,
      votes: doc.votes && doc.votes.kp,
      poster: doc.poster && (doc.poster.previewUrl || doc.poster.url),
      backdrop: doc.backdrop && (doc.backdrop.url || doc.backdrop.previewUrl),
      logo: doc.logo && doc.logo.url,
      movieLength: doc.movieLength,
      seriesLength: doc.seriesLength,
      totalSeriesLength: doc.totalSeriesLength,
      seasonsInfo: (doc.seasonsInfo || [])
         .filter((s) => s.number > 0)
         .map((s) => ({ number: s.number, episodesCount: s.episodesCount }))
         .sort((a, b) => a.number - b.number),
      trailer: trailer && trailer.url,
   });
}

// Сезоны с сериями (у сериалов и аниме). Пагинация курсором next.
export async function fetchSeasons(kp, token) {
   const seasons = [];
   let next = "";
   for (let page = 0; page < 5; page++) {
      const json = await get(
         `/season?movieId=${kp}&limit=50&sortField=number&sortType=1${next ? "&next=" + encodeURIComponent(next) : ""}`,
         token
      );
      if (!json) break;
      for (const season of json.docs || []) {
         if (!season.number) continue; // 0 — спецвыпуски
         seasons.push(
            compact({
               number: season.number,
               name: season.name,
               episodesCount: season.episodesCount || (season.episodes || []).length,
               airDate: String(season.airDate || "").slice(0, 10),
               episodes: (season.episodes || [])
                  .filter((e) => e.number > 0)
                  .sort((a, b) => a.number - b.number)
                  .map((e) =>
                     compact({
                        number: e.number,
                        name: e.name || e.enName || "",
                        date: String(e.date || e.airDate || "").slice(0, 10),
                     })
                  ),
            })
         );
      }
      next = json.next;
      if (!next || json.hasNext === false) break;
   }
   return seasons.sort((a, b) => a.number - b.number);
}
