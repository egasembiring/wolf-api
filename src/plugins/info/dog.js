import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "dog",
  category: "info",
  description: "Get a random dog image from Dog CEO",
  method: ["GET"],
  cache: 30,
  params: {},
  execute: async (_req, _res, { signal }) => {
    const data = await fetchJson(
      "https://dog.ceo/api/breeds/image/random",
      { signal, source: "Dog CEO" }
    );
    let imageUrl;
    try {
      imageUrl = new URL(data?.message);
    } catch {
      throw createHttpError("Dog CEO returned an invalid image link", 502);
    }
    if (
      data?.status !== "success" ||
      imageUrl.protocol !== "https:" ||
      imageUrl.hostname !== "images.dog.ceo"
    ) {
      throw createHttpError("Dog CEO returned an invalid image link", 502);
    }
    return { image_url: imageUrl.toString(), source: "Dog CEO" };
  }
};
