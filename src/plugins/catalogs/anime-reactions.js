import { createHttpError, fetchJson } from "../shared/provider.js";

const actions = [
  "neko", "shinobu", "megumin", "cuddle", "cry", "hug", "awoo",
  "kiss", "lick", "pat", "smug", "blush", "smile",
  "wave", "highfive", "handhold", "nom", "glomp", "happy", "wink", "poke", "dance"
];

export default actions.map((action) => ({
  name: action,
  category: "anime",
  description: `Get a random SFW anime ${action} image from Waifu.pics`,
  method: ["GET"],
  cache: 30,
  timeout: 10_000,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const data = await fetchJson(`https://api.waifu.pics/sfw/${action}`, {
      signal,
      source: "Waifu.pics"
    });

    let imageUrl;
    try {
      imageUrl = new URL(data?.url);
    } catch {
      throw createHttpError("Anime image provider returned an invalid link", 502);
    }

    if (imageUrl.protocol !== "https:" || imageUrl.hostname !== "i.waifu.pics") {
      throw createHttpError("Anime image provider returned an invalid link", 502);
    }

    return {
      action,
      image_url: imageUrl.toString(),
      source: "Waifu.pics"
    };
  }
}));
