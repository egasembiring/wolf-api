import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "catfact",
  category: "info",
  description: "Get a random cat fact from catfact.ninja",
  method: ["GET"],
  cache: 60,
  params: {
    max_length: {
      type: "number",
      min: 20,
      max: 500,
      default: 200,
      description: "Maximum fact length"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    const url = new URL("https://catfact.ninja/fact");
    url.searchParams.set("max_length", String(input.max_length));
    const data = await fetchJson(url, { signal, source: "Cat Facts" });
    if (typeof data?.fact !== "string") {
      throw createHttpError("Cat Facts returned an invalid response", 502);
    }
    return {
      fact: data.fact,
      length: data.length ?? data.fact.length,
      source: "catfact.ninja"
    };
  }
};
