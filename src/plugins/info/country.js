import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "country",
  category: "info",
  description: "Look up public country data by ISO 3166-1 alpha-2 code",
  method: ["GET"],
  cache: 86_400,
  params: {
    code: {
      type: "string",
      required: true,
      description: "Two-letter country code such as ID"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (!/^[a-z]{2}$/i.test(input.code)) {
      throw createHttpError("Parameter 'code' must be a two-letter country code");
    }

    const data = await fetchJson(
      `https://nagerholidays.com/api/v4/Countries/${input.code.toUpperCase()}`,
      { signal, source: "Nager.Date" }
    );
    if (!data?.countryCode || !data?.name) {
      throw createHttpError("Country was not found", 404);
    }

    return {
      country: data,
      source: "Nager.Date"
    };
  }
};
