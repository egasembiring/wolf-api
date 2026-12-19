import { randomBytes } from "node:crypto";
import { createHttpError, fetchJson } from "../shared/provider.js";

const endpoint = (name, description, params, execute, options = {}) => ({
  name,
  category: "search",
  description,
  method: ["GET", "POST"],
  params,
  cache: options.cache ?? 120,
  timeout: options.timeout ?? 10_000,
  execute
});
const searchParam = {
  q: { type: "string", required: true },
  limit: { type: "number", min: 1, max: 10 }
};
const queryUrl = (base, values) => {
  const url = new URL(base);
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  return url.toString();
};
const jikanSearch = (resource) => async (_req, _res, { input, signal }) => {
  const data = await fetchJson(queryUrl(`https://api.jikan.moe/v4/${resource}`, {
    q: input.q, limit: input.limit ?? 5
  }), { signal, timeoutMs: 10_000, source: "Jikan" });
  return {
    results: (data.data ?? []).map((item) => ({
      id: item.mal_id,
      title: item.title ?? item.name,
      type: item.type,
      year: item.year ?? item.published?.from?.slice(0, 4) ?? null,
      image_url: item.images?.jpg?.image_url,
      url: item.url
    })),
    total: data.pagination?.items?.total ?? data.data?.length ?? 0,
    source: "Jikan"
  };
};
const datamuseSearch = (name, description, relation) => endpoint(name, description, {
  word: { type: "string", required: true },
  limit: { type: "number", min: 1, max: 20 }
}, async (_req, _res, { input, signal }) => {
  const word = input.word.trim();
  if (!/^[\p{L}' -]{1,60}$/u.test(word)) throw createHttpError("Word must be 60 letters or fewer");
  const data = await fetchJson(queryUrl("https://api.datamuse.com/words", {
    [relation]: word, max: input.limit ?? 10
  }), { signal, source: "Datamuse" });
  return { word, results: data.map(({ word: result, score, tags }) => ({ word: result, score, tags })), source: "Datamuse" };
}, { cache: 3600 });
const stripMarkup = (value) => String(value ?? "")
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, 2000);

export default [
  endpoint("film-finder", "Get natural-language movie recommendations from the public FilmFinder service.", {
    q: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    const query = input.q.trim();
    if (!query || query.length > 160) throw createHttpError("Search query must be 1 to 160 characters");
    const recommendations = await fetchJson("https://filmfinder.ai/api/main", {
      signal,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Referer: "https://filmfinder.ai/"
      },
      body: JSON.stringify({
        query,
        sessionId: randomBytes(16).toString("hex")
      }),
      source: "FilmFinder"
    });
    if (!recommendations || typeof recommendations !== "object") {
      throw createHttpError("FilmFinder returned invalid recommendations", 502);
    }
    return { query, recommendations, source: "FilmFinder" };
  }, { cache: 300 }),
  endpoint("tv-shows", "Search TV series by title using the public TVMaze catalog.", searchParam, async (_req, _res, { input, signal }) => {
    const query = input.q.trim();
    if (!query || query.length > 100) throw createHttpError("Search query must be 1 to 100 characters");
    const data = await fetchJson(queryUrl("https://api.tvmaze.com/search/shows", {
      q: query
    }), { signal, source: "TVMaze" });
    if (!Array.isArray(data)) throw createHttpError("TVMaze returned invalid search results", 502);
    const results = data.slice(0, input.limit ?? 5).map(({ score, show }) => ({
      id: show?.id,
      title: show?.name,
      type: show?.type,
      language: show?.language,
      genres: show?.genres ?? [],
      status: show?.status,
      premiered: show?.premiered,
      rating: show?.rating?.average ?? null,
      image_url: show?.image?.medium ?? null,
      official_url: show?.officialSite || show?.url,
      summary: stripMarkup(show?.summary)
    })).filter((show) => show.id && show.title);
    return { query, total: results.length, results, source: "TVMaze" };
  }, { cache: 300 }),
  endpoint("anime", "Search anime titles through the read-only Jikan API.", searchParam, jikanSearch("anime")),
  endpoint("manga", "Search manga titles through the read-only Jikan API.", searchParam, jikanSearch("manga")),
  endpoint("characters", "Search anime and manga characters through Jikan.", searchParam, jikanSearch("characters")),
  endpoint("people", "Search anime voice actors and related people through Jikan.", searchParam, jikanSearch("people")),
  endpoint("anime-top", "Get the current top-ranked anime list from Jikan.", {
    limit: { type: "number", min: 1, max: 10 }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://api.jikan.moe/v4/top/anime", { limit: input.limit ?? 10 }), { signal, source: "Jikan" });
    return { results: data.data ?? [], source: "Jikan" };
  }, { cache: 300 }),
  endpoint("manga-top", "Get the current top-ranked manga list from Jikan.", {
    limit: { type: "number", min: 1, max: 10 }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://api.jikan.moe/v4/top/manga", { limit: input.limit ?? 10 }), { signal, source: "Jikan" });
    return { results: data.data ?? [], source: "Jikan" };
  }, { cache: 300 }),
  endpoint("anime-season", "Get anime scheduled for the current season through Jikan.", {
    limit: { type: "number", min: 1, max: 10 }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://api.jikan.moe/v4/seasons/now", { limit: input.limit ?? 10 }), { signal, source: "Jikan" });
    return { results: data.data ?? [], source: "Jikan" };
  }, { cache: 300 }),
  endpoint("anime-details", "Get full metadata for an anime by MyAnimeList ID.", {
    id: { type: "number", required: true, min: 1, max: 100_000 }
  }, async (_req, _res, { input, signal }) => {
    if (!Number.isSafeInteger(input.id)) throw createHttpError("'id' must be an integer");
    const data = await fetchJson(`https://api.jikan.moe/v4/anime/${input.id}/full`, { signal, source: "Jikan" });
    return { anime: data.data, source: "Jikan" };
  }, { cache: 3600 }),
  endpoint("manga-details", "Get full metadata for a manga by MyAnimeList ID.", {
    id: { type: "number", required: true, min: 1, max: 100_000 }
  }, async (_req, _res, { input, signal }) => {
    if (!Number.isSafeInteger(input.id)) throw createHttpError("'id' must be an integer");
    const data = await fetchJson(`https://api.jikan.moe/v4/manga/${input.id}/full`, { signal, source: "Jikan" });
    return { manga: data.data, source: "Jikan" };
  }, { cache: 3600 }),
  endpoint("anime-recommendations", "Get anime recommendations for a MyAnimeList ID.", {
    id: { type: "number", required: true, min: 1, max: 100_000 }
  }, async (_req, _res, { input, signal }) => {
    if (!Number.isSafeInteger(input.id)) throw createHttpError("'id' must be an integer");
    const data = await fetchJson(`https://api.jikan.moe/v4/anime/${input.id}/recommendations`, { signal, source: "Jikan" });
    return { recommendations: data.data ?? [], source: "Jikan" };
  }, { cache: 3600 }),
  endpoint("products", "Search sample products and product metadata through DummyJSON.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://dummyjson.com/products/search", { q: input.q, limit: input.limit ?? 10 }), { signal, source: "DummyJSON" });
    return { total: data.total, products: data.products ?? [], source: "DummyJSON" };
  }),
  endpoint("recipes", "Search recipes and meal instructions through DummyJSON.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://dummyjson.com/recipes/search", { q: input.q, limit: input.limit ?? 10 }), { signal, source: "DummyJSON" });
    return { total: data.total, recipes: data.recipes ?? [], source: "DummyJSON" };
  }),
  endpoint("users", "Search synthetic user records through DummyJSON.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://dummyjson.com/users/search", { q: input.q, limit: input.limit ?? 10 }), { signal, source: "DummyJSON" });
    return { total: data.total, users: data.users ?? [], source: "DummyJSON", synthetic: true };
  }),
  endpoint("posts", "Search sample posts through DummyJSON.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://dummyjson.com/posts/search", { q: input.q, limit: input.limit ?? 10 }), { signal, source: "DummyJSON" });
    return { total: data.total, posts: data.posts ?? [], source: "DummyJSON" };
  }),
  endpoint("comments", "Search sample comments through DummyJSON.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://dummyjson.com/comments/search", { q: input.q, limit: input.limit ?? 10 }), { signal, source: "DummyJSON" });
    return { total: data.total, comments: data.comments ?? [], source: "DummyJSON" };
  }),
  endpoint("npm", "Search public npm packages by name or description.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://registry.npmjs.org/-/v1/search", {
      text: input.q, size: input.limit ?? 10
    }), { signal, source: "npm Registry" });
    return { total: data.total, packages: (data.objects ?? []).map(({ package: item, score }) => ({ name: item.name, version: item.version, description: item.description, url: item.links?.npm, score: score?.final })), source: "npm Registry" };
  }, { cache: 300 }),
  endpoint("stackoverflow", "Search public Stack Overflow questions.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://api.stackexchange.com/2.3/search/advanced", {
      site: "stackoverflow", order: "desc", sort: "relevance", q: input.q, pagesize: input.limit ?? 10
    }), { signal, source: "Stack Exchange" });
    return { total: data.items?.length ?? 0, questions: (data.items ?? []).map((item) => ({ title: item.title, url: item.link, score: item.score, answers: item.answer_count, tags: item.tags })), source: "Stack Exchange" };
  }, { cache: 300 }),
  endpoint("commons-images", "Search freely licensed Wikimedia Commons image metadata.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://commons.wikimedia.org/w/api.php", {
      action: "query", generator: "search", gsrsearch: input.q, gsrnamespace: 6,
      gsrlimit: input.limit ?? 10, prop: "imageinfo", iiprop: "url|extmetadata",
      format: "json", origin: "*"
    }), { signal, headers: { "User-Agent": "WolfAPI/2.0 (public search endpoint)" }, source: "Wikimedia Commons" });
    const pages = Object.values(data.query?.pages ?? {});
    return {
      results: pages.map((page) => ({
        title: page.title,
        image_url: page.imageinfo?.[0]?.url,
        description_url: page.imageinfo?.[0]?.descriptionurl,
        license: page.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value
      })),
      source: "Wikimedia Commons"
    };
  }, { cache: 300 }),
  endpoint("universities", "Search universities by name through the Hipo public API.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://universities.hipolabs.com/search", { name: input.q }), { signal, source: "Hipo Universities" });
    return { results: data.slice(0, input.limit ?? 10).map((item) => ({ name: item.name, country: item.country, domains: item.domains, website: item.web_pages?.[0] })), source: "Hipo Universities" };
  }, { cache: 3600 }),
  endpoint("countries", "Find country metadata by name using REST Countries.", {
    name: { type: "string", required: true }
  }, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(`https://restcountries.com/v3.1/name/${encodeURIComponent(input.name)}?fields=name,cca2,capital,region,subregion,currencies,languages,population,flags`, {
      signal, source: "REST Countries"
    });
    return { countries: data.map((item) => ({ name: item.name?.common, official_name: item.name?.official, code: item.cca2, capital: item.capital?.[0], region: item.region, subregion: item.subregion, currencies: item.currencies, languages: item.languages, population: item.population, flag_url: item.flags?.png })), source: "REST Countries" };
  }, { cache: 3600 }),
  datamuseSearch("synonyms", "Find words with similar meanings using Datamuse.", "rel_syn"),
  datamuseSearch("antonyms", "Find words with opposite meanings using Datamuse.", "rel_ant"),
  datamuseSearch("rhymes", "Find words that rhyme with a given word using Datamuse.", "rel_rhy"),
  datamuseSearch("related-words", "Find words related in meaning using Datamuse.", "ml"),
  datamuseSearch("sounds-like", "Find words that sound similar using Datamuse.", "sl"),
  datamuseSearch("spelling", "Find words matching a wildcard spelling pattern using Datamuse.", "sp"),
  datamuseSearch("triggers", "Find words commonly associated with a given word using Datamuse.", "rel_trg"),
  endpoint("itunes-music", "Search the Apple catalog for songs and albums.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://itunes.apple.com/search", { term: input.q, entity: "song", limit: input.limit ?? 10 }), { signal, source: "Apple iTunes" });
    return { total: data.resultCount, results: (data.results ?? []).map(({ trackName, artistName, collectionName, previewUrl, trackViewUrl, artworkUrl100 }) => ({ track: trackName, artist: artistName, album: collectionName, preview_url: previewUrl, url: trackViewUrl, artwork_url: artworkUrl100 })), source: "Apple iTunes" };
  }, { cache: 300 }),
  endpoint("itunes-podcasts", "Search the Apple catalog for podcasts.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://itunes.apple.com/search", { term: input.q, entity: "podcast", limit: input.limit ?? 10 }), { signal, source: "Apple iTunes" });
    return { total: data.resultCount, results: (data.results ?? []).map(({ collectionName, artistName, feedUrl, collectionViewUrl, artworkUrl600 }) => ({ title: collectionName, author: artistName, feed_url: feedUrl, url: collectionViewUrl, artwork_url: artworkUrl600 })), source: "Apple iTunes" };
  }, { cache: 300 }),
  endpoint("itunes-apps", "Search the Apple App Store catalog.", searchParam, async (_req, _res, { input, signal }) => {
    const data = await fetchJson(queryUrl("https://itunes.apple.com/search", { term: input.q, entity: "software", limit: input.limit ?? 10 }), { signal, source: "Apple iTunes" });
    return { total: data.resultCount, results: (data.results ?? []).map(({ trackName, sellerName, averageUserRating, trackViewUrl, artworkUrl512 }) => ({ name: trackName, developer: sellerName, rating: averageUserRating, url: trackViewUrl, artwork_url: artworkUrl512 })), source: "Apple iTunes" };
  }, { cache: 300 })
];
