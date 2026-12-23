import { fetchJson, createHttpError } from "../shared/provider.js";

export default {
  name: "holidays",
  category: "info",
  description: "List public holidays for a country and year using Nager.Date v4",
  method: ["GET"],
  cache: 86_400,
  params: {
    country: {
      type: "string",
      required: true,
      description: "Two-letter ISO country code"
    },
    year: {
      type: "number",
      required: true,
      min: 2000,
      max: 2100,
      description: "Calendar year"
    }
  },
  execute: async (_req, _res, { input, signal }) => {
    if (!/^[a-z]{2}$/i.test(input.country) || !Number.isInteger(input.year)) {
      throw createHttpError("Use a two-letter country code and a whole-number year");
    }

    const url =
      `https://nagerholidays.com/api/v4/Holidays/${input.country.toUpperCase()}/` +
      input.year;
    const holidays = await fetchJson(url, { signal, source: "Nager.Date" });
    if (!Array.isArray(holidays)) {
      throw createHttpError("Nager.Date returned an invalid response", 502);
    }
    return {
      country: input.country.toUpperCase(),
      year: input.year,
      total: holidays.length,
      holidays
    };
  }
};
