import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "quotes",
  category: "search",
  description: "Search sample quotes from DummyJSON",
  method: ["GET"],
  cache: 300,
  params: {
    q: { type: "string", required: true, description: "Words to find in quotes" },
    limit: { type: "number", min: 1, max: 10, default: 5 }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.q.length > 100) {
      throw createHttpError("Parameter 'q' must be 100 characters or fewer");
    }

    const url = new URL("https://dummyjson.com/quotes/search");
    url.searchParams.set("q", input.q);
    url.searchParams.set("limit", String(input.limit));
    const data = await fetchJson(url, { signal, source: "DummyJSON" });
    if (!Array.isArray(data?.quotes)) {
      throw createHttpError("DummyJSON returned an invalid search response", 502);
    }
    return {
      total: data.total,
      quotes: data.quotes.map(({ quote, author }) => ({ quote, author }))
    };
  }
};
