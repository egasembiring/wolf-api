import { safeFetch } from "../../function.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

export default {
  name: "waifu",
  category: "anime",
  description: "Get a random SFW anime image from Waifu.pics",
  method: ["GET"],
  cache: 30,
  timeout: 10_000,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const response = await safeFetch(
      "https://api.waifu.pics/sfw/waifu",
      { signal, redirect: "error", headers: { Accept: "application/json" } },
      8_000
    );
    if (!response.ok) {
      throw createHttpError("Anime image provider is unavailable", 502);
    }

    const data = await response.json();
    let imageUrl;
    try {
      imageUrl = new URL(data?.url);
    } catch {
      throw createHttpError("Anime image provider returned an invalid link", 502);
    }

    if (
      imageUrl.protocol !== "https:" ||
      imageUrl.hostname !== "i.waifu.pics"
    ) {
      throw createHttpError("Anime image provider returned an invalid link", 502);
    }

    return {
      image_url: imageUrl.toString(),
      source: "Waifu.pics"
    };
  }
};
