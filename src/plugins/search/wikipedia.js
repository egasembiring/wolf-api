import { fetchJson, createHttpError } from "../shared/provider.js";

const stripMarkup = (value) =>
  value
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

export default {
  name: "wikipedia",
  category: "search",
  description: "Search English Wikipedia article titles",
  method: ["GET"],
  cache: 300,
  params: {
    q: { type: "string", required: true, description: "Search terms" },
    limit: { type: "number", min: 1, max: 10, default: 5 }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.q.length > 200) {
      throw createHttpError("Parameter 'q' must be 200 characters or fewer");
    }

    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("list", "search");
    url.searchParams.set("srsearch", input.q);
    url.searchParams.set("srlimit", String(input.limit));
    url.searchParams.set("format", "json");
    url.searchParams.set("utf8", "1");
    const data = await fetchJson(url, { signal, source: "Wikipedia" });
    const results = data?.query?.search;
    if (!Array.isArray(results)) {
      throw createHttpError("Wikipedia returned an invalid search response", 502);
    }

    return {
      total_hits: data.query.searchinfo?.totalhits ?? results.length,
      results: results.map((item) => ({
        title: item.title,
        snippet: stripMarkup(item.snippet || ""),
        url: `https://en.wikipedia.org/?curid=${item.pageid}`
      }))
    };
  }
};
