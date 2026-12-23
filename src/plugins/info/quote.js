import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "quote",
  category: "info",
  description: "Get a random sample quote from DummyJSON",
  method: ["GET"],
  cache: 60,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const data = await fetchJson(
      "https://dummyjson.com/quotes/random",
      { signal, source: "DummyJSON" }
    );
    if (typeof data?.quote !== "string" || typeof data?.author !== "string") {
      throw createHttpError("DummyJSON returned an invalid quote", 502);
    }
    return {
      quote: data.quote,
      author: data.author,
      source: "DummyJSON"
    };
  }
};
