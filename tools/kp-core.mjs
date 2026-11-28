const KP_TYPES = {
   film: ["movie"],
   series: ["tv-series", "mini-series"],
   anime: ["anime"],
   cartoon: ["cartoon"],
   animated: ["animated-series", "cartoon"],
};

export function pendingTitles(titles, posters, recheckAll = false) {
   return titles.filter((title) => {
      const saved = posters[title.key];
      if (saved && saved.skip) return false;
      return recheckAll || !saved;
   });
}

export async function searchTitle(title, { api, token, Parser, fetchImpl = fetch }) {
   const url = api + "?page=1&limit=10&query=" + encodeURIComponent(title.name);
   const response = await fetchImpl(url, {
      headers: { "X-API-KEY": token, accept: "application/json" },
   });

   if (response.status === 401 || response.status === 403) return "auth";
   if (response.status === 402 || response.status === 429) return "limit";
   if (!response.ok) throw new Error("Кинопоиск API вернул HTTP " + response.status);

   const docs = (await response.json()).docs || [];
   if (!docs.length) return null;

   const best = docs
      .map((doc) => ({ doc, score: score(doc, title, Parser) }))
      .sort((a, b) => b.score - a.score || votes(b.doc) - votes(a.doc))[0];
   const doc = best.doc;

   return {
      kp: doc.id,
      name: doc.name || doc.alternativeName || doc.enName || title.name,
      year: doc.year || null,
      type: doc.type || "",
      genres: (doc.genres || []).map((genre) => genre.name).filter(Boolean),
      rating: doc.rating && doc.rating.kp ? Math.round(doc.rating.kp * 10) / 10 : null,
      poster: (doc.poster && (doc.poster.previewUrl || doc.poster.url)) || "",
      doubt: best.score < 4 || undefined,
   };
}

function score(doc, title, Parser) {
   let result = 0;
   if ((KP_TYPES[title.type] || []).includes(doc.type)) result += 4;
   const names = [doc.name, doc.alternativeName, doc.enName].map((name) => Parser.simplify(name));
   if (names.includes(title.key)) result += 3;
   else if (names.some((name) => name && (name.startsWith(title.key) || title.key.startsWith(name)))) {
      result += 1;
   }
   if (title.year && doc.year === title.year) result += 3;
   return result;
}

function votes(doc) {
   return (doc.votes && doc.votes.kp) || 0;
}
