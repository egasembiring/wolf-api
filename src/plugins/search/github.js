import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "github",
  category: "search",
  description: "Search public GitHub repositories",
  method: ["GET"],
  cache: 60,
  params: {
    q: { type: "string", required: true, description: "Repository search query" },
    limit: { type: "number", min: 1, max: 10, default: 5 }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.q.length > 200) {
      throw createHttpError("Parameter 'q' must be 200 characters or fewer");
    }

    const url = new URL("https://api.github.com/search/repositories");
    url.searchParams.set("q", input.q);
    url.searchParams.set("per_page", String(input.limit));
    const data = await fetchJson(url, {
      signal,
      source: "GitHub",
      headers: { Accept: "application/vnd.github+json" }
    });
    if (!Array.isArray(data?.items)) {
      throw createHttpError("GitHub returned an invalid search response", 502);
    }

    return {
      total_count: data.total_count,
      items: data.items.map((item) => ({
        name: item.full_name,
        description: item.description,
        url: item.html_url,
        stars: item.stargazers_count,
        language: item.language
      }))
    };
  }
};
