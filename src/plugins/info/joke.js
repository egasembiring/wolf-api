import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "joke",
  category: "info",
  description: "Get a single joke from JokeAPI with safe mode enabled",
  method: ["GET"],
  cache: 60,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const url = new URL("https://v2.jokeapi.dev/joke/Any");
    url.searchParams.set("type", "single");
    url.searchParams.set("safe-mode", "");

    const data = await fetchJson(url, { signal, source: "JokeAPI" });
    if (data?.error || typeof data?.joke !== "string") {
      throw createHttpError("JokeAPI returned an invalid response", 502);
    }
    return {
      category: data.category,
      joke: data.joke,
      safe_mode: true,
      source: "JokeAPI"
    };
  }
};
