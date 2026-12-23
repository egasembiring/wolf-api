import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "openlibrary",
  category: "search",
  description: "Search book records from Open Library",
  method: ["GET"],
  cache: 300,
  params: {
    q: { type: "string", required: true, description: "Book title or author" },
    limit: { type: "number", min: 1, max: 10, default: 5 }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (input.q.length > 200) {
      throw createHttpError("Parameter 'q' must be 200 characters or fewer");
    }

    const url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set("q", input.q);
    url.searchParams.set("limit", String(input.limit));
    url.searchParams.set(
      "fields",
      "key,title,author_name,first_publish_year,edition_count"
    );
    const data = await fetchJson(url, { signal, source: "Open Library" });
    if (!Array.isArray(data?.docs)) {
      throw createHttpError("Open Library returned an invalid search response", 502);
    }

    return {
      total: data.numFound,
      books: data.docs.map((book) => ({
        key: book.key,
        title: book.title,
        authors: book.author_name || [],
        first_publish_year: book.first_publish_year || null,
        editions: book.edition_count || 0,
        url: book.key ? `https://openlibrary.org${book.key}` : null
      }))
    };
  }
};
